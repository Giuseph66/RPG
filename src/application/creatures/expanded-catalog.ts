import { isCreatureStatBlock, isSafeCreatureImageSource, type CreatureImageReference, type CreatureStatBlock, type CreatureType } from "@domain/creatures";
import type { Ability } from "@domain/contracts/primitives";
import { CREATURE_IMAGE_MANIFEST } from "@data/creatures/image-manifest";

/** Public location emitted by the creature catalogue generator. */
export const DEFAULT_CREATURE_INDEX_URL = "/corpus/creatures/index.json.gz";
export const CREATURE_INDEX_SCHEMA_VERSION = 1;
export const CREATURE_CATALOG_CACHE_NAME = "rpg-companion-creatures-v1";
export const DEFAULT_CREATURE_RESULT_LIMIT = 48;

export type CreatureCatalogSource = "existing" | "expanded";
export type CreatureCatalogEntryStatus = "ready" | "metadata" | "dynamic";
export type CreatureActionIndexKind = "trait" | "action" | "bonusAction" | "reaction" | "legendaryAction" | "lairAction" | "regionalEffect";

export interface CreatureActionIndex {
  readonly kind: CreatureActionIndexKind;
  readonly name: string;
  /** Normalized name + description used for text search; full action data stays lazy in detail chunks. */
  readonly searchText: string;
}

export interface CreatureReferenceSummary {
  readonly status: "metadata" | "dynamic";
  readonly description?: string;
  readonly publisher?: string;
  readonly book?: string;
  readonly knownProperties?: Readonly<Record<string, string | number>>;
  readonly missingFields?: readonly string[];
  readonly scalingNotes?: string;
  /** HTTPS URL supplied by the source or a verified canonical endpoint. */
  readonly sourceUrl?: string;
}

export interface CreatureReferenceDetail {
  readonly id: string;
  readonly name: string;
  readonly sourceId: string;
  readonly sourceEntryId?: string;
  readonly status: "metadata" | "dynamic";
  readonly reference: CreatureReferenceSummary;
}

export interface CreatureIndexEntry {
  readonly id: string;
  readonly name: string;
  readonly aliases?: readonly string[];
  /** Omitted in schema v1 fixtures; absence means the legacy ready status. */
  readonly status?: CreatureCatalogEntryStatus;
  readonly creatureType?: CreatureType;
  readonly size?: CreatureStatBlock["size"];
  readonly isSwarm?: boolean;
  readonly challengeRating?: CreatureStatBlock["challengeRating"];
  readonly hitPoints?: number;
  readonly armorClass?: number;
  /** Lightweight combat metadata; complete stat blocks remain in lazy chunks. */
  readonly abilityScores?: Partial<Readonly<Record<Ability, number>>>;
  readonly speeds?: Readonly<{ readonly walkCm?: number; readonly climbCm?: number; readonly swimCm?: number; readonly flyCm?: number; readonly burrowCm?: number; readonly hover?: boolean }>;
  readonly actionSearch?: readonly CreatureActionIndex[];
  /** URL HTTPS (or same-origin path) kept as metadata; bytes are loaded by the UI only. */
  readonly image?: CreatureImageReference;
  readonly tags?: readonly string[];
  readonly sourceId: string;
  readonly sourceEntryId?: string;
  /** Explicit mapping used when an imported record has a known catalogue equivalent. */
  readonly existingId?: string;
  /** Relative or absolute URL of the detail chunk containing this entry. */
  readonly chunk?: string;
  /** SHA-256 of the published chunk bytes, when the index provides it. */
  readonly chunkSha256?: string;
  /** SHA-256 of decoded JSON bytes, for fetch responses auto-decompressed by a CDN. */
  readonly chunkContentSha256?: string;
  /** Lazy chunk containing metadata/dynamic reference details. */
  readonly referenceChunk?: string;
  /** SHA-256 of the reference chunk bytes, when explicitly published. */
  readonly referenceChunkSha256?: string;
  /** SHA-256 of decoded reference JSON bytes, for auto-decompressed responses. */
  readonly referenceChunkContentSha256?: string;
  readonly reference?: CreatureReferenceSummary;
  readonly source: CreatureCatalogSource;
}
export interface CreatureChunkDescriptor {
  readonly id?: string;
  readonly path: string;
  readonly count?: number;
  /** SHA-256 of the published gzip bytes; optional for older schema-v1 indexes. */
  readonly sha256?: string;
  /** SHA-256 of the uncompressed JSON bytes returned by some servers. */
  readonly contentSha256?: string;
}

export interface CreatureIndexDocument {
  readonly schemaVersion: number;
  readonly entries: readonly CreatureIndexEntry[];
  readonly chunks: readonly CreatureChunkDescriptor[];
  readonly referenceChunks?: readonly CreatureChunkDescriptor[];
}

export interface CreatureSearchFilters {
  readonly query?: string;
  readonly creatureType?: CreatureType;
  /** Qualquer um destes tipos (junto com `creatureType`, se houver). */
  readonly creatureTypes?: readonly CreatureType[];
  /** Qualquer um destes NDs exatos (1/4 = 0.25). */
  readonly challenges?: readonly number[];
  readonly size?: CreatureStatBlock["size"];
  readonly minChallenge?: number;
  readonly maxChallenge?: number;
  readonly minHitPoints?: number;
  readonly maxHitPoints?: number;
  readonly minArmorClass?: number;
  readonly maxArmorClass?: number;
  readonly minStrength?: number;
  readonly maxStrength?: number;
  readonly minDexterity?: number;
  readonly maxDexterity?: number;
  readonly minConstitution?: number;
  readonly maxConstitution?: number;
  readonly minIntelligence?: number;
  readonly maxIntelligence?: number;
  readonly minWisdom?: number;
  readonly maxWisdom?: number;
  readonly minCharisma?: number;
  readonly maxCharisma?: number;
  readonly minWalkSpeed?: number;
  readonly maxWalkSpeed?: number;
  readonly minFlySpeed?: number;
  readonly maxFlySpeed?: number;
  readonly minSwimSpeed?: number;
  readonly maxSwimSpeed?: number;
  readonly minClimbSpeed?: number;
  readonly maxClimbSpeed?: number;
  readonly minBurrowSpeed?: number;
  readonly maxBurrowSpeed?: number;
  readonly hover?: boolean;
  readonly actionQuery?: string;
  readonly actionKind?: CreatureActionIndexKind;
  readonly includeSwarms?: boolean;
  /** Defaults to true; false limits results to validated combat-ready fichas. */
  readonly includeReferences?: boolean;
  /** Limits results to one origin, e.g. only the imported ("expanded") entries next to the book list. */
  readonly source?: CreatureCatalogSource;
  /** "relevance" (padrão): nomes que batem com a busca primeiro, fichas prontas antes de referências. "name": só ordem alfabética. */
  readonly order?: "relevance" | "name";
  /** Ordena pelo valor do índice; entradas sem o valor ficam de fora. */
  readonly sortBy?: "challengeRating" | "hitPoints" | "armorClass" | "walkSpeed" | "flySpeed" | "swimSpeed" | "climbSpeed" | "burrowSpeed" | Ability;
  readonly descending?: boolean;
  /** Com `sortBy`, mantém só as primeiras N de cada ND. */
  readonly perChallenge?: number;
  /** Zero-based result offset; detail chunks remain lazy. */
  readonly offset?: number;
  readonly limit?: number;
}

export interface CreatureCatalogSearchResult {
  readonly entries: readonly CreatureIndexEntry[];
  readonly total: number;
  readonly offset: number;
  readonly limit: number;
  readonly hasMore: boolean;
  readonly source: "network" | "cache" | "fallback";
  readonly warning?: string;
}

export type CreatureCatalogErrorCode = "network" | "http" | "invalid-index" | "invalid-chunk" | "not-found" | "not-combat-ready" | "unsupported-compression" | "unsupported-hash";

export interface CreatureCatalogError {
  readonly code: CreatureCatalogErrorCode;
  readonly message: string;
  readonly url?: string;
}

export type CreatureCatalogResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: CreatureCatalogError };

export interface CreatureCatalogCache {
  readonly match: (url: string) => Promise<Response | undefined>;
  readonly put: (url: string, response: Response) => Promise<void>;
}

export interface ExpandedCreatureCatalogOptions {
  readonly indexUrl?: string;
  readonly fetch?: typeof globalThis.fetch;
  readonly cache?: CreatureCatalogCache;
  /** Existing PHB/custom entries always win over imported entries. */
  readonly existing?: readonly CreatureStatBlock[];
  readonly resultLimit?: number;
}

export interface ExpandedCreatureCatalog {
  loadIndex(): Promise<CreatureCatalogResult<CreatureIndexDocument>>;
  search(filters?: CreatureSearchFilters): Promise<CreatureCatalogResult<CreatureCatalogSearchResult>>;
  getById(id: string): Promise<CreatureCatalogResult<CreatureStatBlock>>;
  getReferenceById(id: string): Promise<CreatureCatalogResult<CreatureReferenceDetail>>;
  clear(): void;
  status(): { readonly source: "idle" | "network" | "cache" | "fallback"; readonly warning?: string };
}

interface RawRecord {
  readonly id?: unknown;
  readonly name?: unknown;
  readonly sourceId?: unknown;
  readonly sourceEntryId?: unknown;
  readonly statBlock?: unknown;
  readonly image?: unknown;
  readonly [key: string]: unknown;
}

interface RawIndexEntry {
  readonly id?: unknown;
  readonly name?: unknown;
  readonly aliases?: unknown;
  readonly creatureType?: unknown;
  readonly size?: unknown;
  readonly isSwarm?: unknown;
  readonly challengeRating?: unknown;
  readonly hitPoints?: unknown;
  readonly armorClass?: unknown;
  readonly abilityScores?: unknown;
  readonly speeds?: unknown;
  readonly actionSearch?: unknown;
  readonly tags?: unknown;
  readonly image?: unknown;
  readonly sourceId?: unknown;
  readonly sourceEntryId?: unknown;
  readonly existingId?: unknown;
  readonly chunk?: unknown;
  readonly chunkPath?: unknown;
  readonly detailChunk?: unknown;
  readonly chunkSha256?: unknown;
  readonly chunkContentSha256?: unknown;
  readonly sha256?: unknown;
  readonly gzipSha256?: unknown;
  readonly contentSha256?: unknown;
  readonly status?: unknown;
  readonly referenceChunk?: unknown;
  readonly referenceChunkSha256?: unknown;
  readonly referenceChunkContentSha256?: unknown;
  readonly reference?: unknown;
  readonly [key: string]: unknown;
}

type JsonReadResult =
  | { readonly ok: true; readonly value: unknown; readonly source: "cache" | "network" }
  | { readonly ok: false; readonly error: CreatureCatalogError };

interface JsonReadOptions {
  /** Validate the decoded document before returning it or writing it to cache. */
  readonly validate?: (value: unknown) => boolean;
  /** Cache-only namespace; network requests continue to use the original URL. */
  readonly cacheKey?: (url: string) => string;
  /** Expected digest of response bytes, before gzip/JSON decoding. */
  readonly sha256?: string;
  /** Expected digest when response bytes are already decoded JSON. */
  readonly contentSha256?: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const asText = (value: unknown): string | undefined => typeof value === "string" && value.trim() ? value.trim() : undefined;
const asTextArray = (value: unknown): readonly string[] | undefined => Array.isArray(value) && value.every((item) => typeof item === "string") ? value : undefined;
const asSha256 = (value: unknown): string | undefined => typeof value === "string" && /^[a-f0-9]{64}$/i.test(value.trim()) ? value.trim().toLowerCase() : undefined;
const ABILITY_KEYS = ["str", "dex", "con", "int", "wis", "cha"] as const;
const SPEED_KEYS = ["walkCm", "flyCm", "swimCm", "climbCm", "burrowCm"] as const;
const ACTION_KINDS: readonly CreatureActionIndexKind[] = ["trait", "action", "bonusAction", "reaction", "legendaryAction", "lairAction", "regionalEffect"];

function abilityScoresIndex(value: unknown): Partial<Readonly<Record<Ability, number>>> | undefined {
  if (!isRecord(value)) return undefined;
  const result: Partial<Record<Ability, number>> = {};
  for (const key of ABILITY_KEYS) if (typeof value[key] === "number" && Number.isFinite(value[key])) result[key] = value[key] as number;
  return Object.keys(result).length ? result : undefined;
}

function speedsIndex(value: unknown): CreatureIndexEntry["speeds"] {
  if (!isRecord(value)) return undefined;
  const result: Record<string, number> = {};
  for (const key of SPEED_KEYS) if (typeof value[key] === "number" && Number.isFinite(value[key])) result[key] = value[key] as number;
  if (typeof value.hover === "boolean") return { ...result, hover: value.hover };
  return Object.keys(result).length ? result as CreatureIndexEntry["speeds"] : undefined;
}

function actionSearchIndex(value: unknown): readonly CreatureActionIndex[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const result = value.flatMap((item): CreatureActionIndex[] => {
    if (!isRecord(item) || typeof item.name !== "string" || !item.name.trim() || typeof item.searchText !== "string") return [];
    if (!ACTION_KINDS.includes(item.kind as CreatureActionIndexKind)) return [];
    return [{ kind: item.kind as CreatureActionIndexKind, name: item.name.trim(), searchText: normalizeCreatureSearchText(item.searchText) }];
  });
  return result.length ? result : undefined;
}

function canonicalReferenceUrl(sourceId: string, sourceEntryId?: string): string | undefined {
  if (!sourceId.startsWith("dm-toolkit-legacy-details-") || !sourceEntryId || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(sourceEntryId)) return undefined;
  return `https://apisearch.thedmstoolkit.com/api/legacy/monsters/${encodeURIComponent(sourceEntryId)}`;
}

function safeReferenceUrl(value: unknown, sourceId: string, sourceEntryId?: string): string | undefined {
  const supplied = asText(value);
  if (supplied && /^https:\/\//i.test(supplied)) return supplied;
  return canonicalReferenceUrl(sourceId, sourceEntryId);
}

function referenceSummary(value: unknown, status: "metadata" | "dynamic", sourceId: string, sourceEntryId?: string): CreatureReferenceSummary | undefined {
  if (!isRecord(value)) return undefined;
  const knownProperties = isRecord(value.knownProperties)
    ? Object.fromEntries(Object.entries(value.knownProperties).filter(([, item]) => (typeof item === "string" && item.trim()) || (typeof item === "number" && Number.isFinite(item)))) as Readonly<Record<string, string | number>>
    : undefined;
  const summary: CreatureReferenceSummary = {
    status,
    ...(asText(value.description) ? { description: asText(value.description) } : {}),
    ...(asText(value.publisher) ? { publisher: asText(value.publisher) } : {}),
    ...(asText(value.book) ? { book: asText(value.book) } : {}),
    ...(knownProperties && Object.keys(knownProperties).length ? { knownProperties } : {}),
    ...(asTextArray(value.missingFields)?.length ? { missingFields: asTextArray(value.missingFields) } : {}),
    ...(asText(value.scalingNotes) ? { scalingNotes: asText(value.scalingNotes) } : {}),
  };
  const sourceUrl = safeReferenceUrl(value.sourceUrl ?? value.url, sourceId, sourceEntryId);
  return sourceUrl ? { ...summary, sourceUrl } : summary;
}

function imageReference(value: unknown, sourceId?: string): CreatureImageReference | undefined {
  if (!isRecord(value)) return undefined;
  const src = asText(value.src) ?? asText(value.url);
  if (!src || !isSafeCreatureImageSource(src)) return undefined;
  return {
    src,
    origin: "remote",
    ...(sourceId ? { sourceId } : {}),
    ...(asText(value.alt) ? { alt: asText(value.alt) } : {}),
    ...(asText(value.attribution) ? { attribution: asText(value.attribution) } : {}),
    ...(asText(value.license) ? { license: asText(value.license) } : {}),
  };
}

/** Portuguese labels, so searches typed in the app language ("besta", "dragão grande") also match imported English entries. */
const TYPE_SEARCH_LABELS: Readonly<Record<CreatureType, string>> = { aberration: "aberração", beast: "besta", celestial: "celestial", construct: "constructo", dragon: "dragão", elemental: "elemental", fey: "fada", fiend: "ínfero", giant: "gigante", humanoid: "humanoide", monstrosity: "monstruosidade", ooze: "limo", plant: "planta", undead: "morto-vivo" };
const SIZE_SEARCH_LABELS: Readonly<Record<CreatureStatBlock["size"], string>> = { tiny: "miúda", small: "pequena", medium: "média", large: "grande", huge: "enorme", gargantuan: "imensa" };

interface SearchKey { readonly text: string; readonly name: string }
const searchKeysByDocument = new WeakMap<CreatureIndexDocument, ReadonlyMap<CreatureIndexEntry, SearchKey>>();

/** Texto normalizado de cada entrada, calculado uma vez por índice: normalizar 41 mil nomes a cada busca travava a tela. */
function searchKeysFor(document: CreatureIndexDocument): ReadonlyMap<CreatureIndexEntry, SearchKey> {
  const known = searchKeysByDocument.get(document);
  if (known) return known;
  const keys = new Map(document.entries.map((entry) => [entry, {
    text: normalizeCreatureSearchText([entry.name, ...(entry.aliases ?? []), ...(entry.tags ?? []), entry.sourceId, entry.creatureType, entry.creatureType ? TYPE_SEARCH_LABELS[entry.creatureType] : "", entry.size ? SIZE_SEARCH_LABELS[entry.size] : ""].filter(Boolean).join(" ")),
    name: normalizeCreatureSearchText(entry.name).replace(/^[^\p{L}\p{N}]+/u, ""),
  }]));
  searchKeysByDocument.set(document, keys);
  return keys;
}

export function normalizeCreatureSearchText(value: string): string {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR").trim().replace(/\s+/g, " ");
}

function entryStatus(entry: CreatureIndexEntry): CreatureCatalogEntryStatus {
  return entry.status ?? "ready";
}

function challengeNumber(value: CreatureStatBlock["challengeRating"] | undefined): number | undefined {
  return value === null || value === undefined ? undefined : value.numerator / value.denominator;
}

function rangeMatches(value: number | undefined, min: number | undefined, max: number | undefined): boolean {
  return min === undefined && max === undefined ? true : value !== undefined && (min === undefined || value >= min) && (max === undefined || value <= max);
}

function asChallenge(value: unknown): CreatureStatBlock["challengeRating"] | undefined {
  if (value === null) return null;
  if (!isRecord(value)) return undefined;
  const numerator = value.numerator, denominator = value.denominator;
  if (typeof numerator !== "number" || typeof denominator !== "number" || !Number.isInteger(numerator) || !Number.isInteger(denominator) || denominator <= 0) return undefined;
  return { numerator, denominator };
}

function asIndexEntry(value: unknown, source: CreatureCatalogSource): CreatureIndexEntry | undefined {
  if (!isRecord(value)) return undefined;
  const raw = value as RawIndexEntry;
  const id = asText(raw.id), name = asText(raw.name), sourceId = asText(raw.sourceId);
  const status = raw.status === "metadata" || raw.status === "dynamic" ? raw.status : "ready";
  const creatureType = asText(raw.creatureType) as CreatureType | undefined;
  const size = asText(raw.size) as CreatureStatBlock["size"] | undefined;
  const challengeRating = asChallenge(raw.challengeRating);
  const sourceEntryId = asText(raw.sourceEntryId);
  const chunkSha256 = asSha256(raw.chunkSha256 ?? raw.sha256 ?? raw.gzipSha256);
  const chunkContentSha256 = asSha256(raw.chunkContentSha256 ?? raw.contentSha256);
  const referenceChunk = asText(raw.referenceChunk);
  const referenceChunkSha256 = asSha256(raw.referenceChunkSha256);
  const referenceChunkContentSha256 = asSha256(raw.referenceChunkContentSha256);
  const reference = status === "ready" ? undefined : referenceSummary(raw.reference, status, sourceId ?? "", sourceEntryId);
  const abilityScores = abilityScoresIndex(raw.abilityScores);
  const speeds = speedsIndex(raw.speeds);
  const actionSearch = actionSearchIndex(raw.actionSearch);
  if (!id || !name || !sourceId || (status === "ready" && (!creatureType || !size || challengeRating === undefined)) || (status !== "ready" && !reference && !referenceChunk)) return undefined;
  const chunk = asText(raw.chunk) ?? asText(raw.chunkPath) ?? asText(raw.detailChunk);
  const image = imageReference(raw.image, sourceId);
  return {
    id, name, status, ...(creatureType ? { creatureType } : {}), ...(size ? { size } : {}), ...(challengeRating !== undefined ? { challengeRating } : {}), sourceId,
    ...(asTextArray(raw.aliases) ? { aliases: asTextArray(raw.aliases) } : {}),
    ...(raw.isSwarm === true ? { isSwarm: true } : {}),
    ...(typeof raw.hitPoints === "number" && Number.isFinite(raw.hitPoints) ? { hitPoints: raw.hitPoints } : {}),
    ...(typeof raw.armorClass === "number" && Number.isFinite(raw.armorClass) ? { armorClass: raw.armorClass } : {}),
    ...(abilityScores ? { abilityScores } : {}),
    ...(speeds ? { speeds } : {}),
    ...(actionSearch ? { actionSearch } : {}),
    ...(image ? { image } : {}),
    ...(asTextArray(raw.tags) ? { tags: asTextArray(raw.tags) } : {}),
    ...(sourceEntryId ? { sourceEntryId } : {}),
    ...(asText(raw.existingId) ? { existingId: asText(raw.existingId) } : {}),
    ...(chunk ? { chunk } : {}),
    ...(chunkSha256 ? { chunkSha256 } : {}),
    ...(chunkContentSha256 ? { chunkContentSha256 } : {}),
    ...(referenceChunk ? { referenceChunk } : {}),
    ...(referenceChunkSha256 ? { referenceChunkSha256 } : {}),
    ...(referenceChunkContentSha256 ? { referenceChunkContentSha256 } : {}),
    ...(reference ? { reference } : {}),
    source,
  };
}

function rawArray(value: unknown): readonly unknown[] | undefined {
  if (Array.isArray(value)) return value;
  if (!isRecord(value)) return undefined;
  for (const key of ["entries", "records", "creatures", "items"]) if (Array.isArray(value[key])) return value[key];
  return undefined;
}

/** Mesma criatura com outra grafia: "Vulture, Giant" (5etools) e "Giant Vulture" (SRD) viram a mesma chave. */
function duplicateKey(name: string): string {
  const normalized = normalizeCreatureSearchText(name);
  const inverted = /^([^,]+),\s*([^,]+)$/.exec(normalized);
  return inverted ? `${inverted[2]} ${inverted[1]}` : normalized;
}

function existingIndex(existing: readonly CreatureStatBlock[]): readonly CreatureIndexEntry[] {
  return existing.map((creature) => ({
    id: String(creature.id), name: creature.name, status: "ready" as const,
    // Nome em inglês das criaturas do livro: impede que a versão importada ("Giant Vulture") repita o "Abutre gigante".
    ...(CREATURE_IMAGE_MANIFEST[String(creature.id)]?.apiName ? { aliases: [CREATURE_IMAGE_MANIFEST[String(creature.id)]!.apiName] } : {}), creatureType: creature.creatureType, size: creature.size,
    ...(creature.isSwarm ? { isSwarm: true } : {}), challengeRating: creature.challengeRating, hitPoints: creature.hitPoints.average,
    armorClass: creature.armorClass, ...(creature.tags ? { tags: creature.tags } : {}),
    abilityScores: creature.abilityScores, speeds: { walkCm: creature.speeds.walkCm, climbCm: creature.speeds.climbCm, swimCm: creature.speeds.swimCm, flyCm: creature.speeds.flyCm, burrowCm: creature.speeds.burrowCm, ...(typeof creature.speeds.hover === "boolean" ? { hover: creature.speeds.hover } : {}) },
    ...(creature.image ? { image: creature.image } : {}),
    sourceId: String(creature.sourceRefs[0]?.sourceId ?? "existing"), source: "existing" as const,
  }));
}

type CreatureCatalogFailure = { readonly ok: false; readonly error: CreatureCatalogError };

function makeError(code: CreatureCatalogErrorCode, message: string, url?: string): CreatureCatalogFailure {
  return { ok: false, error: { code, message, ...(url ? { url } : {}) } };
}

class UnsupportedCreatureCompressionError extends Error {
  constructor() {
    super("A fonte de criaturas usa gzip, mas DecompressionStream não está disponível neste dispositivo.");
    this.name = "UnsupportedCreatureCompressionError";
  }
}

async function parseJsonResponse(response: Response): Promise<unknown> {
  const bytes = new Uint8Array(await response.arrayBuffer());
  const isGzip = bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
  if (!isGzip) {
    const text = new TextDecoder().decode(bytes).replace(/^\uFEFF/, "");
    return JSON.parse(text);
  }
  const Decompression = globalThis.DecompressionStream;
  if (typeof Decompression !== "function") throw new UnsupportedCreatureCompressionError();
  const body = new Response(bytes).body;
  if (!body) throw new Error("Não foi possível abrir o fluxo gzip da fonte de criaturas.");
  const decompressed = body.pipeThrough(new Decompression("gzip"));
  const text = (await new Response(decompressed).text()).replace(/^\uFEFF/, "");
  return JSON.parse(text);
}

type ResponseHashCheck = "match" | "mismatch" | "missing" | "unsupported";

async function verifyResponseHashes(response: Response, options: JsonReadOptions): Promise<ResponseHashCheck> {
  try {
    const bytes = new Uint8Array(await response.arrayBuffer());
    const isGzip = bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
    const expected = isGzip ? options.sha256 : options.contentSha256;
    if (!expected) return "missing";
    if (!globalThis.crypto?.subtle) return "unsupported";
    const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
    const actual = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    return actual === expected.toLowerCase() ? "match" : "mismatch";
  } catch {
    return "mismatch";
  }
}

/**
 * O que identifica a versão do índice. Com hash por chunk, os descritores bastam: mudar um chunk muda a versão,
 * sem serializar o documento inteiro (~23 MB) só para isso. Sem hash, cai no documento inteiro.
 */
function versionSource(raw: unknown): unknown {
  if (!isRecord(raw)) return raw;
  const described = (value: unknown) => Array.isArray(value) && value.every((item) => isRecord(item) && typeof (item.sha256 ?? item.gzipSha256 ?? item.contentSha256) === "string");
  if (!described(raw.chunks) || (raw.referenceChunks !== undefined && !described(raw.referenceChunks))) return raw;
  return { schemaVersion: raw.schemaVersion, generatedFrom: raw.generatedFrom, recordCount: raw.recordCount, referenceCount: raw.referenceCount, chunks: raw.chunks, referenceChunks: raw.referenceChunks };
}

async function documentVersion(value: unknown): Promise<string> {
  const text = JSON.stringify(value);
  try {
    if (globalThis.crypto?.subtle && typeof TextEncoder === "function") {
      const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
      return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    }
  } catch {
    /* Fall back to a deterministic local fingerprint when Web Crypto is unavailable. */
  }
  let first = 2166136261, second = 2654435761;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    first = Math.imul(first ^ code, 16777619);
    second = Math.imul(second ^ code, 2246822519);
  }
  return `${(first >>> 0).toString(16)}-${(second >>> 0).toString(16)}`;
}

function compatibleJsonUrls(url: string): readonly string[] {
  return url.endsWith(".json.gz") ? [url, url.slice(0, -3)] : [url];
}

function chunkPathFrom(entry: CreatureIndexEntry, chunks: readonly CreatureChunkDescriptor[], indexUrl: string): string | undefined {
  const raw = entry.chunk ?? (chunks.length === 1 ? chunks[0]?.path : undefined);
  if (!raw) return undefined;
  try {
    const base = new URL(indexUrl, globalThis.location?.href ?? "http://localhost/");
    const resolved = new URL(raw, base);
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") return undefined;
    // HTTPS CDNs are valid corpus locations; cross-origin HTTP and executable/data
    // schemes are not valid detail sources for the browser client.
    if (resolved.origin !== base.origin && resolved.protocol !== "https:") return undefined;
    return resolved.href;
  }
  catch { return undefined; }
}

function chunkDescriptorFor(entry: CreatureIndexEntry, chunks: readonly CreatureChunkDescriptor[], indexUrl: string): CreatureChunkDescriptor | undefined {
  const raw = entry.chunk ?? (chunks.length === 1 ? chunks[0]?.path : undefined);
  if (!raw) return undefined;
  const target = chunkPathFrom({ ...entry, chunk: raw }, [], indexUrl);
  if (!target) return undefined;
  return chunks.find((descriptor) => chunkPathFrom({ ...entry, chunk: descriptor.path }, [], indexUrl) === target);
}

function imageFromRecord(statBlock: CreatureStatBlock, record: RawRecord): CreatureStatBlock {
  const image = record.image;
  if (!isRecord(image) || statBlock.image) return statBlock;
  const sourceId = asText(image.sourceId) ?? asText(record.sourceId);
  const reference = imageReference(image, sourceId);
  if (!reference) return statBlock;
  return {
    ...statBlock,
    image: reference,
  };
}

function statBlockFromRecord(value: unknown): CreatureStatBlock | undefined {
  if (!isRecord(value)) return undefined;
  const raw = value as RawRecord;
  const candidate = raw.statBlock && isRecord(raw.statBlock) ? raw.statBlock : value;
  if (!isCreatureStatBlock(candidate)) return undefined;
  return imageFromRecord(candidate, raw);
}

function referenceFromRecord(value: unknown, entry: CreatureIndexEntry): CreatureReferenceSummary | undefined {
  if (!isRecord(value)) return undefined;
  const status = entryStatus(entry);
  if (status === "ready") return undefined;
  return referenceSummary(value.reference, status, entry.sourceId, entry.sourceEntryId)
    ?? referenceSummary(value, status, entry.sourceId, entry.sourceEntryId);
}

function parseChunkDescriptors(value: unknown): readonly CreatureChunkDescriptor[] | undefined {
  if (!Array.isArray(value)) return [];
  const descriptors = value.map((item): CreatureChunkDescriptor | undefined => {
    if (typeof item === "string" && item.trim()) return { path: item.trim() };
    if (!isRecord(item)) return undefined;
    const path = asText(item.path) ?? asText(item.url) ?? asText(item.file);
    const sha256 = asSha256(item.sha256 ?? item.gzipSha256);
    const contentSha256 = asSha256(item.contentSha256);
    return path ? { path, ...(asText(item.id) ? { id: asText(item.id) } : {}), ...(typeof item.count === "number" && Number.isFinite(item.count) ? { count: item.count } : {}), ...(sha256 ? { sha256 } : {}), ...(contentSha256 ? { contentSha256 } : {}) } : undefined;
  }).filter((item): item is CreatureChunkDescriptor => Boolean(item));
  return descriptors.length === value.length ? descriptors : undefined;
}

function parseIndex(raw: unknown, existing: readonly CreatureStatBlock[]): CreatureCatalogResult<CreatureIndexDocument> {
  if (!isRecord(raw) || raw.schemaVersion !== CREATURE_INDEX_SCHEMA_VERSION) return makeError("invalid-index", `Índice de criaturas incompatível: schemaVersion=${String(isRecord(raw) ? raw.schemaVersion : "ausente")}.`);
  const entriesRaw = rawArray(raw.entries ?? raw.records);
  if (!entriesRaw) return makeError("invalid-index", "Índice de criaturas não contém entries/records.");
  const entries = entriesRaw.map((item) => asIndexEntry(item, "expanded")).filter((item): item is CreatureIndexEntry => Boolean(item));
  if (entries.length !== entriesRaw.length) return makeError("invalid-index", "Índice de criaturas contém entradas incompletas.");
  const chunks = parseChunkDescriptors(raw.chunks);
  const referenceChunks = parseChunkDescriptors(raw.referenceChunks);
  if (!chunks || !referenceChunks) return makeError("invalid-index", "Índice de criaturas contém um chunk sem caminho.");
  const current = existingIndex(existing);
  const currentIds = new Set(current.map((item) => item.id));
  const currentNames = new Set(current.flatMap((item) => [item.name, ...(item.aliases ?? [])]).map(duplicateKey));
  const merged = [...current, ...entries.filter((item) => !currentIds.has(item.id) && (!item.existingId || !currentIds.has(item.existingId)) && !currentNames.has(duplicateKey(item.name)) && !(item.aliases ?? []).some((alias) => currentNames.has(duplicateKey(alias))))];
  return { ok: true, value: { schemaVersion: CREATURE_INDEX_SCHEMA_VERSION, entries: merged, chunks, ...(Array.isArray(raw.referenceChunks) ? { referenceChunks } : {}) } };
}

async function defaultCache(): Promise<CreatureCatalogCache | undefined> {
  if (typeof globalThis.caches === "undefined") return undefined;
  const cache = await globalThis.caches.open(CREATURE_CATALOG_CACHE_NAME);
  return {
    match: async (url) => cache.match(url, { ignoreVary: true }),
    put: async (url, response) => { await cache.put(url, response); },
  };
}

export function createExpandedCreatureCatalog(options: ExpandedCreatureCatalogOptions = {}): ExpandedCreatureCatalog {
  const indexUrl = options.indexUrl ?? DEFAULT_CREATURE_INDEX_URL;
  const request = options.fetch ?? globalThis.fetch;
  const existing = options.existing ?? [];
  const resultLimit = Math.max(1, Math.min(200, Math.trunc(options.resultLimit ?? DEFAULT_CREATURE_RESULT_LIMIT)));
  let indexPromise: Promise<CreatureCatalogResult<CreatureIndexDocument>> | undefined;
  let document: CreatureIndexDocument | undefined;
  let indexVersion: string | undefined;
  let currentStatus: { source: "idle" | "network" | "cache" | "fallback"; warning?: string } = { source: "idle" };

  const readJson = async (url: string, invalidCode: "invalid-index" | "invalid-chunk", readOptions: JsonReadOptions = {}): Promise<JsonReadResult> => {
    let cache: CreatureCatalogCache | undefined;
    try { cache = options.cache ?? await defaultCache(); } catch { cache = options.cache; }
    let cachedCompressionError = false;
    let unsupportedHash = false;
    let invalidCachedDocument = false;
    const candidates = compatibleJsonUrls(url);
    const readCached = async (): Promise<JsonReadResult | undefined> => {
      for (const candidate of candidates) {
        const cacheCandidate = readOptions.cacheKey?.(candidate) ?? candidate;
        let cached: Response | undefined;
        try { cached = await cache?.match(cacheCandidate); } catch { cached = undefined; }
        if (!cached) continue;
        try {
          if (readOptions.sha256 || readOptions.contentSha256) {
            const hashCheck = await verifyResponseHashes(cached.clone(), readOptions);
            if (hashCheck === "unsupported") { unsupportedHash = true; continue; }
            if (hashCheck !== "match") { invalidCachedDocument = true; continue; }
          }
          const value = await parseJsonResponse(cached.clone());
          if (readOptions.validate && !readOptions.validate(value)) {
            invalidCachedDocument = true;
            continue;
          }
          return { ok: true, value, source: "cache" };
        }
        catch (cause) {
          if (cause instanceof UnsupportedCreatureCompressionError) cachedCompressionError = true;
          /* Corrupt cache is ignored; a newer network response gets a chance. */
        }
      }
      return undefined;
    };

    let lastNetworkError: unknown;
    let networkError: CreatureCatalogError | undefined;
    for (const [index, candidate] of candidates.entries()) {
      try {
        const response = await request(candidate);
        if (response.status === 404 && index < candidates.length - 1) continue;
        if (!response.ok) {
          networkError ??= { code: "http", message: `Fonte de criaturas respondeu HTTP ${response.status}.`, url: candidate };
          break;
        }
        const clone = response.clone();
        if (readOptions.sha256 || readOptions.contentSha256) {
          const hashCheck = await verifyResponseHashes(clone.clone(), readOptions);
          if (hashCheck === "unsupported") { unsupportedHash = true; continue; }
          if (hashCheck !== "match") {
            networkError = { code: invalidCode, message: "Os bytes do chunk não correspondem ao SHA-256 publicado no índice (gzip usa sha256; JSON plano usa contentSha256).", url: candidate };
            continue;
          }
        }
        let value: unknown;
        try { value = await parseJsonResponse(response); }
        catch (cause) {
          if (cause instanceof UnsupportedCreatureCompressionError) {
            cachedCompressionError = true;
            lastNetworkError = cause;
            continue;
          }
          networkError = { code: invalidCode, message: `Resposta JSON inválida da fonte de criaturas: ${cause instanceof Error ? cause.message : "formato desconhecido"}.`, url: candidate };
          continue;
        }
        if (readOptions.validate && !readOptions.validate(value)) {
          networkError = { code: invalidCode, message: `Resposta da fonte de criaturas não contém um documento válido.`, url: candidate };
          continue;
        }
        // Only validated bytes enter the cache. Keep the original gzip bytes,
        // rather than the decoded JSON, for compressed corpus URLs.
        const cacheCandidate = readOptions.cacheKey?.(candidate) ?? candidate;
        try { await cache?.put(cacheCandidate, clone); } catch { /* Quota/private mode must not break online reads. */ }
        return { ok: true, value, source: "network" };
      } catch (cause) {
        lastNetworkError = cause;
      }
    }
    // Network-first keeps an updated corpus authoritative while retaining an
    // offline path when the network is unavailable or returned invalid data.
    const cached = await readCached();
    if (cached) return cached;
    if (unsupportedHash) return makeError("unsupported-hash", "Este dispositivo não consegue verificar o SHA-256 publicado do chunk de criaturas.", url);
    if (networkError) return { ok: false, error: networkError };
    if (cachedCompressionError) return makeError("unsupported-compression", "DecompressionStream não está disponível para descomprimir a fonte de criaturas em gzip neste dispositivo.", url);
    if (invalidCachedDocument) return makeError(invalidCode, "O cache da fonte de criaturas contém um documento inválido.", url);
    return makeError("network", `Não foi possível carregar ${url}: ${lastNetworkError instanceof Error ? lastNetworkError.message : "falha de rede"}.`, url);
  };

  const loadIndex = async (): Promise<CreatureCatalogResult<CreatureIndexDocument>> => {
    if (document) return { ok: true, value: document };
    // A validação já monta o índice (41 mil entradas): guardado para não repetir o trabalho logo em seguida.
    let validated: { readonly raw: unknown; readonly result: CreatureCatalogResult<CreatureIndexDocument> } | undefined;
    const fetched = await readJson(indexUrl, "invalid-index", { validate: (value) => { validated = { raw: value, result: parseIndex(value, existing) }; return validated.result.ok; } });
    if (fetched.ok) {
      const parsed = validated && validated.raw === fetched.value ? validated.result : parseIndex(fetched.value, existing);
      if (parsed.ok) {
        indexVersion = await documentVersion(versionSource(fetched.value));
        document = parsed.value;
        currentStatus = { source: fetched.source };
        return parsed;
      }
      if (existing.length === 0) return parsed;
    }
    if (existing.length > 0) {
      document = { schemaVersion: CREATURE_INDEX_SCHEMA_VERSION, entries: existingIndex(existing), chunks: [] };
      currentStatus = { source: "fallback", warning: fetched.ok ? "Índice inválido; exibindo o catálogo existente." : fetched.error.message };
      return { ok: true, value: document };
    }
    return fetched.ok ? makeError("invalid-index", "Índice de criaturas inválido.", indexUrl) : fetched;
  };

  let lastRanking: { readonly document: CreatureIndexDocument; readonly key: string; readonly ranked: readonly CreatureIndexEntry[] } | undefined;

  const loadIndexOnce = () => {
    if (!indexPromise) {
      indexPromise = loadIndex().then((result) => {
        if (!result.ok) indexPromise = undefined;
        return result;
      }).catch((cause: unknown) => {
        indexPromise = undefined;
        return makeError("invalid-index", cause instanceof Error ? cause.message : "Falha ao carregar índice.", indexUrl);
      });
    }
    return indexPromise;
  };

  const retryOnOnline = () => {
    // A fallback/failed first attempt must not pin the catalogue to stale state
    // after connectivity returns. In-flight requests are left alone.
    if (currentStatus.source === "fallback" || (!document && !indexPromise)) {
      indexPromise = undefined;
      document = undefined;
      indexVersion = undefined;
      currentStatus = { source: "idle" };
    }
  };
  globalThis.addEventListener?.("online", retryOnOnline);

  const getById = async (id: string): Promise<CreatureCatalogResult<CreatureStatBlock>> => {
    const loaded = await loadIndexOnce();
    if (!loaded.ok) return loaded;
    const entry = loaded.value.entries.find((item) => item.id === id);
    if (!entry) return makeError("not-found", `Criatura "${id}" não encontrada no catálogo.`, indexUrl);
    if (entryStatus(entry) !== "ready") return makeError("not-combat-ready", `"${entry.name}" é uma referência ${entryStatus(entry) === "dynamic" ? "dinâmica" : "sem ficha completa"}; não há bloco de combate validado.`, indexUrl);
    const existingCreature = existing.find((item) => String(item.id) === (entry.existingId ?? entry.id));
    if (existingCreature) return { ok: true, value: existingCreature };
    const path = chunkPathFrom(entry, loaded.value.chunks, indexUrl);
    if (!path) return makeError("invalid-chunk", `A criatura "${entry.name}" não informa seu chunk de detalhes.`, indexUrl);
    const chunkDescriptor = chunkDescriptorFor(entry, loaded.value.chunks, indexUrl);
    const chunkSha256 = entry.chunkSha256 ?? chunkDescriptor?.sha256;
    const chunkContentSha256 = entry.chunkContentSha256 ?? chunkDescriptor?.contentSha256;
    const raw = await readJson(path, "invalid-chunk", { cacheKey: indexVersion ? (candidate) => `${candidate}?catalog=${indexVersion}` : undefined, ...(chunkSha256 ? { sha256: chunkSha256 } : {}), ...(chunkContentSha256 ? { contentSha256: chunkContentSha256 } : {}), validate: (value) => {
      const records = rawArray(value);
      return Boolean(records && records.every((item) => Boolean(statBlockFromRecord(item))));
    } });
    if (!raw.ok) return raw;
    const records = rawArray(raw.value);
    if (!records) return makeError("invalid-chunk", `Chunk de criaturas inválido para "${entry.name}".`, path);
    const found = records.find((item) => isRecord(item) && (item.id === id || (isRecord(item.statBlock) && item.statBlock.id === id)));
    const statBlock = statBlockFromRecord(found);
    return statBlock ? { ok: true, value: statBlock } : makeError("invalid-chunk", `Chunk não contém um bloco válido para "${entry.name}".`, path);
  };

  const getReferenceById = async (id: string): Promise<CreatureCatalogResult<CreatureReferenceDetail>> => {
    const loaded = await loadIndexOnce();
    if (!loaded.ok) return loaded;
    const entry = loaded.value.entries.find((item) => item.id === id);
    if (!entry) return makeError("not-found", `Criatura "${id}" não encontrada no catálogo.`, indexUrl);
    const status = entryStatus(entry);
    if (status === "ready") return makeError("not-combat-ready", `"${entry.name}" já possui uma ficha de combate validada.`, indexUrl);
    let reference = entry.reference;
    if (!reference && entry.referenceChunk) {
      const referenceChunks = [...loaded.value.chunks, ...(loaded.value.referenceChunks ?? [])];
      const referenceEntry = { ...entry, chunk: entry.referenceChunk };
      const path = chunkPathFrom(referenceEntry, referenceChunks, indexUrl);
      if (!path) return makeError("invalid-chunk", `A referência "${entry.name}" não informa seu chunk.`, indexUrl);
      const referenceDescriptor = chunkDescriptorFor(referenceEntry, referenceChunks, indexUrl);
      const referenceSha256 = entry.referenceChunkSha256 ?? referenceDescriptor?.sha256;
      const referenceContentSha256 = entry.referenceChunkContentSha256 ?? referenceDescriptor?.contentSha256;
      const raw = await readJson(path, "invalid-chunk", { cacheKey: indexVersion ? (candidate) => `${candidate}?catalog=${indexVersion}` : undefined, ...(referenceSha256 ? { sha256: referenceSha256 } : {}), ...(referenceContentSha256 ? { contentSha256: referenceContentSha256 } : {}), validate: (value) => {
        const records = rawArray(value);
        return Boolean(records && records.every((item) => Boolean(referenceFromRecord(item, entry))));
      } });
      if (!raw.ok) return raw;
      const records = rawArray(raw.value);
      if (!records) return makeError("invalid-chunk", `Chunk de referências inválido para "${entry.name}".`, path);
      const found = records.find((item) => isRecord(item) && item.id === id);
      reference = referenceFromRecord(found, entry);
      if (!reference) return makeError("invalid-chunk", `Chunk não contém a referência válida para "${entry.name}".`, path);
    }
    if (!reference) return makeError("invalid-chunk", `A referência "${entry.name}" não possui resumo disponível.`, indexUrl);
    return { ok: true, value: { id: entry.id, name: entry.name, sourceId: entry.sourceId, ...(entry.sourceEntryId ? { sourceEntryId: entry.sourceEntryId } : {}), status, reference } };
  };

  return {
    loadIndex: loadIndexOnce,
    async search(filters = {}) {
      const loaded = await loadIndexOnce();
      if (!loaded.ok) return loaded;
      const query = normalizeCreatureSearchText(filters.query ?? "");
      const terms = query.split(" ").filter(Boolean);
      const minChallenge = filters.minChallenge, maxChallenge = filters.maxChallenge;
      const abilityRanges: Readonly<Record<Ability, { readonly min: number | undefined; readonly max: number | undefined }>> = {
        str: { min: filters.minStrength, max: filters.maxStrength },
        dex: { min: filters.minDexterity, max: filters.maxDexterity },
        con: { min: filters.minConstitution, max: filters.maxConstitution },
        int: { min: filters.minIntelligence, max: filters.maxIntelligence },
        wis: { min: filters.minWisdom, max: filters.maxWisdom },
        cha: { min: filters.minCharisma, max: filters.maxCharisma },
      };
      const speedRanges = {
        walkCm: { min: filters.minWalkSpeed, max: filters.maxWalkSpeed },
        flyCm: { min: filters.minFlySpeed, max: filters.maxFlySpeed },
        swimCm: { min: filters.minSwimSpeed, max: filters.maxSwimSpeed },
        climbCm: { min: filters.minClimbSpeed, max: filters.maxClimbSpeed },
        burrowCm: { min: filters.minBurrowSpeed, max: filters.maxBurrowSpeed },
      } as const;
      const actionQuery = normalizeCreatureSearchText(filters.actionQuery ?? "");
      const actionTerms = actionQuery.split(" ").filter(Boolean);
      const index = loaded.value;
      const keys = searchKeysFor(index);
      // "Carregar mais" repete a mesma busca com outro offset: a lista já filtrada e ordenada é reaproveitada.
      const { offset: _offset, limit: _limit, ...criteria } = filters;
      const cacheKey = JSON.stringify(criteria);
      const cached = lastRanking?.document === index && lastRanking.key === cacheKey ? lastRanking.ranked : undefined;
      const ranked = cached ?? rank();
      if (!cached) lastRanking = { document: index, key: cacheKey, ranked };
      const limit = Math.max(1, Math.min(200, Math.trunc(filters.limit ?? resultLimit)));
      const offset = Math.max(0, Math.min(ranked.length, Math.trunc(filters.offset ?? 0)));
      const entries = ranked.slice(offset, offset + limit);
      return { ok: true, value: { entries, total: ranked.length, offset, limit, hasMore: offset + entries.length < ranked.length, source: currentStatus.source === "idle" ? "network" : currentStatus.source, ...(currentStatus.warning ? { warning: currentStatus.warning } : {}) } };

      function rank(): readonly CreatureIndexEntry[] {
      const filtered = index.entries.filter((entry) => {
        if (filters.includeReferences === false && entryStatus(entry) !== "ready") return false;
        if (filters.source && entry.source !== filters.source) return false;
        const searchable = keys.get(entry)!.text;
        const challenge = challengeNumber(entry.challengeRating);
        const challengeFilterMatches = (minChallenge === undefined && maxChallenge === undefined) || (challenge !== undefined && (minChallenge === undefined || challenge >= minChallenge) && (maxChallenge === undefined || challenge <= maxChallenge));
        const hitPointFilterMatches = (filters.minHitPoints === undefined && filters.maxHitPoints === undefined) || (entry.hitPoints !== undefined && (filters.minHitPoints === undefined || entry.hitPoints >= filters.minHitPoints) && (filters.maxHitPoints === undefined || entry.hitPoints <= filters.maxHitPoints));
        const abilityFilterMatches = ABILITY_KEYS.every((ability) => rangeMatches(entry.abilityScores?.[ability], abilityRanges[ability].min, abilityRanges[ability].max));
        const speedFilterMatches = SPEED_KEYS.every((speed) => rangeMatches(entry.speeds?.[speed], speedRanges[speed].min, speedRanges[speed].max));
        const hoverFilterMatches = filters.hover === undefined || entry.speeds?.hover === filters.hover;
        const actionFilterMatches = !actionTerms.length && !filters.actionKind || Boolean(entry.actionSearch?.some((action) => (!filters.actionKind || action.kind === filters.actionKind) && actionTerms.every((term) => action.searchText.includes(term))));
        return (!terms.length || terms.every((term) => searchable.includes(term))) &&
          (!filters.creatureType || entry.creatureType === filters.creatureType) &&
          (!filters.creatureTypes?.length || (entry.creatureType !== undefined && filters.creatureTypes.includes(entry.creatureType))) &&
          (!filters.challenges?.length || (challenge !== undefined && filters.challenges.includes(challenge))) &&
          (!filters.size || entry.size === filters.size) &&
          (filters.includeSwarms !== false || entry.isSwarm !== true) &&
          challengeFilterMatches && hitPointFilterMatches &&
          rangeMatches(entry.armorClass, filters.minArmorClass, filters.maxArmorClass) && abilityFilterMatches && speedFilterMatches && hoverFilterMatches && actionFilterMatches;
      });
      // Fichas prontas sempre antes das referências (que só aparecem no fim da lista).
      // "relevance": dentro de cada bloco, nomes que batem com a busca primeiro; "name": só ordem alfabética.
      const statusRank: Record<CreatureCatalogEntryStatus, number> = { ready: 0, dynamic: 1, metadata: 2 };
      const sortBy = filters.sortBy;
      if (sortBy) {
        const value = (entry: CreatureIndexEntry): number | undefined => {
          if (sortBy === "challengeRating") return challengeNumber(entry.challengeRating);
          if (sortBy === "hitPoints" || sortBy === "armorClass") return entry[sortBy];
          if (sortBy === "walkSpeed") return entry.speeds?.walkCm;
          if (sortBy === "flySpeed") return entry.speeds?.flyCm;
          if (sortBy === "swimSpeed") return entry.speeds?.swimCm;
          if (sortBy === "climbSpeed") return entry.speeds?.climbCm;
          if (sortBy === "burrowSpeed") return entry.speeds?.burrowCm;
          return entry.abilityScores?.[sortBy];
        };
        const direction = filters.descending ? -1 : 1;
        const sorted = filtered.filter((entry) => value(entry) !== undefined)
          .sort((left, right) => (value(left)! - value(right)!) * direction || keys.get(left)!.name.localeCompare(keys.get(right)!.name));
        if (!filters.perChallenge) return sorted;
        const taken = new Map<number | undefined, number>();
        return sorted.filter((entry) => {
          const challenge = challengeNumber(entry.challengeRating), count = taken.get(challenge) ?? 0;
          taken.set(challenge, count + 1);
          return count < filters.perChallenge!;
        });
      }
      return filtered.map((entry) => {
        const name = keys.get(entry)!.name;
        const nameRank = filters.order === "name" || !query ? 0 : name === query ? 0 : name.startsWith(query) ? 1 : name.includes(query) ? 2 : 3;
        return { entry, name, rank: statusRank[entryStatus(entry)] * 4 + nameRank };
      }).sort((left, right) => left.rank - right.rank || (left.name < right.name ? -1 : left.name > right.name ? 1 : 0)).map(({ entry }) => entry);
      }
    },
    getById,
    getReferenceById,
    clear() { indexPromise = undefined; document = undefined; indexVersion = undefined; lastRanking = undefined; currentStatus = { source: "idle" }; },
    status: () => currentStatus,
  };
}
