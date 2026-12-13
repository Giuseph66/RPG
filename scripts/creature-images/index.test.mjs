import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { buildImageIndex, encodePathSegments, imageReference, safeExternalUrl } from "./index.mjs";

const fixture = async (name) => JSON.parse(await readFile(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));

test("codifica caminho 5etools com Unicode, espaço e apóstrofo sem perder separadores", () => {
  assert.equal(encodePathSegments("bestiary/MM/Will-o'-Wisp.webp"), "bestiary/MM/Will-o%27-Wisp.webp");
  assert.equal(encodePathSegments("bestiary/MM/Âncora%20Azul.webp"), "bestiary/MM/%C3%82ncora%20Azul.webp");
  for (const malformed of ["../Wolf.webp", "/Wolf.webp", "bestiary\\MM\\Wolf.webp", "https://evil.test/a.webp", "bestiary/MM/%E0%A4%A.webp"]) {
    assert.equal(encodePathSegments(malformed), undefined, malformed);
  }
});

test("aceita apenas referências remotas HTTPS seguras", () => {
  assert.equal(safeExternalUrl("https://cdn.example.test/art/Wolf.webp?rev=1"), "https://cdn.example.test/art/Wolf.webp?rev=1");
  for (const invalid of ["http://cdn.example.test/Wolf.webp", "//cdn.example.test/Wolf.webp", "data:image/png;base64,abc", "https://user:pass@cdn.example.test/Wolf.webp"]) {
    assert.equal(safeExternalUrl(invalid), undefined, invalid);
  }
  assert.equal(imageReference({ type: "image", href: { type: "internal", path: "bestiary/MM/Wolf.webp" }, width: 10 }, {}).url, "https://raw.githubusercontent.com/5etools-mirror-3/5etools-img/main/bestiary/MM/Wolf.webp");
});

test("índice casa por nome+fonte, preserva duas fontes iguais e deduplica entradas", async () => {
  const [fluff, second] = await Promise.all([fixture("fluff-bestiary-test.json"), fixture("fluff-bestiary-second.json")]);
  const result = buildImageIndex({
    imageBaseUrl: "https://img.example.test/",
    files: [
      { sourceHint: "MM", sourceRef: "fixture/mm.json", data: fluff },
      { sourceHint: "XGE", sourceRef: "fixture/xge.json", data: second },
    ],
  });
  const wolfMm = result.records.find((record) => record.key === "Wolf|MM");
  const wolfXge = result.records.find((record) => record.key === "Wolf|XGE");
  assert.equal(result.records.length, 4);
  assert.equal(wolfMm.images[0].url, "https://img.example.test/bestiary/MM/Wolf.webp");
  assert.equal(wolfMm.images[0].width, 798);
  assert.deepEqual(wolfMm.sourceRefs, ["fixture/mm.json", "fixture/xge.json"]);
  assert.equal(wolfXge.images[0].hrefType, "external");
  assert.equal(wolfXge.images[0].url, "https://cdn.example.test/Wolf.webp");
  assert.equal(result.audit.duplicateRecords, 2);
  assert.equal(result.audit.duplicateImages, 2);
  assert.equal(result.audit.recordsMissingImages, 1);
  assert.equal(result.audit.imagesRejected, 2);
});

test("não inventa URL para ausência ou href interno malformado", () => {
  const result = buildImageIndex({
    files: [{ sourceHint: "MM", sourceRef: "fixture/mm.json", data: [{ name: "No Image", source: "MM" }, { name: "Broken", source: "MM", images: [{ type: "image", href: { type: "internal", path: "../broken.webp" } }] }] }],
  });
  assert.deepEqual(result.records, []);
  assert.equal(result.audit.recordsMissingImages, 1);
  assert.equal(result.audit.imagesRejected, 1);
});

test("lê o envelope monsterFluff usado pelos JSONs reais do 5etools", () => {
  const result = buildImageIndex({
    files: [{ sourceHint: "MM", sourceRef: "fixture/mm.json", data: { monsterFluff: [{ name: "Wolf", source: "MM", images: [{ type: "image", href: { type: "internal", path: "bestiary/MM/Wolf.webp" } }] }] } }],
  });
  assert.equal(result.audit.recordsScanned, 1);
  assert.equal(result.records[0].key, "Wolf|MM");
});
