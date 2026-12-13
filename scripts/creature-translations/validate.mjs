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
const FEET_SRC = /(\d+(?:\/\d+)*)\s*(?:-\s*)?(?:ft\b\.?|feet\b|foot)/gi;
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

const fmt = (value) => String(Math.round(value * 100) / 100).replace(".", ",");
const bag = (list) => list.reduce((map, item) => map.set(item, (map.get(item) ?? 0) + 1), new Map());

/** Todos os números do texto, menos os que viram outra unidade na tradução (pés, milhas, libras). */
function numbers(text, side) {
  let rest = side === "src" ? text.replace(ORDINAL_EN, " ") : text.replace(ORDINAL_PT, "$1");
  const dice = [...rest.matchAll(DICE)].map((match) => match[0].toLowerCase());
  rest = rest.replace(DICE, " ");
  // "1+" (pelo menos um) vira palavra; polegadas viram centímetros (1 polegada = 2,5 cm).
  if (side === "src") rest = rest.replace(/\b\d+\+/g, " ");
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

  const sourceNumbers = numbers(source.text, "src"), targetNumbers = numbers(text, "dst");
  const missing = diff(sourceNumbers, targetNumbers);
  // "2nd level" → "2º nível": o número do ordinal português pode aparecer sem ter vindo de um número solto.
  const ordinals = [...text.matchAll(ORDINAL_PT)].map((match) => match[1]);
  const extra = diff(targetNumbers, sourceNumbers).filter((value) => !ordinals.includes(value));
  if (missing.length) issues.push(`número-faltando:${missing.join(",")}`);
  if (extra.length) issues.push(`número-sobrando:${extra.join(",")}`);

  const want = expectedMeasures(source.text);
  const found = (pattern) => [...text.matchAll(pattern)].flatMap((match) => match[1].split("/"));
  const got = { meters: found(METERS_DST), km: found(KM_DST), kg: found(KG_DST) };
  for (const kind of ["meters", "km", "kg"]) {
    const lost = diff(want[kind], got[kind]);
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
