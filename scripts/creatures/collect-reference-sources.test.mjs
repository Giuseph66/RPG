import assert from "node:assert/strict";
import test from "node:test";

import { parseBfrdApiPage, parseBfrdCategory, parseBfrdSitemap, parseKoboldTable } from "./collect-reference-sources.mjs";

test("extrai apenas links e resumo curto da categoria BFRD", () => {
  const records = parseBfrdCategory('<table><tr><td><a href="https://bfrd.net/monsters/aboleth">Aboleth</a></td><td>CR 10 Large Aberration &hellip;</td></tr></table>', "https://bfrd.net/rules/monsters/aberrations");
  assert.equal(records.length, 1);
  assert.deepEqual(records[0], {
    id: "aboleth",
    name: "Aboleth",
    url: "https://bfrd.net/monsters/aboleth",
    description: "CR 10 Large Aberration …",
    source: "Black Flag Reference Document",
    publisher: "Kobold Press",
    book: "Black Flag Reference Document",
    categoryUrl: "https://bfrd.net/rules/monsters/aberrations",
  });
});

test("usa WordPress somente para completar títulos/links BFRD", () => {
  const records = parseBfrdApiPage(JSON.stringify([{ slug: "chuul", link: "https://bfrd.net/monsters/chuul", title: { rendered: "Chuul" } }, { slug: "news", link: "https://bfrd.net/news/news", title: { rendered: "News" } }]));
  assert.equal(records.length, 1);
  assert.equal(records[0].name, "Chuul");
  assert.equal(records[0].url, "https://bfrd.net/monsters/chuul");
});

test("enumera apenas categorias de monstros no sitemap BFRD", () => {
  assert.deepEqual(parseBfrdSitemap('<urlset><url><loc>https://bfrd.net/rules/monsters/aberrations</loc></url><url><loc>https://bfrd.net/rules/items</loc></url></urlset>'), ["https://bfrd.net/rules/monsters/aberrations"]);
});

test("conserva os metadados da tabela Kobold sem inventar bloco", () => {
  const records = parseKoboldTable('<tr id="table_8_row_7"><td>Aaxte</td><td>5.0</td><td>Large</td><td>Celestial</td><td>Farmland, Urban</td><td>Creature Codex</td></tr>');
  assert.deepEqual(records, [{ id: "row-7", name: "Aaxte", challenge_rating: "5.0", size: "Large", type: "Celestial", terrain: "Farmland, Urban", book: "Creature Codex", url: "https://koboldpress.com/tools/kobold-press-monsters/", source: "5E Kobold Press Monsters", publisher: "Kobold Press" }]);
});
