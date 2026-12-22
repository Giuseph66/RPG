// Gera as criaturas do bestiário com o motor da skill (estilo B aprovado).
// Uso: node gerar-criaturas.mjs [id,id,...]
// Saída em <id>/v<versao>/: vistas laterais (SVG + PNG transparente), ficha e rig.json.
// No bestiário: bestiario-escala.png (todas ao lado de um humano de 1,75 m).
import { writeFileSync, readFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const PROJ = join(AQUI, '..');
const ENG = join(PROJ, 'skill/rpg-visual-studio/scripts/lib/');
const { carregarBibliotecas } = await import(ENG + 'data.mjs');
const { svgPersonagem } = await import(ENG + 'document.mjs');
const { fichaCriatura, grade, REFERENCIA } = await import(ENG + 'sheet.mjs');
const { renderPng } = await import(ENG + 'render.mjs');
const { anatomia } = await import(ENG + 'species.mjs');
const { renderCriatura } = await import(ENG + 'creature.mjs');

const lib = carregarBibliotecas(PROJ);
const estilo = lib.estilos['B-illustrated'];
const todas = readdirSync(AQUI).filter((d) => existsSync(join(AQUI, d, 'v1.0.0', 'criatura.json')));
const ids = process.argv[2] ? process.argv[2].split(',') : todas;
const ler = (id) => JSON.parse(readFileSync(join(AQUI, id, 'v1.0.0', 'criatura.json'), 'utf8'));

function salvar(svg, caminho) {
  writeFileSync(caminho, svg);
  const v = [...svg.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const d = v.filter((x, i) => v.indexOf(x) !== i);
  if (d.length) throw new Error(`${caminho}: IDs duplicados: ${[...new Set(d)].slice(0, 5).join(', ')}`);
  renderPng(caminho, caminho.replace(/\.svg$/, '.png'));
}

for (const id of ids) {
  const Cr = ler(id);
  const out = join(AQUI, id, 'v1.0.0');
  mkdirSync(join(out, 'vistas'), { recursive: true });
  const amp = Cr.ampliacaoFicha ?? 1;
  const pre = { aracnideo: 'a-', dragao: 'd-' }[Cr.corpo] ?? 'q-';
  for (const v of ['lado-dir', 'lado-esq']) {
    const r = svgPersonagem(Cr, { vista: v, pose: lib.poses[pre + 'parado'], estilo, altura: 700, prefixo: `${id}-${v}-`, ampliacao: amp });
    salvar(r.svg, join(out, 'vistas', `${v}.svg`));
    if (v === 'lado-dir') writeFileSync(join(out, 'rig.json'), JSON.stringify({ criatura: id, versao: Cr.versao, corpo: Cr.corpo, vista: v, ampliacao: amp, juntas: r.ctx.juntas }, null, 2) + '\n');
  }
  const poses = Object.keys(lib.poses).filter((p) => p.startsWith(pre));
  const f = fichaCriatura(Cr, lib, { estilo, poses });
  if (f.avisos.length) console.warn(id, [...new Set(f.avisos)]);
  salvar(f.svg, join(out, 'ficha.svg'));
  console.log(`✓ ${id}`);
}

// bestiário em escala: mesma câmera para todos + humano de referência
if (ids.length === todas.length) {
  const lista = todas.map(ler).sort((a, b) => (a.dimensoes.alturaCm ?? 0) - (b.dimensoes.alturaCm ?? 0));
  const Ah = anatomia(REFERENCIA);
  const maxT = Math.max(Ah.total, ...lista.map((c) => renderCriatura(c, { estilo }).anat.total)) * 1.08;
  const cam = { x: -maxT * 0.75, y: -maxT, w: maxT * 1.5, h: maxT * 1.04 };
  const itens = [{ ent: REFERENCIA, opts: { estilo, silhueta: 0.3, sombraChao: false }, rotulo: 'Humano 1,75 m', cam }, ...lista.map((c) => ({ ent: c, opts: { estilo, vista: 'lado-dir', pose: lib.poses[({ aracnideo: 'a-', dragao: 'd-' }[c.corpo] ?? 'q-') + 'parado'] }, rotulo: `${c.nome} (${c.regras?.tamanho ?? ''})`, cam }))];
  const g = grade(itens, { colunas: 6, celW: 300, celH: 300, titulo: 'Bestiário em escala' });
  salvar(g.svg, join(AQUI, 'bestiario-escala.svg'));
}
