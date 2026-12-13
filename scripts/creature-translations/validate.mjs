#!/usr/bin/env node
/**
 * Conferência determinística de traduções de criaturas (inglês → português).
 * Não julga estilo: pega o que o tradutor não pode errar — números, dados, CDs, medidas e frases esquecidas.
 *
 *   node scripts/creature-translations/validate.mjs <entrada.json> <saida.json> [relatorio.json]
 */
import { readFileSync, writeFileSync } from "node:fs";

const DICE = /\b\d+d\d+\b/gi;
// "foot" sem fronteira de palavra: as fontes têm "5-footwide" colado.
const FEET_SRC = /(\d+(?:\.\d+)?(?:\/\d+)*)\s*(?:-\s*)?(?:ft\b\.?|feet\b|foot)/gi;
const MILE_SRC = /(\d+)\s*(?:-\s*)?(?:miles?)\b/gi;
const INCH_SRC = /(\d+(?:\.\d+)?)\s*(?:-\s*)?(?:inch(?:es)?|in\.)(?![\p{L}])/giu;
const CM_DST = /(\d+(?:,\d+)?)\s*(?:-\s*)?(?:cm|cent[ií]metros?)(?![\p{L}])/giu;
const LB_SRC = /(\d+)\s*(?:-\s*)?(?:lbs?\.?|pounds?)\b/gi;
const GROUP = String.raw`(\d+(?:,\d+)?(?:\/\d+(?:,\d+)?)*)`;
const METERS_DST = new RegExp(`${GROUP}\\s*(?:-\\s*)?(?:m|metros?)(?![\\p{L}])`, "giu");
const KM_DST = new RegExp(`${GROUP}\\s*(?:-\\s*)?(?:km|quil[ôo]metros?)(?![\\p{L}])`, "giu");
const KG_DST = new RegExp(`${GROUP}\\s*(?:-\\s*)?(?:kg|quilos?|quilogramas?)(?![\\p{L}])`, "giu");
/** Ordinais em inglês ("1st") podem virar palavra ("primeira"), então não entram na conta. Em português ("2º") o número fica. */
const ORDINAL_EN = /\b\d+(?:st|nd|rd|th)\b/gi;
const ORDINAL_PT = /(\d+)[ºª°]/g;
// Palavras que não existem em português. "a", "as", "do", "no" e "for" ficam de fora porque também são português.
const ENGLISH = /(?<![\p{L}'’-])(?:the|is|are|was|be|been|has|have|had|can|cannot|can't|isn't|doesn't|does|when|whenever|while|if|then|than|it|its|he|his|him|she|her|hers|they|their|them|this|these|those|that|which|with|without|within|until|each|any|must|may|takes|take|taking|makes|gains|becomes|and|or|of|on|to|from|by|at|into|against|other|per|target|creature|damage|attack|attacks|saving|throw|throws|rolls|checks|hit|points|speed|feet|foot|turn|turns|end|start|level|spell|spells|half|less|more|equal|instead|regains|succeed|failure|success)(?![\p{L}'’-])/giu;
/** Nomes próprios e de magias ficam em inglês de propósito ("Globe of Invulnerability"): sequências em Título saem da contagem. */
const TITLE_NAMES = /\b\p{Lu}[\p{L}'’]*(?:\s+(?:of|the|and|from|to|on|de|da|do)?\s*\p{Lu}[\p{L}'’]*)+/gu;
export const englishHits = (text) => text.replace(TITLE_NAMES, " ").match(ENGLISH)?.length ?? 0;

const WRITTEN = [["one|once|a single|an?", "1"], ["two|twice|both", "2"], ["three|thrice", "3"], ["four", "4"], ["five", "5"], ["six", "6"], ["seven", "7"], ["eight", "8"], ["nine", "9"], ["ten", "10"], ["half", "2"]].map(([words, value]) => [new RegExp(`\\b(?:${words})\\b`, "i"), value]);
const fmt = (value) => String(Math.round(value * 100) / 100).replace(".", ",");
const bag = (list) => list.reduce((map, item) => map.set(item, (map.get(item) ?? 0) + 1), new Map());

/** Todos os números do texto, menos os que viram outra unidade na tradução (pés, milhas, libras). */
/** Milhar ("3,000" em inglês, "3.000" em português), pés como apóstrofo (60') e "d12" sem o 1. */
export function normalize(text, side) {
  let result = text.replace(side === "src" ? /(\d),(?=\d{3}(?!\d))/g : /(\d)\.(?=\d{3}(?!\d))/g, "$1").replace(/(?<![\p{L}\d])d(?=\d+\b)/giu, "1d");
  if (side === "src") result = result.replace(/(\d+)\s*[’'](?![\p{L}\d])/gu, "$1 ft")
    // Erros de digitação das fontes: "t0 hit", "5trength".
    .replace(/\bt0\b/g, "to").replace(/\b5(?=[a-z]{4,})/g, "S")
    // "2 1/2-foot" é 2,5 pés.
    .replace(/(\d+) 1\/2(?=[- ]?(?:f|mil))/g, (_match, whole) => `${whole}.5`);
  return result;
}

function numbers(text, side) {
  let rest = side === "src" ? text.replace(ORDINAL_EN, " ") : text.replace(ORDINAL_PT, "$1");
  const dice = [...rest.matchAll(DICE)].map((match) => match[0].toLowerCase());
  rest = rest.replace(DICE, " ");
  // Polegadas viram centímetros (1 polegada = 2,5 cm).
  const convertible = side === "src" ? [FEET_SRC, MILE_SRC, LB_SRC, INCH_SRC] : [METERS_DST, KM_DST, KG_DST, CM_DST];
  for (const pattern of convertible) rest = rest.replace(pattern, " ");
  const plain = [...rest.matchAll(/\d+(?:[.,]\d+)?/g)].map((match) => match[0].replace(",", "."));
  return [...dice, ...plain];
}

/** Medidas esperadas na tradução: cada pé vira 0,3 m, milha 1,5 km, libra 0,5 kg. */
function expectedMeasures(src) {
  const meters = [...src.matchAll(FEET_SRC)].flatMap((match) => match[1].split("/").map((feet) => fmt(Number(feet) * 0.3)));
  const km = [...src.matchAll(MILE_SRC)].map((match) => fmt(Number(match[1]) * 1.5));
  const kg = [...src.matchAll(LB_SRC)].map((match) => fmt(Number(match[1]) / 2));
  return { meters, km, kg };
}

const diff = (expected, actual) => {
  const have = bag(actual), missing = [];
  for (const [item, count] of bag(expected)) if ((have.get(item) ?? 0) < count) missing.push(item);
  return missing;
};

export function validateUnit(source, translated) {
  const issues = [];
  const text = translated?.text ?? "", name = translated?.name ?? "";
  if (!text.trim() || !name.trim()) return { ok: false, issues: ["vazio"] };
  if (text.trim() === source.text.trim()) issues.push("igual-ao-original");

  const original = normalize(source.text, "src"), result = normalize(text, "dst");
  const sourceNumbers = numbers(original, "src"), targetNumbers = numbers(result, "dst");
  // Número repetido no original pode aparecer uma vez só; dados (2d6) continuam contados um a um.
  const present = new Set(targetNumbers);
  // "1+ ally" vira "pelo menos um aliado": o número de um "N+" pode sumir, mas não é sobra quando fica.
  const orMore = [...original.matchAll(/\b(\d+)\+/g)].map((match) => match[1]);
  const missing = diff(sourceNumbers, targetNumbers).filter((value) => value.includes("d") || (!present.has(value) && !orMore.includes(value)));
  // "2nd level" → "2º nível": o número do ordinal português pode aparecer sem ter vindo de um número solto.
  const ordinals = [...result.matchAll(ORDINAL_PT)].map((match) => match[1]);
  // Número por extenso no original ("one minute") pode virar algarismo, e um número do original pode se repetir.
  const known = new Set(sourceNumbers);
  const words = WRITTEN.flatMap(([pattern, value]) => (pattern.test(original) ? [value] : []));
  const extra = diff(targetNumbers, sourceNumbers).filter((value) => !ordinals.includes(value) && !words.includes(value) && (value.includes("d") || !known.has(value)));
  if (missing.length) issues.push(`número-faltando:${missing.join(",")}`);
  if (extra.length) issues.push(`número-sobrando:${extra.join(",")}`);

  const want = expectedMeasures(original);
  const found = (pattern) => [...result.matchAll(pattern)].flatMap((match) => match[1].split("/"));
  const got = { meters: found(METERS_DST), km: found(KM_DST), kg: found(KG_DST) };
  // Libra e milha também valem no fator exato (0,45 kg e 1,6 km), além do fator do livro.
  const near = (kind, value) => got[kind].some((other) => { const a = Number(value.replace(",", ".")), b = Number(other.replace(",", ".")); return a === b || (kind !== "meters" && Math.abs(a - b) <= a * 0.11); });
  for (const kind of ["meters", "km", "kg"]) {
    const lost = diff(want[kind], got[kind]).filter((value) => !near(kind, value));
    if (lost.length) issues.push(`medida-errada(${kind}):esperava ${lost.join(",")}`);
  }

  if (/\{@|\bft\.|\bfeet\b/i.test(text)) issues.push("marcação-ou-unidade-em-inglês");
  const english = englishHits(text);
  if (english >= 2) issues.push(`inglês-sobrando:${english}`);
  // Fragmentos curtos e telegráficos ("m 4, reach 5 ft.") crescem muito ao virar frase completa.
  const ratio = text.length / source.text.length;
  const [low, high] = source.text.length < 80 ? [0.5, 3.5] : [0.6, 1.9];
  if (ratio < low || ratio > high) issues.push(`tamanho:${ratio.toFixed(2)}`);
  if ((source.text.match(/\n/g)?.length ?? 0) !== (text.match(/\n/g)?.length ?? 0)) issues.push("quebras-de-linha");
  if (/[一-鿿Ѐ-ӿ]/.test(text + name)) issues.push("caractere-estranho");
  return { ok: issues.length === 0, issues };
}

export function validateBatch(sources, outputs) {
  const byId = new Map(outputs.map((item) => [item.id, item]));
  const report = sources.map((source) => ({ id: source.id, ...validateUnit(source, byId.get(source.id)) }));
  const unknown = outputs.filter((item) => !sources.some((source) => source.id === item.id)).map((item) => item.id);
  return { total: sources.length, ok: report.filter((item) => item.ok).length, unknown, report };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [, , inputPath, outputPath, reportPath] = process.argv;
  const result = validateBatch(JSON.parse(readFileSync(inputPath, "utf8")), JSON.parse(readFileSync(outputPath, "utf8")));
  if (reportPath) writeFileSync(reportPath, JSON.stringify(result, null, 1));
  const failed = result.report.filter((item) => !item.ok);
  console.log(`${result.ok}/${result.total} ok`);
  for (const item of failed) console.log(`  ${item.id}: ${item.issues.join(" | ")}`);
  process.exitCode = failed.length ? 1 : 0;
}
