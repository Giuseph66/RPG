import { describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { CreatureStatBlock } from "@domain/creatures";
import { asCentimeters } from "@domain/contracts/primitives";
import { createExpandedCreatureCatalog, type CreatureCatalogCache } from "./expanded-catalog";

const wolf: CreatureStatBlock = {
  id: "wolf" as CreatureStatBlock["id"], name: "LOBO", creatureType: "beast", size: "medium", armorClass: 13,
  hitPoints: { average: 11, hitDice: "2d8 + 2" }, speeds: { walkCm: asCentimeters(1200) },
  abilityScores: { str: 12, dex: 15, con: 12, int: 3, wis: 12, cha: 6 }, challengeRating: { numerator: 1, denominator: 4 },
  sourceRefs: [{ sourceId: "phb" as never, chapter: "Apêndice A" }],
};

const goblin: CreatureStatBlock = {
  ...wolf, id: "goblin" as CreatureStatBlock["id"], name: "Goblin", creatureType: "humanoid", size: "small", armorClass: 15,
  hitPoints: { average: 7 }, challengeRating: { numerator: 1, denominator: 4 },
  sourceRefs: [{ sourceId: "expanded" as never, chapter: "Bestiário" }],
  image: { src: "https://images.example/goblin.webp", origin: "remote", attribution: "Fonte de teste" },
};

const entry = (block: CreatureStatBlock, chunk = "chunks/a.json") => ({
  id: String(block.id), name: block.name, status: "ready" as const, aliases: [block.name.toLocaleUpperCase("pt-BR")], creatureType: block.creatureType, size: block.size,
  challengeRating: block.challengeRating, hitPoints: block.hitPoints.average, armorClass: block.armorClass, sourceId: "test", chunk,
  ...(block.image ? { image: { url: block.image.src, alt: block.image.alt } } : {}),
});
const metadataEntry = {
  id: "dm-a-mi-kuk", name: "A-mi-kuk", status: "metadata" as const, sourceId: "dm-toolkit-legacy-details-a-mi-kuk", sourceEntryId: "a-mi-kuk",
  reference: { status: "metadata" as const, description: "Uma criatura descrita pela fonte.", publisher: "Kobold Press", book: "Tome of Beasts 2", knownProperties: { Size: "Huge", Type: "aberration" } },
};
const dynamicEntry = {
  id: "dynamic-companion", name: "Companion escalável", status: "dynamic" as const, sourceId: "homebrew-creature-test", referenceChunk: "chunks/references.json",
};
function source(records: readonly unknown[], entries: readonly unknown[] = records.map((item) => entry((item as { statBlock: CreatureStatBlock }).statBlock))) {
  const index = { schemaVersion: 1, entries, chunks: [{ path: "chunks/a.json" }] };
  const chunk = { schemaVersion: 1, records };
  return {
    "/corpus/creatures/index.json": index,
    // O servidor pode descomprimir um .json.gz antes de entregar a resposta.
    "/corpus/creatures/index.json.gz": index,
    "/corpus/creatures/chunks/a.json": chunk,
  };
}

function cache(): CreatureCatalogCache {
  const values = new Map<string, Response>();
  return {
    match: async (url) => values.get(url)?.clone(),
    put: async (url, response) => { values.set(url, response.clone()); },
  };
}

function mapCache(initial: Record<string, unknown> = {}): { cache: CreatureCatalogCache; values: Map<string, Response> } {
  const values = new Map<string, Response>(Object.entries(initial).map(([url, value]) => [url, new Response(JSON.stringify(value))]));
  return {
    values,
    cache: {
      match: async (url) => values.get(url)?.clone(),
      put: async (url, response) => { values.set(url, response.clone()); },
    },
  };
}

function testFetcher(responses: Record<string, unknown>) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const path = new URL(url, "http://localhost/").pathname;
    const body = responses[url] ?? responses[path];
    return new Response(body ? JSON.stringify(body) : "missing", { status: body ? 200 : 404 });
  });
}

async function gzipJson(value: unknown): Promise<Response> {
  const body = new Response(JSON.stringify(value)).body;
  if (!body) throw new Error("stream de teste indisponível");
  const compressed = body.pipeThrough(new CompressionStream("gzip"));
  return new Response(await new Response(compressed).arrayBuffer(), { headers: { "Content-Type": "application/gzip" } });
}

async function sha256(response: Response): Promise<string> {
  return createHash("sha256").update(Buffer.from(await response.arrayBuffer())).digest("hex");
}

describe("expanded creature catalog provider", () => {
  it("loads only the index during search and fetches the detail chunk on demand", async () => {
    const responses = source([{ id: "goblin", statBlock: goblin, image: goblin.image }]);
    const fetcher = testFetcher(responses);
    const catalog = createExpandedCreatureCatalog({ fetch: fetcher, cache: cache() });

    const search = await catalog.search({ query: "goblin" });
    expect(search.ok).toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(search.ok && search.value.entries[0]?.name).toBe("Goblin");

    const detail = await catalog.getById("goblin");
    expect(detail.ok).toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(detail.ok && detail.value.image?.src).toBe(goblin.image?.src);
    expect(search.ok && search.value.entries[0]?.image?.src).toBe(goblin.image?.src);
  });

  it("lê índice e chunk gzip, preservando os bytes comprimidos no cache", async () => {
    const documents = source([{ id: "goblin", statBlock: goblin, image: goblin.image }]);
    const indexUrl = "/corpus/creatures/index.json.gz";
    const chunkUrl = "/corpus/creatures/chunks/a.json.gz";
    const baseIndex = documents["/corpus/creatures/index.json"] as { entries: readonly Record<string, unknown>[] };
    const index = { ...baseIndex, entries: baseIndex.entries.map((item) => ({ ...item, chunk: chunkUrl })), chunks: [{ path: chunkUrl }] };
    const compressedIndex = await gzipJson(index);
    const compressedChunk = await gzipJson(documents["/corpus/creatures/chunks/a.json"]);
    const cachedBytes = new Map<string, Uint8Array>();
    const store: CreatureCatalogCache = {
      match: async () => undefined,
      put: async (url, response) => { cachedBytes.set(url, new Uint8Array(await response.arrayBuffer())); },
    };
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.endsWith("index.json.gz")) return compressedIndex.clone();
      if (url.endsWith("a.json.gz")) return compressedChunk.clone();
      return new Response("missing", { status: 404 });
    });
    const catalog = createExpandedCreatureCatalog({ indexUrl, fetch: fetcher, cache: store });
    expect((await catalog.search({ query: "goblin" })).ok).toBe(true);
    expect((await catalog.getById("goblin")).ok).toBe(true);
    expect([...cachedBytes.get(indexUrl)!].slice(0, 2)).toEqual([0x1f, 0x8b]);
    const cachedChunk = [...cachedBytes.entries()].find(([url]) => url.includes("a.json.gz"))?.[1];
    expect(cachedChunk).toBeDefined();
    expect([...cachedChunk!].slice(0, 2)).toEqual([0x1f, 0x8b]);
  });

  it("expõe fallback explícito quando gzip não pode ser descomprimido", async () => {
    const documents = source([{ id: "goblin", statBlock: goblin }]);
    const compressedIndex = await gzipJson(documents["/corpus/creatures/index.json"]);
    const original = globalThis.DecompressionStream;
    vi.stubGlobal("DecompressionStream", undefined);
    try {
      const catalog = createExpandedCreatureCatalog({
        indexUrl: "/corpus/creatures/index.json.gz",
        existing: [wolf],
        fetch: vi.fn(async () => compressedIndex.clone()),
      });
      const result = await catalog.search();
      expect(result).toMatchObject({ ok: true, value: { source: "fallback", entries: [{ id: "wolf" }] } });
      expect(catalog.status().warning).toContain("DecompressionStream");
    } finally {
      vi.stubGlobal("DecompressionStream", original);
    }
  });

  it("classifica gzip corrompido como índice inválido", async () => {
    const corrupted = new Uint8Array([0x1f, 0x8b, 0x00, 0x00, 0x00]);
    const catalog = createExpandedCreatureCatalog({
      indexUrl: "/corpus/creatures/index.json.gz",
      fetch: vi.fn(async () => new Response(corrupted)),
    });
    const result = await catalog.search();
    expect(result).toMatchObject({ ok: false, error: { code: "invalid-index" } });
    expect(result.ok ? "" : result.error.message).toContain("Resposta JSON inválida");
  });

  it("continua online quando a gravação do JSON comprimido falha por quota", async () => {
    const documents = source([{ id: "goblin", statBlock: goblin }]);
    const catalog = createExpandedCreatureCatalog({
      indexUrl: "/corpus/creatures/index.json.gz",
      fetch: testFetcher(documents),
      cache: { match: async () => undefined, put: async () => { throw new Error("quota"); } },
    });
    const result = await catalog.search({ query: "goblin" });
    expect(result).toMatchObject({ ok: true, value: { entries: [{ id: "goblin" }], source: "network" } });
  });

  it("prioritizes an existing creature and removes imported duplicates by name or alias", async () => {
    const duplicate = { ...goblin, id: "wolf-imported" as CreatureStatBlock["id"], name: "Wolf" };
    const responses = source([{ id: "wolf-imported", statBlock: duplicate }], [{ ...entry(duplicate), aliases: ["LOBO", "Wolf"] }]);
    const fetcher = testFetcher(responses);
    const catalog = createExpandedCreatureCatalog({ fetch: fetcher, existing: [wolf] });
    const result = await catalog.search({ query: "lobo" });
    expect(result.ok).toBe(true);
    expect(result.ok && result.value.entries).toHaveLength(1);
    expect(result.ok && result.value.entries[0]?.id).toBe("wolf");
    expect(result.ok && result.value.entries[0]?.source).toBe("existing");
  });

  it("falls back to the existing catalog when the index is unavailable", async () => {
    const catalog = createExpandedCreatureCatalog({ existing: [wolf], fetch: vi.fn(async () => { throw new Error("offline"); }) });
    const result = await catalog.search({ creatureType: "beast" });
    expect(result).toMatchObject({ ok: true, value: { source: "fallback", entries: [{ id: "wolf" }] } });
    expect(catalog.status().source).toBe("fallback");
  });

  it("reuses cached index and detail while offline", async () => {
    const responses = source([{ id: "goblin", statBlock: goblin }]);
    const store = cache();
    const online = createExpandedCreatureCatalog({ cache: store, fetch: testFetcher(responses) });
    expect((await online.getById("goblin")).ok).toBe(true);

    const offline = createExpandedCreatureCatalog({ cache: store, fetch: vi.fn(async () => { throw new Error("offline"); }) });
    const result = await offline.getById("goblin");
    expect(result.ok).toBe(true);
    expect(offline.status().source).toBe("cache");
  });

  it("rejects malformed chunks instead of inventing a stat block", async () => {
    const responses = source([{ id: "goblin", statBlock: goblin }]);
    responses["/corpus/creatures/chunks/a.json"] = { schemaVersion: 1, records: [{ id: "goblin", statBlock: { id: "goblin", name: "Goblin" } }] };
    const catalog = createExpandedCreatureCatalog({ fetch: testFetcher(responses) });
    const result = await catalog.getById("goblin");
    expect(result).toMatchObject({ ok: false, error: { code: "invalid-chunk" } });
  });

  it("limits large index results without loading detail records", async () => {
    const records = Array.from({ length: 1200 }, (_, index) => ({ id: `creature-${String(index).padStart(4, "0")}`, statBlock: { ...goblin, id: `creature-${String(index).padStart(4, "0")}` as CreatureStatBlock["id"], name: `Criatura ${String(index).padStart(4, "0")}` } }));
    const responses = source(records);
    const fetcher = testFetcher(responses);
    const catalog = createExpandedCreatureCatalog({ fetch: fetcher, resultLimit: 30 });
    const result = await catalog.search();
    expect(result.ok && result.value.entries).toHaveLength(30);
    expect(result.ok && result.value.total).toBe(1200);
    expect(result.ok && result.value.offset).toBe(0);
    expect(result.ok && result.value.hasMore).toBe(true);
    const nextPage = await catalog.search({ offset: 30, limit: 30 });
    expect(nextPage.ok && nextPage.value.entries[0]?.id).toBe("creature-0030");
    expect(nextPage.ok && nextPage.value.offset).toBe(30);
    expect(nextPage.ok && nextPage.value.hasMore).toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("searches metadata references without treating them as combat-ready", async () => {
    const responses = source([], [metadataEntry]);
    const catalog = createExpandedCreatureCatalog({ fetch: testFetcher(responses) });
    const search = await catalog.search({ query: "a-mi-kuk" });
    expect(search).toMatchObject({ ok: true, value: { entries: [{ id: "dm-a-mi-kuk", status: "metadata" }] } });
    expect(await catalog.search({ query: "a-mi-kuk", includeReferences: false })).toMatchObject({ ok: true, value: { entries: [] } });
    expect(await catalog.search({ query: "a-mi-kuk", creatureType: "beast" })).toMatchObject({ ok: true, value: { entries: [] } });
    expect(await catalog.search({ query: "a-mi-kuk", maxChallenge: 10, maxHitPoints: 100 })).toMatchObject({ ok: true, value: { entries: [] } });
    expect(await catalog.getReferenceById("dm-a-mi-kuk")).toMatchObject({ ok: true, value: { status: "metadata", reference: { publisher: "Kobold Press" } } });
    expect(await catalog.getById("dm-a-mi-kuk")).toMatchObject({ ok: false, error: { code: "not-combat-ready" } });
  });

  it("loads dynamic reference details lazily and keeps search usable when that chunk fails", async () => {
    const index = { schemaVersion: 1, entries: [dynamicEntry], chunks: [{ path: "chunks/references.json" }] };
    const fetcher = testFetcher({ "/corpus/creatures/index.json.gz": index });
    const catalog = createExpandedCreatureCatalog({ fetch: fetcher });
    expect(await catalog.search({ query: "escalável" })).toMatchObject({ ok: true, value: { entries: [{ status: "dynamic" }] } });
    expect(await catalog.getReferenceById("dynamic-companion")).toMatchObject({ ok: false, error: { code: "http" } });
  });

  it("serves an inline reference from cache while offline", async () => {
    const store = cache();
    const online = createExpandedCreatureCatalog({ cache: store, fetch: testFetcher(source([], [metadataEntry])) });
    expect((await online.search({ query: "a-mi-kuk" })).ok).toBe(true);
    const offline = createExpandedCreatureCatalog({ cache: store, fetch: vi.fn(async () => { throw new Error("offline"); }) });
    expect(await offline.getReferenceById("dm-a-mi-kuk")).toMatchObject({ ok: true, value: { reference: { sourceUrl: "https://apisearch.thedmstoolkit.com/api/legacy/monsters/a-mi-kuk" } } });
  });

  it("permite nova tentativa depois de uma primeira busca offline", async () => {
    const documents = source([{ id: "goblin", statBlock: goblin }]);
    const documentsByUrl = documents as Record<string, unknown>;
    let attempts = 0;
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      attempts += 1;
      if (attempts <= 2) throw new Error("offline");
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const body = documentsByUrl[url] ?? documentsByUrl[new URL(url, "http://localhost/").pathname];
      return new Response(body ? JSON.stringify(body) : "missing", { status: body ? 200 : 404 });
    });
    const catalog = createExpandedCreatureCatalog({ fetch: fetcher, cache: cache() });
    expect(await catalog.search()).toMatchObject({ ok: false, error: { code: "network" } });
    globalThis.dispatchEvent?.(new Event("online"));
    expect(await catalog.search({ query: "goblin" })).toMatchObject({ ok: true, value: { entries: [{ id: "goblin" }] } });
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it("prioriza um índice de rede atualizado sobre o cache antigo", async () => {
    const oldDocuments = source([{ id: "goblin", statBlock: goblin }]);
    const freshGoblin = { ...goblin, id: "goblin-fresh" as CreatureStatBlock["id"], name: "Goblin atualizado" };
    const freshDocuments = source([{ id: "goblin-fresh", statBlock: freshGoblin }]);
    const store = mapCache();
    const first = createExpandedCreatureCatalog({ fetch: testFetcher(oldDocuments), cache: store.cache });
    expect(await first.search()).toMatchObject({ ok: true, value: { entries: [{ id: "goblin" }] } });
    const second = createExpandedCreatureCatalog({ fetch: testFetcher(freshDocuments), cache: store.cache });
    expect(await second.search()).toMatchObject({ ok: true, value: { entries: [{ id: "goblin-fresh" }] } });
    const cachedIndex = JSON.parse(await (await store.cache.match("/corpus/creatures/index.json.gz"))!.text()) as { entries: readonly { id: string }[] };
    expect(cachedIndex.entries[0]?.id).toBe("goblin-fresh");
  });

  it("não deixa índice inválido da rede envenenar o cache válido", async () => {
    const validDocuments = source([{ id: "goblin", statBlock: goblin }]);
    const store = mapCache({ "/corpus/creatures/index.json.gz": validDocuments["/corpus/creatures/index.json.gz"] });
    const invalid = { schemaVersion: 1, entries: [{ id: "incompleto", name: "Sem fonte" }], chunks: [] };
    const catalog = createExpandedCreatureCatalog({ fetch: testFetcher({ "/corpus/creatures/index.json.gz": invalid, "/corpus/creatures/index.json": invalid }), cache: store.cache });
    expect(await catalog.search()).toMatchObject({ ok: true, value: { entries: [{ id: "goblin" }], source: "cache" } });
    const cachedIndex = JSON.parse(await (await store.cache.match("/corpus/creatures/index.json.gz"))!.text()) as { entries: readonly { id: string }[] };
    expect(cachedIndex.entries[0]?.id).toBe("goblin");
  });

  it("não armazena resposta parseável mas estruturalmente inválida", async () => {
    const invalid = { schemaVersion: 1, entries: [{ id: "incompleto", name: "Sem fonte" }], chunks: [] };
    const store = mapCache();
    const catalog = createExpandedCreatureCatalog({ fetch: testFetcher({ "/corpus/creatures/index.json.gz": invalid, "/corpus/creatures/index.json": invalid }), cache: store.cache });
    expect(await catalog.search()).toMatchObject({ ok: false, error: { code: "invalid-index" } });
    expect(store.values.has("/corpus/creatures/index.json.gz")).toBe(false);
    expect(store.values.has("/corpus/creatures/index.json")).toBe(false);
  });

  it("não serve chunk antigo quando só o índice novo foi cacheado antes de ficar offline", async () => {
    const oldDocuments = source([{ id: "goblin", statBlock: goblin }]);
    const oldIndex = oldDocuments["/corpus/creatures/index.json"] as { entries: readonly Record<string, unknown>[]; chunks: readonly unknown[] };
    const newIndex = { ...oldIndex, entries: [{ ...oldIndex.entries[0], name: "Goblin atualizado" }] };
    const store = cache();
    const first = createExpandedCreatureCatalog({ cache: store, fetch: testFetcher(oldDocuments) });
    expect(await first.getById("goblin")).toMatchObject({ ok: true, value: { name: "Goblin" } });

    let online = true;
    const refreshedFetcher = vi.fn(async () => {
      if (!online) throw new Error("offline após atualização parcial");
      return new Response(JSON.stringify(newIndex));
    });
    const refreshed = createExpandedCreatureCatalog({ cache: store, fetch: refreshedFetcher });
    expect(await refreshed.search()).toMatchObject({ ok: true, value: { entries: [{ name: "Goblin atualizado" }] } });
    online = false;
    const detail = await refreshed.getById("goblin");
    expect(detail).toMatchObject({ ok: false, error: { code: "network" } });
    expect(detail.ok ? detail.value.name : "").not.toBe("Goblin");
  });

  it("aceita chunk HTTPS cross-origin e bloqueia esquemas não HTTP", async () => {
    const documents = source([{ id: "goblin", statBlock: goblin }]);
    const baseIndex = documents["/corpus/creatures/index.json"] as { entries: readonly Record<string, unknown>[]; chunks: readonly unknown[] };
    const crossOriginIndex = { ...baseIndex, entries: [{ ...baseIndex.entries[0], chunk: "https://cdn.example/chunks/a.json" }] };
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.endsWith("index.json.gz") || url.endsWith("index.json")) return new Response(JSON.stringify(crossOriginIndex));
      if (url === "https://cdn.example/chunks/a.json") return new Response(JSON.stringify(documents["/corpus/creatures/chunks/a.json"]));
      return new Response("missing", { status: 404 });
    });
    const catalog = createExpandedCreatureCatalog({ fetch: fetcher });
    expect(await catalog.getById("goblin")).toMatchObject({ ok: true, value: { id: "goblin" } });

    const unsafeIndex = { ...crossOriginIndex, entries: [{ ...crossOriginIndex.entries[0], chunk: "javascript:alert(1)" }] };
    const unsafeCatalog = createExpandedCreatureCatalog({ fetch: testFetcher({ "/corpus/creatures/index.json.gz": unsafeIndex }) });
    expect(await unsafeCatalog.getById("goblin")).toMatchObject({ ok: false, error: { code: "invalid-chunk" } });
  });

  it("verifica SHA-256 dos bytes gzip do chunk antes de aceitar ou cachear", async () => {
    const documents = source([{ id: "goblin", statBlock: goblin }]);
    const chunkUrl = "/corpus/creatures/chunks/a.json.gz";
    const chunkResponse = await gzipJson(documents["/corpus/creatures/chunks/a.json"]);
    const chunkHash = await sha256(chunkResponse.clone());
    const baseIndex = documents["/corpus/creatures/index.json"] as { entries: readonly Record<string, unknown>[]; chunks: readonly unknown[] };
    const index = { ...baseIndex, entries: [{ ...baseIndex.entries[0], chunk: chunkUrl }], chunks: [{ path: chunkUrl, sha256: chunkHash }] };
    const indexResponse = await gzipJson(index);
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.endsWith("index.json.gz")) return indexResponse.clone();
      if (url.endsWith("a.json.gz")) return chunkResponse.clone();
      return new Response("missing", { status: 404 });
    });
    const store = mapCache();
    const catalog = createExpandedCreatureCatalog({ indexUrl: "/corpus/creatures/index.json.gz", fetch: fetcher, cache: store.cache });
    expect(await catalog.getById("goblin")).toMatchObject({ ok: true, value: { id: "goblin" } });
    expect([...store.values.keys()].some((url) => url.includes("a.json.gz?catalog="))).toBe(true);

    const wrongIndex = { ...index, chunks: [{ path: chunkUrl, sha256: "0".repeat(64) }] };
    const wrongCatalog = createExpandedCreatureCatalog({ indexUrl: "/corpus/creatures/index.json.gz", fetch: vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.endsWith("index.json.gz")) return (await gzipJson(wrongIndex)).clone();
      if (url.endsWith("a.json.gz")) return chunkResponse.clone();
      return new Response("missing", { status: 404 });
    }), cache: mapCache().cache });
    expect(await wrongCatalog.getById("goblin")).toMatchObject({ ok: false, error: { code: "invalid-chunk" } });
  });

  it("verifica e cacheia referência gzip usando referenceChunks do índice", async () => {
    const referencePath = "references/test-001.json.gz";
    const referenceDocument = { schemaVersion: 1, records: [{ id: "dynamic-companion", reference: { status: "dynamic", description: "Escala por nível." } }] };
    const referenceResponse = await gzipJson(referenceDocument);
    const referenceHash = await sha256(referenceResponse.clone());
    const index = { schemaVersion: 1, entries: [{ ...dynamicEntry, referenceChunk: referencePath }], chunks: [], referenceChunks: [{ path: referencePath, sha256: referenceHash }] };
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.endsWith("index.json.gz")) return new Response(JSON.stringify(index));
      if (url.endsWith(referencePath)) return referenceResponse.clone();
      return new Response("missing", { status: 404 });
    });
    const store = mapCache();
    const catalog = createExpandedCreatureCatalog({ fetch: fetcher, cache: store.cache });
    expect(await catalog.getReferenceById("dynamic-companion")).toMatchObject({ ok: true, value: { reference: { description: "Escala por nível." } } });
    expect([...store.values.keys()].some((url) => url.includes("test-001.json.gz?catalog="))).toBe(true);
  });

  it("rejeita resposta JSON descomprimida quando o índice publica hash dos bytes gzip", async () => {
    const documents = source([{ id: "goblin", statBlock: goblin }]);
    const compressedChunk = await gzipJson(documents["/corpus/creatures/chunks/a.json"]);
    const hash = await sha256(compressedChunk.clone());
    const baseIndex = documents["/corpus/creatures/index.json"] as { entries: readonly Record<string, unknown>[]; chunks: readonly unknown[] };
    const index = { ...baseIndex, entries: [{ ...baseIndex.entries[0], chunk: "/corpus/creatures/chunks/a.json.gz" }], chunks: [{ path: "/corpus/creatures/chunks/a.json.gz", sha256: hash }] };
    const store = mapCache();
    const catalog = createExpandedCreatureCatalog({
      indexUrl: "/corpus/creatures/index.json.gz",
      fetch: vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        if (url.endsWith("index.json.gz")) return new Response(JSON.stringify(index));
        if (url.endsWith("a.json.gz") || url.endsWith("a.json")) return new Response(JSON.stringify(documents["/corpus/creatures/chunks/a.json"]));
        return new Response("missing", { status: 404 });
      }),
      cache: store.cache,
    });
    expect(await catalog.getById("goblin")).toMatchObject({ ok: false, error: { code: "invalid-chunk" } });
    expect([...store.values.keys()].some((url) => url.includes("a.json.gz?catalog="))).toBe(false);
  });

  it("aceita CDN que entrega JSON plano usando contentSha256", async () => {
    const documents = source([{ id: "goblin", statBlock: goblin }]);
    const chunk = documents["/corpus/creatures/chunks/a.json"];
    const content = JSON.stringify(chunk);
    const contentHash = createHash("sha256").update(Buffer.from(content)).digest("hex");
    const compressed = await gzipJson(chunk);
    const gzipHash = await sha256(compressed.clone());
    const baseIndex = documents["/corpus/creatures/index.json"] as { entries: readonly Record<string, unknown>[]; chunks: readonly unknown[] };
    const chunkPath = "/corpus/creatures/chunks/a.json.gz";
    const index = { ...baseIndex, entries: [{ ...baseIndex.entries[0], chunk: chunkPath }], chunks: [{ path: chunkPath, sha256: gzipHash, contentSha256: contentHash }] };
    const catalog = createExpandedCreatureCatalog({
      indexUrl: "/corpus/creatures/index.json.gz",
      fetch: vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        if (url.endsWith("index.json.gz")) return new Response(JSON.stringify(index));
        if (url.endsWith("a.json.gz")) return new Response(content, { headers: { "Content-Encoding": "gzip" } });
        return new Response("missing", { status: 404 });
      }),
      cache: mapCache().cache,
    });
    expect(await catalog.getById("goblin")).toMatchObject({ ok: true, value: { id: "goblin" } });
  });

  it("lê o snapshot real gzip, valida hash do chunk e carrega referência real", async () => {
    const values = new Map<string, Response>();
    const cacheStore: CreatureCatalogCache = {
      match: async (url) => values.get(url)?.clone(),
      put: async (url, response) => { values.set(url, response.clone()); },
    };
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const pathname = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url, "http://localhost/").pathname;
      try { return new Response(readFileSync(join(process.cwd(), "public", pathname)), { status: 200 }); }
      catch { return new Response("missing", { status: 404 }); }
    });
    const catalog = createExpandedCreatureCatalog({ fetch: fetcher, cache: cacheStore });
    const readySearch = await catalog.search({ query: "aboleth", limit: 1 });
    expect(readySearch).toMatchObject({ ok: true, value: { entries: [{ status: "ready" }] } });
    if (!readySearch.ok) return;
    expect(await catalog.getById(readySearch.value.entries[0]!.id)).toMatchObject({ ok: true, value: { name: "Aboleth" } });
    const referenceSearch = await catalog.search({ query: "deck defender", limit: 10 });
    expect(referenceSearch.ok).toBe(true);
    if (!referenceSearch.ok) return;
    const referenceEntry = referenceSearch.value.entries.find((entry) => entry.status === "dynamic" || entry.status === "metadata");
    expect(referenceEntry).toBeDefined();
    expect(await catalog.getReferenceById(referenceEntry!.id)).toMatchObject({ ok: true, value: { status: referenceEntry!.status } });
    expect([...values.keys()].some((url) => url.includes("?catalog="))).toBe(true);
  }, 60_000);

  it("separa as importadas das do livro, acha por tipo em português e descarta a grafia invertida do livro", async () => {
    const vulture = { ...wolf, id: "appendix-a-abutre-gigante" as CreatureStatBlock["id"], name: "ABUTRE GIGANTE", size: "large" as const };
    const invertedDuplicate = { ...goblin, id: "vulture-giant-5etools" as CreatureStatBlock["id"], name: "Vulture, Giant", creatureType: "beast" as const };
    const responses = source([{ id: "goblin", statBlock: goblin }, { id: "vulture-giant-5etools", statBlock: invertedDuplicate }]);
    const catalog = createExpandedCreatureCatalog({ fetch: testFetcher(responses), cache: cache(), existing: [wolf, vulture] });
    // O manifesto de imagens dá o nome inglês do livro ("Giant Vulture"); "Vulture, Giant" é a mesma criatura.
    const all = await catalog.search({});
    expect(all.ok && all.value.entries.map((item) => item.id)).not.toContain("vulture-giant-5etools");
    const expanded = await catalog.search({ source: "expanded" });
    expect(expanded).toMatchObject({ ok: true, value: { total: 1, entries: [{ id: "goblin", source: "expanded" }] } });
    const byPortugueseType = await catalog.search({ query: "humanoide", source: "expanded" });
    expect(byPortugueseType).toMatchObject({ ok: true, value: { entries: [{ id: "goblin" }] } });
  });

  it("põe as referências no fim, em ordem alfabética ou por relevância, e reaproveita a ordenação ao paginar", async () => {
    const zebra = { ...goblin, id: "zebra" as CreatureStatBlock["id"], name: "Zebra" };
    const responses = source([{ id: "goblin", statBlock: goblin }, { id: "zebra", statBlock: zebra }], [entry(goblin), entry(zebra), metadataEntry]);
    const fetcher = testFetcher(responses);
    const catalog = createExpandedCreatureCatalog({ fetch: fetcher, cache: cache() });
    // "A-mi-kuk" vem antes no alfabeto, mas é só referência: fica depois das fichas prontas.
    const byName = await catalog.search({ order: "name" });
    expect(byName.ok && byName.value.entries.map((item) => item.name)).toEqual(["Goblin", "Zebra", "A-mi-kuk"]);
    const byRelevance = await catalog.search({ query: "a" });
    expect(byRelevance.ok && byRelevance.value.entries.at(-1)?.name).toBe("A-mi-kuk");
    const firstPage = await catalog.search({ order: "name", offset: 0, limit: 2 });
    const secondPage = await catalog.search({ order: "name", offset: 2, limit: 2 });
    expect(firstPage.ok && firstPage.value.entries.map((item) => item.name)).toEqual(["Goblin", "Zebra"]);
    expect(secondPage).toMatchObject({ ok: true, value: { total: 3, hasMore: false, entries: [{ name: "A-mi-kuk" }] } });
  });
});

