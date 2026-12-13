#!/usr/bin/env node

/**
 * Builds a small, deterministic index of remote creature artwork references
 * from 5etools fluff files. It reads JSON only; it never requests image bytes.
 */
import { readFile, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const DEFAULT_FLUFF_INDEX_URL =
  "https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/main/data/bestiary/fluff-index.json";
export const DEFAULT_IMAGE_BASE_URL =
  "https://raw.githubusercontent.com/5etools-mirror-3/5etools-img/main/";
export const SCHEMA_VERSION = 1;

const HERE = dirname(fileURLToPath(import.meta.url));
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/u;

const nonEmptyString = (value) => (typeof value === "string" && value.trim() ? value.trim() : undefined);

/**
 * Encode each URL path segment without changing separators. Decoding first
 * makes the function safe for both raw and already percent-encoded 5etools
 * paths, while malformed percent escapes are rejected.
 */
export function encodePathSegments(value) {
  const raw = nonEmptyString(value);
  if (!raw || raw.startsWith("/") || raw.startsWith("\\") || raw.includes("\\") || CONTROL_CHARS.test(raw)) return undefined;
  if (/^[a-z][a-z\d+.-]*:/iu.test(raw) || raw.startsWith("//")) return undefined;

  const segments = raw.split("/");
  if (segments.some((segment) => !segment || segment === "." || segment === ".." || segment.includes("?") || segment.includes("#"))) return undefined;
  try {
    return segments
      .map((segment) => {
        const decoded = decodeURIComponent(segment);
        // RFC 3986 additionally escapes the five characters left untouched by
        // encodeURIComponent, so an apostrophe cannot alter a copied URL.
        return encodeURIComponent(decoded).replace(/[!'()*]/gu, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
      })
      .join("/");
  } catch {
    return undefined;
  }
}

function safeInternalUrl(path, imageBaseUrl) {
  const encodedPath = encodePathSegments(path);
  if (!encodedPath) return undefined;
  try {
    const base = new URL(imageBaseUrl);
    if (base.protocol !== "https:" || !base.pathname.endsWith("/")) return undefined;
    return new URL(encodedPath, base).href;
  } catch {
    return undefined;
  }
}

export function safeExternalUrl(value) {
  const raw = nonEmptyString(value);
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.username || url.password || url.hostname === "") return undefined;
    return url.href;
  } catch {
    return undefined;
  }
}

function copyImageMetadata(image) {
  const metadata = {};
  for (const field of ["type", "width", "height", "format", "alt", "altText", "caption", "credit", "source"]) {
    const value = image?.[field];
    if ((typeof value === "string" && value.trim()) || (typeof value === "number" && Number.isFinite(value))) metadata[field] = value;
  }
  return metadata;
}

/** Convert one 5etools image object to a validated remote reference. */
export function imageReference(image, { imageBaseUrl = DEFAULT_IMAGE_BASE_URL } = {}) {
  if (!image || typeof image !== "object" || !image.href || typeof image.href !== "object") return undefined;
  const href = image.href;
  const metadata = copyImageMetadata(image);
  if (href.type === "internal") {
    const path = nonEmptyString(href.path);
    const url = safeInternalUrl(path, imageBaseUrl);
    return url ? { ...metadata, hrefType: "internal", path, url } : undefined;
  }
  if (href.type === "external") {
    const url = safeExternalUrl(href.url);
    return url ? { ...metadata, hrefType: "external", url } : undefined;
  }
  return undefined;
}

function creatureKey(name, source) {
  return `${name}|${source}`;
}

function recordFromEntry(entry, { sourceHint, sourceRef, imageBaseUrl }) {
  if (!entry || typeof entry !== "object") return { kind: "rejected", reason: "entry" };
  const name = nonEmptyString(entry.name);
  const source = nonEmptyString(entry.source) ?? nonEmptyString(sourceHint);
  if (!name || !source) return { kind: "rejected", reason: "identity" };
  if (!Array.isArray(entry.images) || entry.images.length === 0) return { kind: "missing", name, source };

  const images = [];
  let rejected = 0;
  for (const image of entry.images) {
    const reference = imageReference(image, { imageBaseUrl });
    if (!reference) {
      rejected += 1;
      continue;
    }
    if (!images.some((candidate) => candidate.url === reference.url)) images.push(reference);
  }
  if (!images.length) return { kind: "rejected", reason: "image", name, source, rejected };
  return { kind: "record", record: { key: creatureKey(name, source), name, source, images, sourceRefs: [sourceRef] }, rejected };
}

function mergeRecords(current, incoming) {
  const images = [...current.images];
  for (const image of incoming.images) if (!images.some((candidate) => candidate.url === image.url)) images.push(image);
  const sourceRefs = [...current.sourceRefs];
  for (const sourceRef of incoming.sourceRefs) if (sourceRef && !sourceRefs.includes(sourceRef)) sourceRefs.push(sourceRef);
  return { ...current, images, sourceRefs };
}

/**
 * Build the persisted contract from already-loaded fluff JSON files.
 * `files` is [{sourceHint, sourceRef, data}], which keeps network and disk I/O
 * outside the deterministic transformation and makes fixtures straightforward.
 */
export function buildImageIndex({ files, imageBaseUrl = DEFAULT_IMAGE_BASE_URL } = {}) {
  const byKey = new Map();
  const audit = {
    fluffFiles: 0,
    sources: 0,
    recordsScanned: 0,
    recordsWithImages: 0,
    recordsMissingImages: 0,
    imageRefsScanned: 0,
    imageRefsAccepted: 0,
    imagesAccepted: 0,
    imagesRejected: 0,
    duplicateRecords: 0,
    duplicateImages: 0,
  };

  for (const file of files ?? []) {
    audit.fluffFiles += 1;
    if (file?.sourceHint) audit.sources += 1;
    const entries = Array.isArray(file?.data)
      ? file.data
      : file?.data?.monsterFluff ?? file?.data?.monster ?? file?.data?.creature ?? file?.data?.entries;
    if (!Array.isArray(entries)) continue;
    for (const entry of entries) {
      audit.recordsScanned += 1;
      audit.imageRefsScanned += Array.isArray(entry?.images) ? entry.images.length : 0;
      const result = recordFromEntry(entry, { sourceHint: file.sourceHint, sourceRef: file.sourceRef, imageBaseUrl });
      if (result.kind === "missing") {
        audit.recordsMissingImages += 1;
        continue;
      }
      if (result.kind !== "record") {
        audit.imagesRejected += result.rejected ?? 0;
        continue;
      }
      audit.recordsWithImages += 1;
      audit.imageRefsAccepted += result.record.images.length;
      audit.imagesRejected += result.rejected ?? 0;
      const current = byKey.get(result.record.key);
      if (!current) {
        byKey.set(result.record.key, result.record);
        continue;
      }
      audit.duplicateRecords += 1;
      const before = current.images.length;
      const merged = mergeRecords(current, result.record);
      audit.duplicateImages += result.record.images.length - (merged.images.length - before);
      byKey.set(result.record.key, merged);
    }
  }

  const records = [...byKey.values()];
  return {
    schemaVersion: SCHEMA_VERSION,
    generator: "5etools-fluff-images",
    imageBaseUrl,
    records,
    audit: { ...audit, imagesAccepted: records.reduce((count, record) => count + record.images.length, 0), recordsIndexed: records.length },
  };
}

function isHttpUrl(value) {
  return typeof value === "string" && /^https?:\/\//iu.test(value);
}

export async function readJsonSource(location) {
  if (isHttpUrl(location)) {
    const response = await fetch(location);
    if (!response.ok) throw new Error(`Falha ao ler ${location}: HTTP ${response.status}`);
    return response.json();
  }
  return JSON.parse(await readFile(location, "utf8"));
}

function resolveSourceLocation(indexLocation, reference) {
  if (isHttpUrl(reference)) return reference;
  if (isHttpUrl(indexLocation)) return new URL(reference, indexLocation).href;
  return resolve(dirname(indexLocation), reference);
}

function sourceEntries(fluffIndex) {
  if (Array.isArray(fluffIndex)) return fluffIndex.map((value) => [undefined, value]);
  return Object.entries(fluffIndex ?? {}).filter(([, value]) => typeof value === "string");
}

export async function generateImageIndex({ fluffIndexLocation = DEFAULT_FLUFF_INDEX_URL, imageBaseUrl = DEFAULT_IMAGE_BASE_URL } = {}) {
  const fluffIndex = await readJsonSource(fluffIndexLocation);
  const files = [];
  for (const [sourceHint, reference] of sourceEntries(fluffIndex)) {
    const sourceRef = resolveSourceLocation(fluffIndexLocation, reference);
    const data = await readJsonSource(sourceRef);
    files.push({ sourceHint, sourceRef, data });
  }
  return buildImageIndex({ files, imageBaseUrl });
}

function parseArgs(args) {
  const options = { fluffIndexLocation: DEFAULT_FLUFF_INDEX_URL, imageBaseUrl: DEFAULT_IMAGE_BASE_URL, output: resolve(HERE, "index.json") };
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === "--fluff-index" || arg === "--fluff-index-url") options.fluffIndexLocation = args[++i];
    else if (arg === "--image-base") options.imageBaseUrl = args[++i];
    else if (arg === "--output") options.output = resolve(args[++i]);
    else if (arg === "--help" || arg === "-h") return undefined;
    else throw new Error(`Opção desconhecida: ${arg}`);
  }
  return options;
}

export function usage() {
  return [
    "Uso: node scripts/creature-images/index.mjs [opções]",
    "  --fluff-index <URL|arquivo>  fluff-index.json (padrão: 5etools main)",
    "  --image-base <URL>           base HTTPS do repositório 5etools-img",
    "  --output <arquivo>           índice JSON (padrão: scripts/creature-images/index.json)",
  ].join("\n");
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  try {
    const options = parseArgs(process.argv.slice(2));
    if (!options) {
      console.log(usage());
    } else {
      const result = await generateImageIndex(options);
      await writeFile(options.output, `${JSON.stringify(result, null, 2)}\n`, "utf8");
      console.log(`Índice de imagens: ${result.records.length} criaturas, ${result.audit.imagesAccepted} URLs (${options.output})`);
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
