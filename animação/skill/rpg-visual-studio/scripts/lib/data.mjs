// Carregamento de dados (Node). A skill traz bibliotecas-base em assets/;
// o projeto do usuário pode acrescentar ou sobrescrever em <projeto>/rvs/.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SKILL_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const ASSETS = join(SKILL_DIR, 'assets');

export const lerJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

function lerPasta(dir) {
  const out = {};
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.json')) continue;
    const j = lerJson(join(dir, f));
    out[j.id ?? basename(f, '.json')] = j;
  }
  return out;
}

/** Bibliotecas: equipamentos, poses, expressões, estilos. projeto opcional sobrescreve. */
export function carregarBibliotecas(projeto = null) {
  const extra = projeto ? join(projeto, 'rvs') : null;
  const mesclar = (sub) => ({ ...lerPasta(join(ASSETS, sub)), ...(extra ? lerPasta(join(extra, sub)) : {}) });
  const expr = lerJson(join(ASSETS, 'expressions', 'expressoes.json')).expressoes;
  const exprExtra = extra && existsSync(join(extra, 'expressions', 'expressoes.json')) ? lerJson(join(extra, 'expressions', 'expressoes.json')).expressoes : {};
  return {
    equipamentos: mesclar('equipment'),
    poses: mesclar('poses'),
    estilos: mesclar('styles'),
    expressoes: { ...expr, ...exprExtra },
  };
}

/**
 * Carrega um personagem. Aceita: caminho do JSON, pasta do personagem
 * (usa a versão mais recente em vX.Y.Z/personagem.json) ou "pasta@versao".
 */
export function carregarPersonagem(ref) {
  let [p, ver] = ref.split('@');
  p = resolve(p);
  if (statSync(p).isFile()) return { dados: lerJson(p), caminho: p };
  const versoes = listarVersoes(p);
  if (!versoes.length) {
    const direto = join(p, 'personagem.json');
    if (existsSync(direto)) return { dados: lerJson(direto), caminho: direto };
    throw new Error(`nenhuma versão encontrada em ${p}`);
  }
  const v = ver ? versoes.find((x) => x.versao === ver) : versoes.at(-1);
  if (!v) throw new Error(`versão ${ver} não encontrada em ${p}`);
  return { dados: lerJson(v.caminho), caminho: v.caminho };
}

export function cmpSemver(a, b) {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
  return 0;
}

export function listarVersoes(pasta) {
  if (!existsSync(pasta)) return [];
  return readdirSync(pasta)
    .filter((d) => /^v\d+\.\d+\.\d+$/.test(d) && existsSync(join(pasta, d, 'personagem.json')))
    .map((d) => ({ versao: d.slice(1), caminho: join(pasta, d, 'personagem.json') }))
    .sort((a, b) => cmpSemver(a.versao, b.versao));
}

export function resolverPoseExpr(lib, poseId, exprId) {
  const pose = poseId ? lib.poses[poseId] : null;
  if (poseId && !pose) throw new Error(`pose desconhecida: ${poseId} (disponíveis: ${Object.keys(lib.poses).join(', ')})`);
  const eId = exprId ?? pose?.expressao ?? 'neutra';
  const expressao = lib.expressoes[eId];
  if (!expressao) throw new Error(`expressão desconhecida: ${eId} (disponíveis: ${Object.keys(lib.expressoes).join(', ')})`);
  return { pose, expressao, expressaoId: eId };
}
