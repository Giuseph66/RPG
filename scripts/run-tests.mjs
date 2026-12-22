#!/usr/bin/env node
/**
 * `npm test -- caminho/arquivo.test.ts` executa o arquivo com um trabalhador.
 * `npm test -- --all` executa a suíte completa quando solicitada explicitamente.
 * `npm test -- --all --aplica` → antes da suíte:
 *   1. auditoria SRD grava as correções aplicáveis em src/data/**;
 *   2. processo novo atualiza os checksums do manifesto do pack;
 *   3. suíte completa roda sobre os dados corrigidos.
 * Demais argumentos seguem para o vitest.
 */
import { spawnSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";

const args = process.argv.slice(2);
const aplica = args.includes("--aplica") || process.env.npm_config_aplica === "true";
const all = args.includes("--all");
const vitestArgs = args.filter((arg) => arg !== "--aplica" && arg !== "--all");
const hasTestFile = vitestArgs.some((arg) => /\.(test|spec)\.[cm]?[jt]sx?$/.test(arg) && existsSync(arg) && statSync(arg).isFile());

if (!all && (aplica || !hasTestFile)) {
  console.error("Informe um arquivo de teste existente. Exemplo: npm test -- src/caminho/arquivo.test.ts");
  console.error("Para executar a suíte completa por solicitação explícita, use: npm test -- --all");
  process.exit(1);
}
if (vitestArgs.some((arg) => arg === "--maxWorkers" || arg.startsWith("--maxWorkers="))) {
  console.error("A quantidade de trabalhadores é limitada a um neste projeto.");
  process.exit(1);
}
vitestArgs.push("--maxWorkers=1");

// O npm repassa `--aplica` como variável de ambiente; sem remover, cada npx filho avisa.
const baseEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => key.toLowerCase() !== "npm_config_aplica"));

function vitest(extraArgs, env = {}) {
  const result = spawnSync("npx", ["vitest", "run", ...extraArgs], {
    stdio: "inherit",
    env: { ...baseEnv, ...env },
    shell: process.platform === "win32",
  });
  return result.status ?? 1;
}

if (aplica) {
  const env = { SRD_APLICA: "1" };
  console.log("\n▶ --aplica: gravando correções da auditoria SRD em src/data/**");
  if (vitest(["tests/srd/srd-regras.test.ts", "--silent=false"], env) !== 0) process.exit(1);
  console.log("\n▶ --aplica: atualizando checksums do manifesto do pack");
  if (vitest(["tests/srd/manifesto.test.ts", "--silent=false"], env) !== 0) process.exit(1);
  console.log("\n▶ --aplica: suíte completa sobre os dados corrigidos");
}

process.exit(vitest(vitestArgs));
