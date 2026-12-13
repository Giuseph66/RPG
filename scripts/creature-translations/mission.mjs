#!/usr/bin/env node
/**
 * Coordenador do laço de tradução. Cada agente repete: `next` → traduz → `finish`.
 *
 *   node scripts/creature-translations/mission.mjs next            reserva a próxima missão e mostra os caminhos
 *   node scripts/creature-translations/mission.mjs finish <id>     confere, grava nas partes de tradução e reenfileira o que falhou
 *   node scripts/creature-translations/mission.mjs status          andamento
 *   node scripts/creature-translations/mission.mjs seed            importa `seed.json` (traduções já feitas) para as partes
 *
 * A fila vem de `translation-queue.tool.test.ts`. Estado em `.translation-work/` (fora do git); o resultado
 * (as traduções) fica em `public/corpus/creature-translations/<bloco>.pt-BR.json.gz`.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync, appendFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import { validateBatch, validateUnit } from "./validate.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const WORK = process.env.TRANSLATION_WORK ?? join(ROOT, ".translation-work");
const SHARDS = process.env.TRANSLATION_SHARDS ?? join(ROOT, "public", "corpus", "creature-translations");
const CLAIM_TTL_MS = 45 * 60_000, MAX_ATTEMPTS = 3;
/** Abaixo disso a missão inteira é descartada: o que "passou" num lote ruim não é confiável. */
const MIN_ACCEPT_RATIO = 0.5;
const dir = (name) => { const path = join(WORK, name); mkdirSync(path, { recursive: true }); return path; };
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** Trava simples por diretório: vários agentes gravam as mesmas partes. */
function locked(work) {
  const lock = join(WORK, "lock");
  mkdirSync(WORK, { recursive: true });
  for (let tries = 0; ; tries += 1) {
    try { mkdirSync(lock); break; } catch {
      try { if (Date.now() - statSync(lock).mtimeMs > 60_000) rmSync(lock, { recursive: true, force: true }); } catch { /* outro agente liberou */ }
      if (tries > 600) throw new Error("não consegui a trava de gravação");
      sleep(50);
    }
  }
  try { return work(); } finally { rmSync(lock, { recursive: true, force: true }); }
}

function writeShards(updates) {
  mkdirSync(SHARDS, { recursive: true });
  for (const [chunk, entries] of Object.entries(updates)) {
    const path = join(SHARDS, `${chunk}.pt-BR.json.gz`);
    const current = existsSync(path) ? JSON.parse(gunzipSync(readFileSync(path)).toString()) : { schemaVersion: 1, locale: "pt-BR", translator: "claude-haiku", entries: {} };
    Object.assign(current.entries, entries);
    writeFileSync(path, gzipSync(JSON.stringify(current), { level: 9 }));
  }
}

const missionFiles = () => readdirSync(dir("missions")).filter((file) => file.endsWith(".json")).sort();

function next() {
  return locked(() => {
    const done = new Set(readdirSync(dir("done")));
    for (const file of missionFiles()) {
      const id = file.replace(/\.json$/, "");
      if (done.has(id)) continue;
      const claim = join(dir("claims"), id);
      if (existsSync(claim) && Date.now() - statSync(claim).mtimeMs < CLAIM_TTL_MS) continue;
      writeFileSync(claim, String(Date.now()));
      const mission = readJson(join(WORK, "missions", file));
      const input = join(dir("in"), `${id}.json`);
      writeFileSync(input, JSON.stringify(mission.units.map(({ id: unit, creature, type, kind, name, text }) => ({ id: unit, creature, type, kind, name, text })), null, 1));
      console.log(`MISSAO ${id}\nENTRADA ${input}\nSAIDA ${join(dir("out"), `${id}.json`)}\nUNIDADES ${mission.units.length}`);
      return;
    }
    console.log("VAZIO");
  });
}

function parseOutput(path) {
  if (!existsSync(path)) return { error: "arquivo de saída não existe" };
  const raw = readFileSync(path, "utf8").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try { const parsed = JSON.parse(raw); return Array.isArray(parsed) ? { outputs: parsed } : { error: "a saída não é uma lista JSON" }; } catch (cause) { return { error: `JSON inválido: ${cause.message}` }; }
}

function finish(id) {
  if (!id) { console.error("uso: finish <missao>"); process.exit(2); }
  const mission = readJson(join(WORK, "missions", `${id}.json`));
  const parsed = parseOutput(join(dir("out"), `${id}.json`));
  locked(() => {
    const release = () => rmSync(join(dir("claims"), id), { force: true });
    const attempts = (() => { const path = join(dir("attempts"), id); const n = (existsSync(path) ? Number(readFileSync(path, "utf8")) : 0) + 1; writeFileSync(path, String(n)); return n; })();
    if (parsed.error) {
      release();
      if (attempts >= MAX_ATTEMPTS) { writeFileSync(join(dir("done"), id), "falhou"); appendFileSync(join(WORK, "failed.jsonl"), JSON.stringify({ id, reason: parsed.error }) + "\n"); }
      console.log(`ERRO ${parsed.error}. A missão volta para a fila.`);
      return;
    }
    const sources = mission.units.map(({ id: unit, name, text }) => ({ id: unit, name, text }));
    const result = validateBatch(sources, parsed.outputs);
    // As missões "x-" são a repescagem dos textos difíceis: ali vale só a conferência texto a texto.
    if (!id.startsWith("x-") && mission.units.length >= 10 && result.ok / result.total < MIN_ACCEPT_RATIO) {
      release();
      // Não conta como tentativa das unidades: o problema é de quem traduziu, não do texto.
      console.log(`MISSAO DESCARTADA: só ${result.ok} de ${result.total} passaram. Nada foi gravado. Traduza você mesmo, frase por frase, sem script nem substituição de palavras.`);
      return;
    }
    const byId = new Map(parsed.outputs.map((item) => [item.id, item]));
    const updates = {}; const redo = []; let accepted = 0;
    for (const row of result.report) {
      const unit = mission.units.find((item) => item.id === row.id);
      if (row.ok) {
        const done = byId.get(row.id);
        for (const chunk of unit.chunks) (updates[chunk] ??= {})[unit.k] = { n: done.name.trim(), t: done.text.trim() };
        accepted += 1;
      } else redo.push({ unit, issues: row.issues });
    }
    writeShards(updates);
    if (redo.length) {
      if ((mission.attempt ?? 0) + 1 >= MAX_ATTEMPTS) for (const { unit, issues } of redo) appendFileSync(join(WORK, "failed.jsonl"), JSON.stringify({ k: unit.k, name: unit.name, issues }) + "\n");
      else writeFileSync(join(dir("missions"), `r-${id}-a${(mission.attempt ?? 0) + 1}.json`), JSON.stringify({ id: `r-${id}-a${(mission.attempt ?? 0) + 1}`, attempt: (mission.attempt ?? 0) + 1, units: redo.map(({ unit }, index) => ({ ...unit, id: `u${String(index + 1).padStart(2, "0")}` })) }));
    }
    writeFileSync(join(dir("done"), id), "ok");
    release();
    console.log(`ACEITAS ${accepted} · RECUSADAS ${redo.length}${redo.length ? ` (voltam para a fila): ${redo.slice(0, 4).map(({ unit, issues }) => `${unit.id} ${issues[0]}`).join("; ")}` : ""}`);
  });
}

function status() {
  const missions = missionFiles(), done = new Set(readdirSync(dir("done")));
  const claimed = readdirSync(dir("claims")).filter((id) => !done.has(id) && Date.now() - statSync(join(dir("claims"), id)).mtimeMs < CLAIM_TTL_MS);
  const failed = existsSync(join(WORK, "failed.jsonl")) ? readFileSync(join(WORK, "failed.jsonl"), "utf8").trim().split("\n").filter(Boolean).length : 0;
  let units = 0;
  if (existsSync(SHARDS)) for (const file of readdirSync(SHARDS)) if (file.endsWith(".pt-BR.json.gz")) units += Object.keys(JSON.parse(gunzipSync(readFileSync(join(SHARDS, file))).toString()).entries).length;
  console.log(JSON.stringify({ missoes: missions.length, concluidas: [...done].length, emAndamento: claimed.length, pendentes: missions.length - done.size - claimed.length, unidadesFalhas: failed, entradasNasPartes: units }));
}

/** Reconfere tudo o que já está nas partes com as regras atuais; o que reprovar sai e volta para a fila. */
function revalidate() {
  locked(() => {
    const sources = new Map();
    for (const file of missionFiles()) for (const unit of readJson(join(WORK, "missions", file)).units) sources.set(unit.k, unit);
    const bad = new Set(); let checked = 0, unknown = 0;
    const shards = readdirSync(SHARDS).filter((file) => file.endsWith(".pt-BR.json.gz"));
    for (const file of shards) {
      const path = join(SHARDS, file);
      const data = JSON.parse(gunzipSync(readFileSync(path)).toString());
      let changed = false;
      for (const [key, entry] of Object.entries(data.entries)) {
        const source = sources.get(key);
        if (!source) { unknown += 1; continue; }
        checked += 1;
        if (bad.has(key) || !validateUnit(source, { name: entry.n, text: entry.t }).ok) { bad.add(key); delete data.entries[key]; changed = true; }
      }
      if (changed) writeFileSync(path, gzipSync(JSON.stringify(data), { level: 9 }));
    }
    // Só volta para a fila o que não está esperando numa missão ainda por fazer.
    const done = new Set(readdirSync(dir("done")));
    const waiting = new Set();
    for (const file of missionFiles()) if (!done.has(file.replace(/\.json$/, ""))) for (const unit of readJson(join(WORK, "missions", file)).units) waiting.add(unit.k);
    const redo = [...bad].filter((key) => !waiting.has(key)).map((key) => sources.get(key));
    const stamp = Date.now().toString(36);
    for (let from = 0, n = 1; from < redo.length; from += 60, n += 1) {
      const id = `v-${stamp}-${String(n).padStart(4, "0")}`;
      writeFileSync(join(dir("missions"), `${id}.json`), JSON.stringify({ id, attempt: 0, units: redo.slice(from, from + 60).map((unit, index) => ({ ...unit, id: `u${String(index + 1).padStart(2, "0")}` })) }));
    }
    console.log(JSON.stringify({ entradasConferidas: checked, semOrigem: unknown, textosRemovidos: bad.size, voltaramParaAFila: redo.length }));
  });
}

/** Reaproveita, sem chamar modelo, traduções já escritas que passam nas regras atuais; lista o que ainda falta. */
function salvage() {
  locked(() => {
    const have = new Set();
    for (const file of readdirSync(SHARDS)) if (file.endsWith(".pt-BR.json.gz")) for (const key of Object.keys(JSON.parse(gunzipSync(readFileSync(join(SHARDS, file))).toString()).entries)) have.add(key);
    const sources = new Map(), updates = {};
    let recovered = 0;
    for (const file of missionFiles()) {
      const mission = readJson(join(WORK, "missions", file));
      for (const unit of mission.units) sources.set(unit.k, unit);
      const parsed = parseOutput(join(dir("out"), file));
      if (parsed.error) continue;
      const byId = new Map(parsed.outputs.map((item) => [item.id, item]));
      for (const unit of mission.units) {
        const done = byId.get(unit.id);
        if (have.has(unit.k) || !done || !validateUnit(unit, done).ok) continue;
        for (const chunk of unit.chunks) (updates[chunk] ??= {})[unit.k] = { n: done.name.trim(), t: done.text.trim() };
        have.add(unit.k); recovered += 1;
      }
    }
    writeShards(updates);
    const missing = [...sources.values()].filter((unit) => !have.has(unit.k));
    const stamp = Date.now().toString(36);
    for (let from = 0, n = 1; from < missing.length; from += 30, n += 1) {
      const id = `x-${stamp}-${String(n).padStart(4, "0")}`;
      writeFileSync(join(dir("missions"), `${id}.json`), JSON.stringify({ id, attempt: 0, units: missing.slice(from, from + 30).map((unit, index) => ({ ...unit, id: `u${String(index + 1).padStart(2, "0")}` })) }));
    }
    console.log(JSON.stringify({ recuperadas: recovered, aindaFaltam: missing.length, missoesNovas: Math.ceil(missing.length / 30) }));
  });
}

function seed() {
  const path = join(WORK, "seed.json");
  if (!existsSync(path)) { console.log("sem seed.json"); return; }
  locked(() => writeShards(readJson(path)));
  console.log("seed importado");
}

const [, , command, argument] = process.argv;
const COMMANDS = { next, finish: () => finish(argument), status, seed, revalidate, salvage };
if (!COMMANDS[command]) { console.error("comandos: next | finish <id> | status | seed | revalidate"); process.exit(2); }
COMMANDS[command]();
