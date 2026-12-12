import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import table from "./aliases.json" with { type: "json" };

const catalogSource = await readFile(new URL("../../src/data/creatures/catalog.ts", import.meta.url), "utf8");
const bookSource = await readFile(new URL("../../src/data/correto/creatures.ts", import.meta.url), "utf8");

const catalogRecords = [...catalogSource.matchAll(/^    "id": "([^"]+)"[\s\S]*?^    "name": "([^"]+)"/gm)].map(([, id, name]) => ({ id, name }));
const bookNames = [...bookSource.matchAll(/^    "name": "([^"]+)"/gm)].map(([, name]) => name);
const normalize = (value) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
const catalogIds = new Set(catalogRecords.map(({ id }) => id));
const catalogNames = new Map(catalogRecords.map(({ id, name }) => [normalize(name), id]));
const bookId = (name, index) => `book-apendice-d-7-${normalize(name)}-${index}`;

test("tabela cobre 95 registros existentes e seis textuais exclusivos", () => {
  assert.equal(table.schemaVersion, 1);
  assert.equal(catalogRecords.length, 95);
  assert.equal(bookNames.length, 31);
  assert.equal(table.aliases.length, 101);
  assert.equal(table.bookTextCollapsed.length, 25);
  assert.equal(table.aliases.filter((entry) => entry.source === "manual-dos-monstros-apendice-a").length, 95);
  assert.equal(table.aliases.filter((entry) => entry.source === "livro-do-jogador-apendice-d").length, 6);
});

test("preserva IDs e nomes do catálogo atual", () => {
  const current = new Map(table.aliases.filter((entry) => entry.source === "manual-dos-monstros-apendice-a").map((entry) => [entry.stableId, entry]));
  assert.deepEqual([...current.keys()].sort(), [...catalogIds].sort());
  for (const record of catalogRecords) assert.equal(current.get(record.id)?.originalPortuguese, record.name);
});

test("IDs textuais são determinísticos e cobrem exatamente os 31 nomes", () => {
  const collapsed = new Map(table.bookTextCollapsed.map((entry) => [normalize(entry.originalPortuguese), entry]));
  const direct = new Map(table.aliases.filter((entry) => entry.source === "livro-do-jogador-apendice-d").map((entry) => [normalize(entry.originalPortuguese), entry]));
  assert.equal(collapsed.size + direct.size, 31);
  for (const [index, name] of bookNames.entries()) {
    const key = normalize(name);
    const entry = direct.get(key) ?? collapsed.get(key);
    assert.ok(entry, `verbete ausente: ${name}`);
    const expectedId = bookId(name, index);
    assert.equal(direct.get(key)?.stableId ?? collapsed.get(key)?.bookTextId, expectedId);
    if (collapsed.has(key)) assert.equal(collapsed.get(key).reusedStableId, catalogNames.get(key));
  }
  assert.deepEqual([...direct.values()].map((entry) => entry.stableId).sort(), [
    "book-apendice-d-7-diabrete-8",
    "book-apendice-d-7-esqueleto-9",
    "book-apendice-d-7-pseudodragao-20",
    "book-apendice-d-7-quasit-21",
    "book-apendice-d-7-sprite-25",
    "book-apendice-d-7-zumbi-30",
  ].sort());
});

test("não cria IDs, nomes ou aliases ingleses duplicados", () => {
  const ids = table.aliases.map((entry) => entry.stableId);
  const english = table.aliases.map((entry) => entry.aliasEnglish.toLocaleLowerCase("en-US"));
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(english).size, english.length);
  assert.ok(table.aliases.every((entry) => entry.stableId && entry.originalPortuguese && entry.aliasEnglish && entry.source));
  assert.ok(table.aliases.every((entry) => entry.englishSourceId || entry.verification === "not-in-dnd5eapi-2014"));
});

test("colisões textuais colapsadas apontam para o registro corrente", () => {
  const resolved = new Map(table.aliases.map((entry) => [entry.aliasEnglish.toLocaleLowerCase("en-US"), entry.stableId]));
  for (const entry of table.bookTextCollapsed) {
    assert.ok(catalogIds.has(entry.reusedStableId));
    const prior = resolved.get(entry.aliasEnglish.toLocaleLowerCase("en-US"));
    assert.equal(prior, entry.reusedStableId);
  }
});
