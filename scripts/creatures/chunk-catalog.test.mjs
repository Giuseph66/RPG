import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { chunkCatalog } from "./chunk-catalog.mjs";

test("gera índice de busca e chunks completos sem duplicar ou perder registros", async () => {
  const root = await mkdtemp(join(tmpdir(), "creature-chunks-"));
  const input = join(root, "catalog.json"), output = join(root, "chunks");
  const records = [
    { id: "b", name: "Lobo", sourceId: "homebrew-creature-x", sourceEntryId: "b", aliases: ["Wolf"], existingId: "appendix-a-lobo", fingerprint: "b", statBlock: { creatureType: "beast", size: "medium", armorClass: 10, hitPoints: { average: 11 }, isSwarm: false, sourceText: { lore: "full" } }, image: { url: "https://example.test/wolf.webp", origin: "remote", sourceId: "homebrew-creature-x" } },
    { id: "a", name: "Aboleth", sourceId: "open5e-v2-creatures", sourceEntryId: "a", fingerprint: "a", statBlock: { creatureType: "aberration", size: "large", challengeRating: { numerator: 10, denominator: 1 }, sourceRefs: [{ sourceId: "open5e" }] } },
  ];
  await writeFile(input, JSON.stringify({ schemaVersion: 1, records, sources: [{ id: "open5e-v2-creatures", licenseStatus: "unknown" }], audit: { accepted: records.length } }));
  const result = await chunkCatalog({ input, output, maxRecords: 1 });
  assert.equal(result.recordCount, 2);
  assert.equal(result.chunkCount, 2);
  const readJson = async (file) => JSON.parse(gunzipSync(await readFile(join(output, file)), "utf8"));
  const index = await readJson("index.json.gz");
  assert.match(index.chunks[0].sha256, /^[a-f0-9]{64}$/);
  assert.equal(index.chunks[0].contentSha256, createHash("sha256").update(gunzipSync(await readFile(join(output, index.chunks[0].path)))).digest("hex"));
  assert.deepEqual(new Set(index.records.map((record) => record.id)), new Set(["a", "b"]));
  const abolethIndex = index.records.find((record) => record.id === "a");
  const wolfIndex = index.records.find((record) => record.id === "b");
  assert.equal(abolethIndex.chunk, "open5e-001.json.gz");
  assert.equal(wolfIndex.image.url, "https://example.test/wolf.webp");
  assert.deepEqual(wolfIndex.aliases, ["Wolf"]);
  assert.equal(wolfIndex.existingId, "appendix-a-lobo");
  assert.equal(wolfIndex.hitPoints, 11);
  assert.equal(wolfIndex.armorClass, 10);
  const chunk = await readJson(abolethIndex.chunk);
  assert.equal(chunk.records[0].statBlock.challengeRating.numerator, 10);
});

test("separa referências incompletas em chunks gzip sem misturar blocos adotáveis", async () => {
  const root = await mkdtemp(join(tmpdir(), "creature-reference-chunks-"));
  const input = join(root, "catalog.json"), output = join(root, "chunks");
  const reference = { id: "dm-a-mi-kuk", name: "A-mi-kuk", sourceId: "dm-toolkit-legacy-details-a-mi-kuk", sourceEntryId: "a-mi-kuk", status: "metadata", reference: { status: "metadata", description: "Descrição preservada.", publisher: "Kobold Press", book: "Tome of Beasts", knownProperties: { Size: "Huge" }, sourceUrl: "https://apisearch.thedmstoolkit.com/api/legacy/monsters/a-mi-kuk" } };
  await writeFile(input, JSON.stringify({ schemaVersion: 1, records: [{ id: "ready", name: "Pronto", sourceId: "5etools-current-ready", statBlock: { creatureType: "beast", size: "medium", armorClass: 10, hitPoints: { average: 4 }, abilityScores: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, challengeRating: { numerator: 0, denominator: 1 } } }], references: [reference], sources: [], audit: {} }));
  const result = await chunkCatalog({ input, output, maxRecords: 500 });
  assert.equal(result.recordCount, 1);
  assert.equal(result.referenceCount, 1);
  assert.equal(result.referenceChunkCount, 1);
  const readJson = async (file) => JSON.parse(gunzipSync(await readFile(join(output, file)), "utf8"));
  const index = await readJson("index.json.gz");
  const entry = index.records.find((item) => item.id === reference.id);
  assert.equal(entry.status, "metadata");
  assert.equal(entry.referenceChunk, "references/dm-toolkit-001.json.gz");
  assert.match(index.referenceChunks[0].sha256, /^[a-f0-9]{64}$/);
  assert.equal(index.referenceChunks[0].contentSha256, createHash("sha256").update(gunzipSync(await readFile(join(output, index.referenceChunks[0].path)))).digest("hex"));
  const chunk = await readJson(entry.referenceChunk);
  assert.equal(chunk.records[0].reference.description, "Descrição preservada.");
  assert.equal(chunk.records[0].reference.publisher, "Kobold Press");
});
