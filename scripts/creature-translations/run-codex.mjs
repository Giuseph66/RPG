#!/usr/bin/env node
/**
 * Laço de tradução com o Codex em linha de comando: uma chamada `codex exec` por missão, N em paralelo.
 * O modelo só recebe o texto e devolve o JSON (sandbox somente leitura, sem ferramentas); quem reserva,
 * confere e grava é este script, via `mission.mjs`.
 *
 *   node scripts/creature-translations/run-codex.mjs [--workers 8] [--model gpt-6-luna] [--max N]
 *
 * Para quando a fila acaba, após falhas seguidas (ex.: limite de uso) ou quando existe `.translation-work/STOP`.
 */
import { execFile, spawn } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..", "..");
const WORK = process.env.TRANSLATION_WORK ?? join(ROOT, ".translation-work");
const arg = (name, fallback) => { const at = process.argv.indexOf(`--${name}`); return at > 0 ? process.argv[at + 1] : fallback; };
const WORKERS = Number(arg("workers", 8)), MODEL = arg("model", "gpt-6-luna"), MAX = Number(arg("max", Infinity));
const CALL_TIMEOUT_MS = 12 * 60_000, MAX_STREAK = 5, MAX_DISCARDS = 3;
const instructions = readFileSync(join(HERE, "INSTRUCOES.md"), "utf8");
const log = (line) => { const text = `${new Date().toISOString().slice(11, 19)} ${line}`; appendFileSync(join(WORK, "driver.log"), text + "\n"); console.log(text); };
const mission = (...args) => new Promise((resolve, reject) => execFile("node", [join(HERE, "mission.mjs"), ...args], { cwd: ROOT, maxBuffer: 1e7 }, (error, stdout) => (error ? reject(error) : resolve(stdout))));

function translate(prompt, output) {
  return new Promise((resolve) => {
    const child = spawn("codex", ["exec", "--ignore-user-config", "--ignore-rules", "--ephemeral", "--skip-git-repo-check", "-s", "read-only", "-C", WORK, "-m", MODEL, "-c", "model_reasoning_effort=\"medium\"", "-o", output, "-"], { stdio: ["pipe", "ignore", "pipe"] });
    let errors = "";
    const timer = setTimeout(() => child.kill("SIGKILL"), CALL_TIMEOUT_MS);
    child.stderr.on("data", (chunk) => { errors = (errors + chunk).slice(-1500); });
    child.on("error", (cause) => { clearTimeout(timer); resolve({ ok: false, error: cause.message }); });
    child.on("close", (code) => { clearTimeout(timer); resolve({ ok: code === 0 && existsSync(output), error: errors.trim().split("\n").slice(-3).join(" | ") || `saiu com ${code}` }); });
    child.stdin.end(prompt);
  });
}

const discards = new Map();
let started = 0, done = 0, accepted = 0, rejected = 0, streak = 0, stopped = "";

async function worker(number) {
  while (!stopped && started < MAX) {
    if (existsSync(join(WORK, "STOP"))) { stopped = "arquivo STOP"; break; }
    const claim = await mission("next");
    if (claim.startsWith("VAZIO")) break;
    const id = /MISSAO (\S+)/.exec(claim)?.[1], input = /ENTRADA (\S+)/.exec(claim)?.[1], output = /SAIDA (\S+)/.exec(claim)?.[1];
    if (!id || !input || !output) { log(`resposta inesperada do coordenador: ${claim.slice(0, 80)}`); break; }
    started += 1;
    const prompt = `${instructions}\n\n---\nTraduza VOCÊ MESMO os itens abaixo. Não use ferramentas nem comandos. Sua resposta deve ser SOMENTE o array JSON de saída, sem cercas de código e sem comentários.\n\n${readFileSync(input, "utf8")}`;
    rmSync(output, { force: true });
    const result = await translate(prompt, output);
    if (!result.ok) {
      rmSync(join(WORK, "claims", id), { force: true });
      streak += 1;
      log(`w${number} ${id} falhou: ${result.error.slice(0, 220)}`);
      if (streak >= MAX_STREAK) stopped = `${MAX_STREAK} falhas seguidas: ${result.error.slice(0, 220)}`;
      else await new Promise((resolve) => setTimeout(resolve, 15_000 * streak));
      continue;
    }
    streak = 0;
    const report = await mission("finish", id);
    const counts = /ACEITAS (\d+) · RECUSADAS (\d+)/.exec(report);
    if (counts) { done += 1; accepted += Number(counts[1]); rejected += Number(counts[2]); }
    else {
      const times = (discards.get(id) ?? 0) + 1; discards.set(id, times);
      log(`w${number} ${id}: ${report.trim().slice(0, 110)}`);
      // Missão que o modelo não consegue traduzir não pode ficar girando para sempre.
      if (times >= MAX_DISCARDS) { mkdirSync(join(WORK, "done"), { recursive: true }); writeFileSync(join(WORK, "done", id), "falhou"); appendFileSync(join(WORK, "failed.jsonl"), JSON.stringify({ id, reason: "descartada repetidas vezes" }) + "\n"); }
    }
    if (done && done % 10 === 0) log(`${done} missões · ${accepted} aceitas · ${rejected} recusadas`);
  }
}

mkdirSync(WORK, { recursive: true });
log(`início: ${WORKERS} trabalhadores, modelo ${MODEL}`);
await Promise.all(Array.from({ length: WORKERS }, (_, index) => worker(index + 1)));
log(`FIM: ${stopped || "fila vazia ou limite pedido"} · ${done} missões · ${accepted} aceitas · ${rejected} recusadas · ${(await mission("status")).trim()}`);
