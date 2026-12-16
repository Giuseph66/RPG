// Prancha comparativa A/B/C com o motor da skill (animação/skill/rpg-visual-studio).
// Mesmo personagem de teste, mesmas poses, mesmo enquadramento e resolução.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
const ENG = '../../../skill/rpg-visual-studio/scripts/lib/';
const { carregarBibliotecas, lerJson, ASSETS } = await import(ENG + 'data.mjs');
const { grade } = await import(ENG + 'sheet.mjs');
const { comporCena } = await import(ENG + 'scene.mjs');
const { renderPng } = await import(ENG + 'render.mjs');
const OUT = dirname(fileURLToPath(import.meta.url));
const lib = carregarBibliotecas();
const C = lerJson(join(ASSETS, 'examples/aventureiro-teste/personagem.json'));
const eq = lib.equipamentos;
for (const [k, id] of [['A', 'A-simple-cutout'], ['B', 'B-illustrated'], ['C', 'C-atmospheric']]) {
  const estilo = lib.estilos[id];
  const o = (x) => ({ estilo, biblioteca: eq, ...x });
  const itens = [
    { ent: C, opts: o({ vista: 'frente', pose: lib.poses['em-pe'] }), rotulo: 'Frente' },
    { ent: C, opts: o({ vista: 'lado-dir', pose: lib.poses.caminhando }), rotulo: 'Caminhando' },
    { ent: C, opts: o({ vista: 'frente', pose: lib.poses.conjurando, expressao: lib.expressoes.determinacao }), rotulo: 'Conjurando' },
    ...['neutra', 'alegria', 'tristeza', 'raiva', 'surpresa', 'medo'].map((e) => ({ ent: C, opts: o({ expressao: lib.expressoes[e], ocultarItens: ['mao-R'] }), rotulo: lib.expressoes[e].nome, cam: 'retrato' })),
  ];
  const corpo = grade(itens.slice(0, 3), { colunas: 3, celW: 300, celH: 460, titulo: estilo.nome });
  const rostos = grade(itens.slice(3), { colunas: 3, celW: 200, celH: 200 });
  writeFileSync(join(OUT, `${k}-corpo.svg`), corpo.svg); renderPng(join(OUT, `${k}-corpo.svg`), join(OUT, `${k}-corpo.png`));
  writeFileSync(join(OUT, `${k}-expressoes.svg`), rostos.svg); renderPng(join(OUT, `${k}-expressoes.svg`), join(OUT, `${k}-expressoes.png`));
  const cena = comporCena({ formato: '9:16', cenario: { tipo: 'floresta', luz: estilo.cenario?.luz ?? 'dia', efeitos: estilo.cenario?.luz === 'crepusculo' ? [{ tipo: 'nevoa' }, { tipo: 'vagalumes' }] : [] },
    elenco: [{ ent: C, vista: 'frente', pose: lib.poses['em-pe'], expressao: lib.expressoes.neutra, x: 0.5, prof: 0.1 }] }, { estilo, biblioteca: eq });
  writeFileSync(join(OUT, `${k}-cena.svg`), cena.svg); renderPng(join(OUT, `${k}-cena.svg`), join(OUT, `${k}-cena.png`));
  for (const a of [...corpo.avisos, ...rostos.avisos, ...cena.avisos]) console.warn(k, a);
}
// prancha: cada linha = corpo | expressões | cena (reduzida à mesma altura)
const linhas = [];
for (const k of ['A', 'B', 'C']) {
  const f = join(OUT, `linha-${k}.png`);
  execFileSync('magick', [join(OUT, `${k}-corpo.png`), '(', join(OUT, `${k}-expressoes.png`), '-resize', 'x572', ')', '(', join(OUT, `${k}-cena.png`), '-resize', 'x572', ')', '-background', '#ecebe4', '-gravity', 'south', '+append', f]);
  linhas.push(f);
}
execFileSync('magick', [...linhas, '-background', '#ecebe4', '-gravity', 'west', '-append', join(OUT, 'prancha-comparativa.png')]);
console.log('ok');
