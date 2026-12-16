// Gera os assets dos personagens da campanha com o motor da skill rpg-visual-studio.
// Uso: node gerar-personagens.mjs [id,id,...] [--estilo B-illustrated]
// Saída por personagem em <id>/v<versao>/: vistas SVG+PNG (transparente), ficha,
// expressões, poses e rig.json. No grupo: escala-do-grupo.png e cena-grupo.png.
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const PROJ = join(AQUI, '..');
const ENG = join(PROJ, 'skill/rpg-visual-studio/scripts/lib/');
const { carregarBibliotecas, carregarPersonagem } = await import(ENG + 'data.mjs');
const { svgPersonagem } = await import(ENG + 'document.mjs');
const { grade, fichaPersonagem, poseRepouso } = await import(ENG + 'sheet.mjs');
const { comporCena } = await import(ENG + 'scene.mjs');
const { renderPng } = await import(ENG + 'render.mjs');
const { anatomia } = await import(ENG + 'species.mjs');

const args = process.argv.slice(2);
const iEst = args.indexOf('--estilo');
const estiloId = iEst >= 0 ? args[iEst + 1] : 'B-illustrated';
const TODOS = ['aerendir', 'amom', 'bromm', 'ceelyn', 'iris', 'khaeron', 'kiran'];
const ids = args[0] && !args[0].startsWith('--') ? args[0].split(',') : TODOS;
const lib = carregarBibliotecas(PROJ);
const estilo = lib.estilos[estiloId];
if (!estilo) throw new Error(`estilo desconhecido: ${estiloId}`);
const eq = lib.equipamentos;

function salvar(svg, caminho, { png = true, fundo = null } = {}) {
  writeFileSync(caminho, svg);
  dupes(svg, caminho);
  if (png) renderPng(caminho, caminho.replace(/\.svg$/, '.png'), { fundo });
}
function dupes(svg, nome) {
  const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const d = ids.filter((x, i) => ids.indexOf(x) !== i);
  if (d.length) throw new Error(`${nome}: IDs duplicados: ${[...new Set(d)].slice(0, 5).join(', ')}`);
}

const POSES = ['em-pe', 'caminhando', 'correndo', 'conjurando', 'apontando', 'sentado', 'ajoelhado', 'defendendo'];
const relatorio = [];

for (const id of ids) {
  const { dados: C, caminho } = carregarPersonagem(join(AQUI, id));
  const out = dirname(caminho);
  mkdirSync(join(out, 'vistas'), { recursive: true });
  const avisos = [];
  // vistas isoladas (PNG transparente)
  for (const v of ['frente', 'costas', 'lado-dir', 'lado-esq']) {
    const r = svgPersonagem(C, { vista: v, pose: poseRepouso(C, lib), estilo, biblioteca: eq, altura: 900, prefixo: `${id}-${v}-` });
    avisos.push(...r.avisos);
    salvar(r.svg, join(out, 'vistas', `${v}.svg`));
    if (v === 'frente') {
      writeFileSync(join(out, 'rig.json'), JSON.stringify({ personagem: id, versao: C.versao, vista: 'frente', estilo: estiloId,
        unidade: 'px do personagem (pés em y=0)', alturaPx: Math.round(r.anat.total), cabecaPx: Math.round(r.anat.h), juntas: r.ctx.juntas }, null, 2) + '\n');
    }
  }
  // ficha
  const f = fichaPersonagem(C, lib, { estilo, biblioteca: eq });
  avisos.push(...f.avisos);
  salvar(f.svg, join(out, 'ficha.svg'), { fundo: '#ecebe4' });
  // expressões (16)
  const ex = grade(Object.entries(lib.expressoes).map(([k, e]) => ({ ent: C, opts: { estilo, biblioteca: eq, expressao: e, expressaoId: k, ocultarItens: ['mao-R', 'mao-L'], sombraChao: false }, rotulo: e.nome, cam: 'retrato' })),
    { colunas: 8, celW: 210, celH: 210, titulo: `${C.nome} — expressões` });
  salvar(ex.svg, join(out, 'expressoes.svg'));
  // poses
  // pose de ação conforme a classe (arqueiro atira, monge luta, classe desconhecida não conjura)
  const acao = { patrulheiro: 'atirando-arco', monge: 'guarda-marcial' }[C.classe] ?? (C.classe ? 'conjurando' : 'bracos-cruzados');
  const posesC = POSES.map((p) => (p === 'conjurando' ? acao : p));
  const ps = grade(posesC.map((p) => {
    const pose = lib.poses[p];
    const v = pose.vistas.lado && !pose.vistas.frente ? 'lado-dir' : (p === 'em-pe' ? 'frente' : (pose.vistas.lado ? 'lado-dir' : 'frente'));
    return { ent: C, opts: { estilo, biblioteca: eq, vista: v, pose, expressao: lib.expressoes[['conjurando', 'atirando-arco'].includes(p) ? 'concentracao' : ['defendendo', 'guarda-marcial'].includes(p) ? 'determinacao' : 'neutra'] }, rotulo: pose.nome, cam: pose.horizontal ? 'horizontal' : 'corpo' };
  }), { colunas: 4, celW: 300, celH: 460, titulo: `${C.nome} — poses` });
  avisos.push(...ps.avisos);
  salvar(ps.svg, join(out, 'poses.svg'));
  relatorio.push({ id, versao: C.versao, saida: out, avisos: [...new Set(avisos)] });
  console.log(`✓ ${id}`);
}

// grupo em escala real (mesma câmera para todos)
if (ids.length === TODOS.length) {
  const grupo = ['kiran', 'aerendir', 'amom', 'khaeron', 'ceelyn', 'bromm', 'iris'].map((id) => carregarPersonagem(join(AQUI, id)).dados);
  const maxT = Math.max(...grupo.map((c) => anatomia(c).total));
  const cam = { x: -maxT * 0.42, y: -maxT * 1.12, w: maxT * 0.84, h: maxT * 1.16 };
  const g = grade(grupo.map((c) => ({ ent: c, opts: { estilo, biblioteca: eq, pose: poseRepouso(c, lib) }, rotulo: `${c.nome} · ${(c.alturaCm / 100).toFixed(2).replace('.', ',')} m`, cam, fundo: '#e4e3da' })),
    { colunas: 7, celW: 300, celH: 600, titulo: 'Grupo em escala' });
  salvar(g.svg, join(AQUI, 'escala-do-grupo.svg'));
  const xs = [0.1, 0.23, 0.36, 0.5, 0.64, 0.78, 0.9];
  const cena = comporCena({ formato: '16:9', alturaHumana: 0.44, cenario: { tipo: 'floresta', luz: 'dia', objetos: 'atras' },
    elenco: grupo.map((c, i) => ({ ent: c, vista: 'frente', pose: poseRepouso(c, lib), expressao: lib.expressoes.neutra, x: xs[i], prof: i % 2 ? 0.12 : 0.02 })) }, { estilo, biblioteca: eq });
  salvar(cena.svg, join(AQUI, 'cena-grupo.svg'));
}
writeFileSync(join(AQUI, 'relatorio-geracao.json'), JSON.stringify({ data: new Date().toISOString(), estilo: estiloId, personagens: relatorio }, null, 2) + '\n');
