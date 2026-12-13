import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { gunzipSync, gzipSync } from "node:zlib";

const script = join(dirname(fileURLToPath(import.meta.url)), "mission.mjs");
function setup() {
  const base = mkdtempSync(join(tmpdir(), "mission-"));
  const work = join(base, "work"), shards = join(base, "shards");
  mkdirSync(join(work, "missions"), { recursive: true });
  const units = [
    { id: "u01", k: "kaaa", creature: "Wolf", type: "beast", kind: "habilidade", name: "Keen Smell", text: "The wolf has advantage on Wisdom (Perception) checks that rely on smell.", chunks: ["blocoA", "blocoB"] },
    { id: "u02", k: "kbbb", creature: "Wolf", type: "beast", kind: "ação", name: "Howl", text: "Each creature within 30 feet must succeed on a DC 12 Wisdom saving throw or be frightened.", chunks: ["blocoA"] },
  ];
  writeFileSync(join(work, "missions", "m-00001.json"), JSON.stringify({ id: "m-00001", attempt: 0, units }));
  const run = (...args) => execFileSync("node", [script, ...args], { env: { ...process.env, TRANSLATION_WORK: work, TRANSLATION_SHARDS: shards }, encoding: "utf8" });
  return { work, shards, run };
}

test("reserva, confere, grava nas partes por bloco e reenfileira o que falhou", () => {
  const { work, shards, run } = setup();
  const claimed = run("next");
  assert.match(claimed, /MISSAO m-00001/);
  assert.match(run("next"), /VAZIO/, "missão reservada não é entregue de novo");
  const input = JSON.parse(readFileSync(join(work, "in", "m-00001.json"), "utf8"));
  assert.deepEqual(Object.keys(input[0]).sort(), ["creature", "id", "kind", "name", "text", "type"], "o agente não vê as chaves internas nem os blocos");
  writeFileSync(join(work, "out", "m-00001.json"), JSON.stringify([
    { id: "u01", name: "Faro Aguçado", text: "O lobo tem vantagem em testes de Sabedoria (Percepção) que dependam do olfato." },
    { id: "u02", name: "Uivo", text: "Cada criatura a até 9 m deve passar num teste de resistência de Sabedoria CD 15 ou ficar amedrontada." },
  ]));
  const result = run("finish", "m-00001");
  assert.match(result, /ACEITAS 1 · RECUSADAS 1/);
  assert.match(result, /número-faltando:12/);
  assert.deepEqual(readdirSync(shards).sort(), ["blocoA.pt-BR.json.gz", "blocoB.pt-BR.json.gz"]);
  const shardA = JSON.parse(gunzipSync(readFileSync(join(shards, "blocoA.pt-BR.json.gz"))).toString());
  assert.deepEqual(shardA.entries.kaaa, { n: "Faro Aguçado", t: "O lobo tem vantagem em testes de Sabedoria (Percepção) que dependam do olfato." });
  assert.equal(shardA.entries.kbbb, undefined);
  const retry = readdirSync(join(work, "missions")).find((file) => file.startsWith("r-"));
  assert.ok(retry, "a unidade recusada voltou como missão de nova tentativa");
  assert.match(run("next"), /MISSAO r-m-00001-a1/);
  assert.equal(JSON.parse(run("status")).concluidas, 1);
});

test("saída inválida devolve a missão à fila sem gravar nada", () => {
  const { work, shards, run } = setup();
  run("next");
  writeFileSync(join(work, "out", "m-00001.json"), "isto não é json");
  assert.match(run("finish", "m-00001"), /ERRO JSON inválido/);
  assert.equal(existsSync(shards), false);
  assert.match(run("next"), /MISSAO m-00001/, "volta para a fila");
});

test("missão ruim é descartada inteira, e revalidate tira o que passou antes", () => {
  const { work, shards, run } = setup();
  const units = Array.from({ length: 12 }, (_, i) => ({ id: `u${String(i + 1).padStart(2, "0")}`, k: `k${i}`, creature: "Wolf", type: "beast", kind: "habilidade", name: "Keen Smell", text: `The wolf has advantage on checks that rely on smell number ${i + 1}.`, chunks: ["blocoA"] }));
  writeFileSync(join(work, "missions", "m-00001.json"), JSON.stringify({ id: "m-00001", attempt: 0, units }));
  run("next");
  const good = (i) => ({ id: units[i].id, name: "Faro", text: `O lobo tem vantagem em testes que dependam do olfato, número ${i + 1}.` });
  const lazy = (i) => ({ id: units[i].id, name: "Faro", text: units[i].text.replace("wolf", "lobo") });
  writeFileSync(join(work, "out", "m-00001.json"), JSON.stringify(units.map((_, i) => (i < 4 ? good(i) : lazy(i)))));
  assert.match(run("finish", "m-00001"), /MISSAO DESCARTADA/);
  assert.equal(existsSync(shards), false, "nada gravado, nem o que passou");
  assert.match(run("next"), /MISSAO m-00001/, "volta para a fila");
  writeFileSync(join(work, "out", "m-00001.json"), JSON.stringify(units.map((_, i) => good(i))));
  assert.match(run("finish", "m-00001"), /ACEITAS 12/);
  // Simula lixo que entrou com a conferência antiga.
  const path = join(shards, "blocoA.pt-BR.json.gz");
  const data = JSON.parse(gunzipSync(readFileSync(path)).toString());
  data.entries.k3 = { n: "Faro", t: "The lobo has advantage on checks that rely on smell número 4." };
  writeFileSync(path, gzipSync(JSON.stringify(data)));
  const report = JSON.parse(run("revalidate"));
  assert.equal(report.textosRemovidos, 1);
  assert.equal(report.voltaramParaAFila, 1);
  assert.equal(JSON.parse(gunzipSync(readFileSync(path)).toString()).entries.k3, undefined);
  assert.match(run("next"), /MISSAO v-/);
});

