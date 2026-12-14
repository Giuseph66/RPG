#!/usr/bin/env node

/** Split a generated creature catalog into lazy-loadable search index + detail chunks. */
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, unlink, writeFile } from "node:fs/promises";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeName } from "./importer.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_INPUT = resolve(process.env.RPG_CREATURE_OUTPUT_DIR ?? "/tmp", "rpg-creatures-catalog.json");
const DEFAULT_OUTPUT = resolve(HERE, "../../public/corpus/creatures");

function parseArgs(args) {
  const result = { input: DEFAULT_INPUT, output: DEFAULT_OUTPUT, maxRecords: 500 };
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--input") result.input = resolve(args[++index]);
    else if (arg === "--output") result.output = resolve(args[++index]);
    else if (arg === "--max-records") result.maxRecords = Number(args[++index]);
  }
  if (!Number.isInteger(result.maxRecords) || result.maxRecords < 1) throw new Error("--max-records deve ser inteiro positivo");
  return result;
}

function sourceFamily(sourceId) {
  const value = String(sourceId ?? "");
  for (const prefix of ["5etools-current", "5etools-2014", "homebrew-creature", "homebrew-collection", "dm-toolkit", "open5e", "dnd5e", "your5e", "5e-database", "srd-5", "srd-parser"]) if (value.startsWith(prefix)) return prefix;
  return "other";
}

function slug(value) {
  return normalizeName(value).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "other";
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

const ACTION_GROUPS = [
  ["trait", "traits"], ["action", "actions"], ["bonusAction", "bonusActions"], ["reaction", "reactions"],
  ["lairAction", "lairActions"], ["regionalEffect", "regionalEffects"],
];
const ABILITY_KEYS = ["str", "dex", "con", "int", "wis", "cha"];
const SPEED_KEYS = ["walkCm", "flyCm", "swimCm", "climbCm", "burrowCm"];

function lightweightAbilities(stat) {
  const values = Object.fromEntries(ABILITY_KEYS.filter((key) => Number.isFinite(stat?.abilityScores?.[key])).map((key) => [key, stat.abilityScores[key]]));
  return Object.keys(values).length ? values : undefined;
}

function lightweightSpeeds(stat) {
  const values = Object.fromEntries(SPEED_KEYS.filter((key) => Number.isFinite(stat?.speeds?.[key])).map((key) => [key, stat.speeds[key]]));
  if (typeof stat?.speeds?.hover === "boolean") values.hover = stat.speeds.hover;
  return Object.keys(values).length ? values : undefined;
}

function lightweightActions(stat) {
  const groups = ACTION_GROUPS.flatMap(([kind, field]) => Array.isArray(stat?.[field]) ? stat[field].map((action) => ({ kind, action })) : []);
  if (stat?.legendaryActions && Array.isArray(stat.legendaryActions.actions)) groups.push(...stat.legendaryActions.actions.map((action) => ({ kind: "legendaryAction", action })));
  const actions = groups.flatMap(({ kind, action }) => {
    const name = typeof action?.name === "string" ? action.name.trim() : "";
    if (!name) return [];
    const description = typeof action.description === "string" ? action.description : "";
    return [{ kind, name, searchText: normalizeName(`${name} ${description}`) }];
  });
  return actions.length ? actions : undefined;
}

function indexRecord(record, chunk) {
  const stat = record.statBlock ?? {};
  const abilityScores = lightweightAbilities(stat), speeds = lightweightSpeeds(stat), actionSearch = lightweightActions(stat);
  return {
    id: record.id,
    name: record.name,
    normalizedName: normalizeName(record.name),
    sourceId: record.sourceId,
    sourceEntryId: record.sourceEntryId,
    creatureType: stat.creatureType,
    size: stat.size,
    ...(stat.isSwarm === true ? { isSwarm: true } : {}),
    ...(typeof stat.hitPoints?.average === "number" && Number.isFinite(stat.hitPoints.average) ? { hitPoints: stat.hitPoints.average } : {}),
    ...(typeof stat.armorClass === "number" && Number.isFinite(stat.armorClass) ? { armorClass: stat.armorClass } : {}),
    ...(abilityScores ? { abilityScores } : {}),
    ...(speeds ? { speeds } : {}),
    ...(actionSearch ? { actionSearch } : {}),
    ...(stat.challengeRating !== undefined ? { challengeRating: stat.challengeRating } : {}),
    ...(Array.isArray(stat.tags) && stat.tags.length ? { tags: stat.tags } : {}),
    ...(Array.isArray(record.aliases) && record.aliases.length ? { aliases: record.aliases } : {}),
    ...(typeof record.existingId === "string" && record.existingId ? { existingId: record.existingId } : {}),
    ...(record.image ? { image: record.image } : {}),
    chunk,
  };
}

export async function chunkCatalog({ input = DEFAULT_INPUT, output = DEFAULT_OUTPUT, maxRecords = 500 } = {}) {
  await mkdir(output, { recursive: true });
  // Remove only files produced by this generator. This prevents stale raw JSON
  // from remaining beside the gzip-only corpus while leaving unrelated assets.
  for (const file of await readdir(output)) {
    if (/^(?:index|[a-z0-9-]+-\d{3})\.json(?:\.gz)?$/.test(file)) await unlink(resolve(output, file));
  }
  const referencesOutput = resolve(output, "references");
  await mkdir(referencesOutput, { recursive: true });
  for (const file of await readdir(referencesOutput)) if (/^[a-z0-9-]+-\d{3}\.json\.gz$/.test(file)) await unlink(resolve(referencesOutput, file));
  const catalog = JSON.parse(await readFile(input, "utf8"));
  if (!Array.isArray(catalog.records)) throw new Error("Catálogo sem records[]");
  const records = [...catalog.records].sort((left, right) => String(left.id).localeCompare(String(right.id)));
  const groups = new Map();
  for (const record of records) {
    const family = sourceFamily(record.sourceId);
    groups.set(family, [...(groups.get(family) ?? []), record]);
  }
  const chunks = [], indexRecords = [];
  for (const family of [...groups.keys()].sort()) {
    const familyRecords = groups.get(family);
    for (let offset = 0, part = 0; offset < familyRecords.length; offset += maxRecords, part += 1) {
      const chunkId = `${slug(family)}-${String(part + 1).padStart(3, "0")}`;
      const file = `${chunkId}.json.gz`;
      const chunk = { schemaVersion: 1, chunkId, sourceFamily: family, records: familyRecords.slice(offset, offset + maxRecords) };
      const content = `${JSON.stringify(chunk)}\n`;
      const contentBytes = Buffer.from(content);
      const compressed = gzipSync(contentBytes);
      await writeFile(resolve(output, file), compressed);
      chunks.push({ id: chunkId, path: file, sourceFamily: family, count: chunk.records.length, bytes: contentBytes.length, gzipBytes: compressed.length, sha256: sha256(compressed), contentSha256: sha256(contentBytes) });
      for (const record of chunk.records) indexRecords.push(indexRecord(record, file));
    }
  }
  const references = Array.isArray(catalog.references) ? [...catalog.references].filter((reference) => reference?.id && reference?.name && reference?.sourceId && reference?.reference?.status).sort((left, right) => String(left.id).localeCompare(String(right.id))) : [];
  const referenceChunks = [], referenceIndexRecords = [];
  const referenceGroups = new Map();
  for (const reference of references) {
    const family = sourceFamily(reference.sourceId);
    referenceGroups.set(family, [...(referenceGroups.get(family) ?? []), reference]);
  }
  for (const family of [...referenceGroups.keys()].sort()) {
    const familyReferences = referenceGroups.get(family);
    for (let offset = 0, part = 0; offset < familyReferences.length; offset += maxRecords, part += 1) {
      const chunkId = `${slug(family)}-${String(part + 1).padStart(3, "0")}`;
      const file = `references/${chunkId}.json.gz`;
      const chunk = { schemaVersion: 1, chunkId: `references-${chunkId}`, sourceFamily: family, records: familyReferences.slice(offset, offset + maxRecords).map((reference) => ({ id: reference.id, reference: reference.reference })) };
      const content = `${JSON.stringify(chunk)}\n`;
      const contentBytes = Buffer.from(content);
      const compressed = gzipSync(contentBytes);
      await writeFile(resolve(output, file), compressed);
      referenceChunks.push({ id: chunk.chunkId, path: file, sourceFamily: family, count: chunk.records.length, bytes: contentBytes.length, gzipBytes: compressed.length, sha256: sha256(compressed), contentSha256: sha256(contentBytes) });
      for (const reference of familyReferences.slice(offset, offset + maxRecords)) referenceIndexRecords.push({ id: reference.id, name: reference.name, sourceId: reference.sourceId, sourceEntryId: reference.sourceEntryId, status: reference.status, referenceChunk: file, source: "expanded" });
    }
  }
  const index = {
    schemaVersion: 1,
    generatedFrom: basename(input),
    lazyLoading: { indexContains: "search metadata only", chunkContains: "complete normalized records including sourceRefs, sourceText and remote image references" },
    imagePolicy: "HTTPS references only; media bytes are not copied or downloaded",
    recordCount: records.length,
    chunkCount: chunks.length,
    referenceCount: references.length,
    referenceChunkCount: referenceChunks.length,
    chunks,
    referenceChunks,
    sources: catalog.sources ?? [],
    audit: catalog.audit ?? {},
    records: [...indexRecords, ...referenceIndexRecords],
  };
  const indexContent = `${JSON.stringify(index)}\n`;
  const indexCompressed = gzipSync(Buffer.from(indexContent));
  await writeFile(resolve(output, "index.json.gz"), indexCompressed);
  return { output, recordCount: records.length, chunkCount: chunks.length, referenceCount: references.length, referenceChunkCount: referenceChunks.length, indexBytes: Buffer.byteLength(indexContent), indexGzipBytes: indexCompressed.length, chunkBytes: chunks.reduce((sum, chunk) => sum + chunk.bytes, 0), chunkGzipBytes: chunks.reduce((sum, chunk) => sum + chunk.gzipBytes, 0), referenceChunkBytes: referenceChunks.reduce((sum, chunk) => sum + chunk.bytes, 0), referenceChunkGzipBytes: referenceChunks.reduce((sum, chunk) => sum + chunk.gzipBytes, 0), index, chunks, referenceChunks };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const options = parseArgs(process.argv.slice(2));
  await mkdir(options.output, { recursive: true });
  chunkCatalog(options).then((result) => console.log(`records=${result.recordCount} chunks=${result.chunkCount} references=${result.referenceCount} referenceChunks=${result.referenceChunkCount} indexBytes=${result.indexBytes} indexGzipBytes=${result.indexGzipBytes} chunkBytes=${result.chunkBytes} chunkGzipBytes=${result.chunkGzipBytes}`)).catch((error) => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
}
