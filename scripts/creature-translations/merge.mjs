#!/usr/bin/env node
/**
 * Junta lotes traduzidos num arquivo de traduções (pt-BR). Só entra o que passa na conferência determinística;
 * o resto é listado para refazer. A chave é o hash do nome + texto ORIGINAIS, então a mesma habilidade em
 * várias fichas usa uma tradução só.
 *
 *   node scripts/creature-translations/merge.mjs <destino.json> <entrada1.json> <saida1.json> [<entrada2.json> <saida2.json> ...]
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { translationKey } from "./key.mjs";
import { validateBatch } from "./validate.mjs";

const [, , target, ...pairs] = process.argv;
if (!target || pairs.length < 2 || pairs.length % 2) { console.error("uso: merge.mjs <destino.json> <entrada> <saida> [...]"); process.exit(2); }

const previous = existsSync(target) ? JSON.parse(readFileSync(target, "utf8")) : undefined;
const entries = { ...(previous?.entries ?? {}) };
let accepted = 0, rejected = 0;
for (let index = 0; index < pairs.length; index += 2) {
  const sources = JSON.parse(readFileSync(pairs[index], "utf8"));
  const outputs = JSON.parse(readFileSync(pairs[index + 1], "utf8"));
  const result = validateBatch(sources, outputs);
  const byId = new Map(outputs.map((item) => [item.id, item]));
  for (const row of result.report) {
    const source = sources.find((item) => item.id === row.id);
    if (!row.ok) { rejected += 1; console.error(`recusado ${row.id} (${source.creature} · ${source.name}): ${row.issues.join(" | ")}`); continue; }
    const done = byId.get(row.id);
    entries[translationKey(source.name, source.text)] = { n: done.name.trim(), t: done.text.trim() };
    accepted += 1;
  }
}
const file = { schemaVersion: 1, locale: "pt-BR", translator: "claude-haiku", note: "Tradução automática conferida por regras (números, dados, CDs, medidas). Chave = hash de nome + texto originais.", count: Object.keys(entries).length, entries };
writeFileSync(target, JSON.stringify(file));
console.log(`${accepted} aceitas, ${rejected} recusadas, ${file.count} no arquivo`);
