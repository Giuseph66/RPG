import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { gunzipSync } from "node:zlib";
import { describe, expect, test } from "vitest";

import { isCreatureStatBlock } from "@domain/creatures";

const corpusPath = resolve(process.cwd(), "public/corpus/creatures");
const readJson = (path: string): any => JSON.parse(gunzipSync(readFileSync(resolve(corpusPath, path))).toString("utf8"));

describe("catálogo importado", () => {
  const index = readJson("index.json.gz") as { chunks?: Array<{ path: string }>; recordCount?: number };
  const records = (index.chunks ?? []).flatMap(({ path }) => {
    const chunk = readJson(path) as { records?: unknown[] };
    return chunk.records ?? [];
  });

  test("contém apenas blocos aceitos pelo domínio", () => {
    const invalid = records.filter((record) => {
      if (!record || typeof record !== "object" || !("statBlock" in record)) return true;
      return !isCreatureStatBlock((record as { statBlock?: unknown }).statBlock);
    });
    expect(records.length).toBe(index.recordCount);
    expect(records.length).toBeGreaterThan(0);
    expect(invalid).toEqual([]);
  });

  test("mantém imagens somente como referências HTTPS remotas", () => {
    const withImages = records.filter((record): record is { image: { origin: string; url?: string } } => {
      if (!record || typeof record !== "object" || !("image" in record)) return false;
      const image = (record as { image?: unknown }).image;
      return Boolean(image && typeof image === "object");
    });
    expect(withImages.every(({ image }) => image.origin === "remote" && typeof image.url === "string" && image.url.startsWith("https://"))).toBe(true);
  });

  test("mantém apenas artefatos gzip do corpus", () => {
    expect(readdirSync(corpusPath).filter((file) => file.endsWith(".json"))).toEqual([]);
    expect(readdirSync(corpusPath).filter((file) => file.endsWith(".json.gz")).length).toBe((index.chunks?.length ?? 0) + 1);
  });

  test("une fichas idênticas entre edições e mantém variantes divergentes", () => {
    const sourceRecords = records.filter((record): record is { id: string; name: string; sourceId: string; statBlock: { sourceRefs?: Array<{ sourceId?: string }>; actions?: unknown[] } } => {
      if (!record || typeof record !== "object") return false;
      const value = record as { id?: unknown; name?: unknown; sourceId?: unknown; statBlock?: unknown };
      return typeof value.id === "string" && typeof value.name === "string" && typeof value.sourceId === "string" &&
        Boolean(value.statBlock && typeof value.statBlock === "object") &&
        (value.sourceId.startsWith("5etools-current-") || value.sourceId.startsWith("5etools-2014-"));
    });
    const normalize = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("en-US").replace(/[^a-z0-9]+/g, " ").trim();
    const byName = new Map<string, typeof sourceRecords>();
    for (const record of sourceRecords) byName.set(normalize(record.name), [...(byName.get(normalize(record.name)) ?? []), record]);
    const overlaps = [...byName.values()].filter((group) => group.some((record) => record.sourceId.startsWith("5etools-current-")) && group.some((record) => record.sourceId.startsWith("5etools-2014-")));
    expect(overlaps.length).toBeGreaterThan(0);
    expect(overlaps.every((group) => new Set(group.map((record) => record.id)).size === group.length)).toBe(true);
    const jim = sourceRecords.filter((record) => normalize(record.name) === "jim darkmagic");
    expect(jim).toHaveLength(1);
    expect(new Set((jim[0].statBlock.sourceRefs ?? []).map((ref) => ref.sourceId)).size).toBe(2);
    const animated = sourceRecords.filter((record) => normalize(record.name) === "animated coffin");
    expect(animated).toHaveLength(1);
    expect(new Set((animated[0].statBlock.sourceRefs ?? []).map((ref) => ref.sourceId))).toEqual(new Set(["5etools-2014-bestiary-aatm", "5etools-current-bestiary-aatm"]));
    const hamsters = sourceRecords.filter((record) => normalize(record.name) === "space hamster");
    expect(hamsters).toHaveLength(2);
    expect(new Set(hamsters.map((record) => JSON.stringify(record.statBlock.actions ?? []))).size).toBe(2);
  });
});
