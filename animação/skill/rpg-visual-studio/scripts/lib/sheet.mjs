// Pranchas: grade genérica, ficha visual do personagem, folhas de expressões e poses.
// Cada célula tem seu próprio prefixo de IDs (várias instâncias no mesmo SVG).
import { Ctx } from './draw.mjs';
import { renderEntidade, resolverEstilo, svgDoc } from './document.mjs';
import { anatomia } from './species.mjs';
import { esc, n, mix, luminance } from './util.mjs';

const FONTE = `font-family="'DejaVu Sans','Inter',sans-serif"`;
let SEQ = 0;

/** Câmeras em coordenadas do personagem (pés em y=0). */
export function camera(A, tipo) {
  const h = A.h, T = A.total;
  if (tipo === 'retrato') return { x: -0.95 * h, y: A.chinY - 1.28 * h, w: 1.9 * h, h: 1.9 * h };
  if (tipo === 'horizontal') return { x: -T * 0.58, y: -T * 0.42, w: T * 1.3, h: T * 0.5 };
  if (tipo === 'criatura') return { x: -(A.comprimento ?? T) * 1.05, y: -T * 1.06, w: (A.comprimento ?? T) * 2.1, h: T * 1.16 };
  return { x: -T * 0.55, y: -T * 1.14, w: T * 1.1, h: T * 1.2 };
}

/** Renderiza uma entidade como célula (nested svg) e devolve {svg, defs, anat} */
export function celula(ent, opts, x, y, w, h, cam = 'corpo') {
  const estilo = resolverEstilo(opts.estilo);
  const ctx = new Ctx(`c${++SEQ}-${ent.id}-`, estilo);
  const r = renderEntidade(ent, { ...opts, estilo, ctx });
  const A = r.anat;
  const c = typeof cam === 'string' ? camera(A, cam) : cam;
  let corpo = r.svg;
  if (opts.silhueta) corpo = `<g style="filter:brightness(0)" opacity="${opts.silhueta}">${corpo}</g>`;
  const sombra = opts.sombraChao === false ? '' : `<ellipse cx="0" cy="${n(A.h * 0.02)}" rx="${n((A.comprimento ?? A.ombrosW) * 0.68)}" ry="${n(A.h * 0.08)}" fill="#1e1a28" opacity=".2"/>`;
  return {
    svg: `<svg x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" viewBox="${n(c.x)} ${n(c.y)} ${n(c.w)} ${n(c.h)}" preserveAspectRatio="xMidYMax meet" overflow="hidden">${sombra}${corpo}</svg>`,
    defs: ctx.defsSvg(), anat: A, avisos: r.avisos, ctx,
  };
}

const rotulo = (x, y, t, tam = 18, cor = '#2b211c', anchor = 'middle', peso = 600) => `<text x="${n(x)}" y="${n(y)}" ${FONTE} font-size="${tam}" font-weight="${peso}" fill="${cor}" text-anchor="${anchor}">${esc(t)}</text>`;

/**
 * Grade de células. itens: [{ ent, opts, rotulo, cam }]
 */
export function grade(itens, { colunas = 4, celW = 300, celH = 420, titulo = '', fundo = '#ecebe4', margem = 24, rotulos = true } = {}) {
  const linhas = Math.ceil(itens.length / colunas);
  const topo = titulo ? 64 : margem;
  const lab = rotulos ? 34 : 0;
  const W = margem * 2 + colunas * celW, H = topo + linhas * (celH + lab) + margem;
  let defs = '', body = '';
  const avisos = [];
  itens.forEach((it, i) => {
    const cx = margem + (i % colunas) * celW, cy = topo + Math.floor(i / colunas) * (celH + lab);
    body += `<rect x="${n(cx + 6)}" y="${n(cy)}" width="${n(celW - 12)}" height="${n(celH)}" rx="10" fill="${it.fundo ?? '#dfe0d6'}"/>`;
    const c = celula(it.ent, it.opts, cx + 6, cy, celW - 12, celH, it.cam ?? 'corpo');
    defs += c.defs; body += c.svg; avisos.push(...c.avisos);
    if (rotulos && it.rotulo) body += rotulo(cx + celW / 2, cy + celH + 24, it.rotulo, Math.min(17, Math.floor((celW - 8) / (it.rotulo.length * 0.56))));
  });
  if (titulo) body = rotulo(margem, 42, titulo, 26, '#2b211c', 'start', 700) + body;
  return { svg: svgDoc({ width: W, height: H, defs, body, title: titulo, fundo }), avisos, W, H };
}

/** Ficha visual completa do personagem. */
export function fichaPersonagem(C, lib, { estilo, expressoes = ['neutra', 'alegria', 'tristeza', 'raiva', 'surpresa', 'determinacao'], biblioteca } = {}) {
  const W = 2000, H = 1500, M = 32;
  let defs = '', body = '';
  const avisos = [];
  const add = (c) => { defs += c.defs; body += c.svg; avisos.push(...c.avisos); return c; };
  const base = { estilo, biblioteca };
  body += rotulo(M, 50, `${C.nome ?? C.id} · ${C.especie ?? ''} · v${C.versao ?? '?'} · ${C.aprovacao ?? 'rascunho'}`, 28, '#2b211c', 'start', 700);
  // vistas
  const vistas = [['frente', 'Frente'], ['lado-esq', 'Lateral esquerda'], ['lado-dir', 'Lateral direita'], ['costas', 'Costas']];
  const vw = 300, vh = 560, vy = 80;
  vistas.forEach(([v, t], i) => {
    const x = M + i * vw;
    body += `<rect x="${x + 6}" y="${vy}" width="${vw - 12}" height="${vh}" rx="12" fill="#dfe0d6"/>`;
    add(celula(C, { ...base, vista: v, pose: poseRepouso(C, lib), expressao: lib.expressoes.neutra }, x + 6, vy, vw - 12, vh));
    body += rotulo(x + vw / 2, vy + vh + 26, t, 18);
  });
  // 3/4 — não implementado
  const x34 = M + 4 * vw;
  body += `<rect x="${x34 + 6}" y="${vy}" width="${vw - 12}" height="${vh}" rx="12" fill="none" stroke="#b9b6aa" stroke-width="2" stroke-dasharray="8 8"/>` + rotulo(x34 + vw / 2, vy + vh / 2, 'Três quartos:', 18, '#8a8578') + rotulo(x34 + vw / 2, vy + vh / 2 + 26, 'não implementado', 18, '#8a8578') + rotulo(x34 + vw / 2, vy + vh + 26, 'Três quartos', 18, '#8a8578');
  // silhueta
  const xs = M + 5 * vw;
  body += `<rect x="${xs + 6}" y="${vy}" width="${vw - 12}" height="${vh}" rx="12" fill="#f4f3ee"/>`;
  add(celula(C, { ...base, vista: 'frente', pose: poseRepouso(C, lib), silhueta: 1, sombraChao: false }, xs + 6, vy, vw - 12, vh));
  body += rotulo(xs + vw / 2, vy + vh + 26, 'Silhueta', 18);
  // retrato + expressões
  const ey = vy + vh + 60, ew = 190;
  body += rotulo(M, ey - 8, 'Expressões', 20, '#2b211c', 'start', 700);
  expressoes.forEach((e, i) => {
    const x = M + i * ew;
    body += `<rect x="${x + 5}" y="${ey}" width="${ew - 10}" height="${ew - 10}" rx="10" fill="#dfe0d6"/>`;
    add(celula(C, { ...base, vista: 'frente', expressao: lib.expressoes[e], expressaoId: e, sombraChao: false, ocultarItens: ['mao-R', 'mao-L'] }, x + 5, ey, ew - 10, ew - 10, 'retrato'));
    body += rotulo(x + ew / 2, ey + ew + 14, lib.expressoes[e]?.nome ?? e, 15);
  });
  // comparação de altura
  const hx = M + 6 * ew + 30, hw = W - hx - M, hh = 330;
  body += rotulo(hx, ey - 8, 'Comparação de altura', 20, '#2b211c', 'start', 700);
  body += `<rect x="${hx}" y="${ey}" width="${hw}" height="${hh}" rx="10" fill="#f4f3ee"/>`;
  const ref = REFERENCIA;
  const A = anatomia(C), Ar = anatomia(ref);
  const maxT = Math.max(A.total, Ar.total) * 1.12;
  const k = (hh - 30) / maxT;
  const chao = ey + hh - 14;
  for (let cm = 0; cm <= 250; cm += 50) {
    const y = chao - cm * (480 / 175) * k;
    if (y < ey + 4) break;
    body += `<path d="M${hx + 10},${n(y)} L${hx + hw - 10},${n(y)}" stroke="#b9b6aa" stroke-width="1" stroke-dasharray="4 6"/>` + rotulo(hx + 14, y - 4, `${cm} cm`, 12, '#8a8578', 'start', 400);
  }
  const cel = (ent, o, cx) => {
    const T = anatomia(ent).total * k;
    return add(celula(ent, o, cx - T * 0.4, chao - T * 1.1, T * 0.8, T * 1.1, { x: -anatomia(ent).total * 0.4, y: -anatomia(ent).total * 1.1, w: anatomia(ent).total * 0.8, h: anatomia(ent).total * 1.1 }));
  };
  cel(ref, { estilo, silhueta: 0.25, sombraChao: false }, hx + hw * 0.35);
  cel(C, { ...base, vista: 'frente', pose: poseRepouso(C, lib) }, hx + hw * 0.68);
  body += rotulo(hx + hw * 0.35, chao + 0, '', 12);
  // paleta
  const py = ey + hh + 50;
  body += rotulo(hx, py - 8, 'Paleta', 20, '#2b211c', 'start', 700);
  const cores = paletaPersonagem(C);
  const sw = Math.min(110, (hw - 10) / Math.max(1, cores.length));
  cores.forEach(([nome, cor], i) => {
    const x = hx + i * sw;
    body += `<rect x="${n(x)}" y="${py}" width="${n(sw - 8)}" height="60" rx="8" fill="${cor}" stroke="#2b211c" stroke-width="2"/>` + rotulo(x + (sw - 8) / 2, py + 36, cor, 11, luminance(cor) > 0.35 ? '#2b211c' : '#f4f3ee', 'middle', 500) + rotulo(x + (sw - 8) / 2, py + 80, nome, 11, '#5a554a', 'middle', 500);
  });
  // notas de consistência
  const ny = py + 110;
  // notas quebradas em linhas para caber na coluna da esquerda
  let ly = ey + ew + 70;
  const nota = (titulo, itens, cor) => {
    if (!itens.length) return;
    for (const linha of quebrar(`${titulo}: ${itens.join(' · ')}`, 120)) { body += rotulo(M, ly, linha, 15, cor, 'start', 500); ly += 24; }
    ly += 8;
  };
  nota('Permanentes', C.permanentes ?? [], '#3a352c');
  nota('Modificáveis', C.modificaveis ?? [], '#3a352c');
  nota('Desconhecidas', C.desconhecidas ?? [], '#6a5a3a');
  nota('Propostas provisórias', Object.entries(C.fontes ?? {}).filter(([, v]) => v === 'proposta').map(([k2]) => k2), '#9a4a2a');
  void ny;
  return { svg: svgDoc({ width: W, height: H, defs, body, title: `Ficha — ${C.nome ?? C.id}`, fundo: '#ecebe4' }), avisos };
}

function quebrar(txt, max) {
  const out = [];
  let atual = '';
  for (const p of txt.split(' ')) {
    if ((atual + ' ' + p).trim().length > max) { out.push(atual.trim()); atual = p; } else atual += ' ' + p;
  }
  if (atual.trim()) out.push(atual.trim());
  return out;
}

// "em pé" segura o item da mão direita; sem item, usa o repouso neutro
export function poseRepouso(C, lib) {
  return (C.equipamento ?? []).some((e) => e.encaixe === 'mao-R') ? lib.poses['em-pe'] : null;
}

export function paletaPersonagem(C) {
  const out = [];
  const p = C.paleta ?? {}, r = C.roupa ?? {};
  if (p.pele) out.push(['pele', p.pele]);
  if (C.cabelo?.cor) out.push(['cabelo', C.cabelo.cor]);
  if (C.barba?.cor && C.barba.estilo !== 'nenhuma') out.push(['barba', C.barba.cor]);
  if (p.olhos) out.push(['olhos', p.olhos]);
  for (const [k, v] of Object.entries(r)) if (v?.cor) out.push([k, v.cor]);
  for (const a of C.armadura ?? []) out.push([a.tipo, a.cor]);
  if (p.magia) out.push(['magia', p.magia]);
  const seen = new Set();
  return out.filter(([, c]) => (seen.has(c) ? false : seen.add(c)));
}

// Figura de referência neutra para comparação de altura (humano 175 cm).
export const REFERENCIA = {
  id: 'referencia-175', nome: 'Referência humana 175 cm', especie: 'humano', alturaCm: 175,
  paleta: { pele: '#9a9a9a' }, cabelo: { estilo: 'careca' }, roupa: {},
};

export { mix };

/**
 * Ficha de criatura: vistas laterais, poses, escala ao lado de um humano de 175 cm,
 * paleta e traços de regra que afetam o visual.
 */
export function fichaCriatura(Cr, lib, { estilo, poses = [] } = {}) {
  const W = 1900, H = 1180, M = 32;
  let defs = '', body = '';
  const avisos = [];
  const add = (c) => { defs += c.defs; body += c.svg; avisos.push(...c.avisos); return c; };
  const amp = Cr.ampliacaoFicha ?? 1;
  const reg = Cr.regras ?? {};
  body += rotulo(M, 50, `${Cr.nome} · ${reg.tipo ?? ''} ${reg.tamanho ?? ''} · ND ${reg.nd ?? '?'} · v${Cr.versao ?? '?'} · ${Cr.aprovacao ?? 'rascunho'}`, 28, '#2b211c', 'start', 700);
  const pre = { aracnideo: 'a-', dragao: 'd-' }[Cr.corpo] ?? 'q-';
  const vw = 600, vh = 420, vy = 80;
  [['lado-dir', 'Lateral direita'], ['lado-esq', 'Lateral esquerda']].forEach(([v, t], i) => {
    const x = M + i * (vw + 16);
    body += `<rect x="${x}" y="${vy}" width="${vw}" height="${vh}" rx="12" fill="#dfe0d6"/>`;
    add(celula(Cr, { estilo, vista: v, pose: lib.poses[pre + 'parado'], ampliacao: amp }, x, vy, vw, vh, 'criatura'));
    body += rotulo(x + vw / 2, vy + vh + 26, t + (amp > 1 ? ` (ampliada ${amp}×)` : ''), 18);
  });
  // escala
  const ex = M + 2 * (vw + 16), ew = W - ex - M;
  body += rotulo(ex, vy - 8, 'Escala (humano de 1,75 m)', 18, '#2b211c', 'start', 700);
  body += `<rect x="${ex}" y="${vy}" width="${ew}" height="${vh}" rx="12" fill="#f4f3ee"/>`;
  const Ah = anatomia(REFERENCIA);
  const ctxTmp = celula(Cr, { estilo, vista: 'lado-dir' }, 0, 0, 1, 1, 'criatura');
  const Tc = Math.max(Ah.total, ctxTmp.anat.total) * 1.12;
  const cam = (w) => ({ x: -w / 2, y: -Tc, w, h: Tc * 1.04 });
  const k = (vh - 20) / (Tc * 1.04);
  const larH = Ah.total * 0.62, larC = Math.max(ctxTmp.anat.comprimento ?? 0, ctxTmp.anat.total) * 1.5;
  add(celula(REFERENCIA, { estilo, silhueta: 0.3, sombraChao: false }, ex + 20, vy + 10, larH * k, vh - 20, cam(larH)));
  add(celula(Cr, { estilo, vista: 'lado-dir' }, ex + 20 + larH * k, vy + 10, Math.min(ew - 40 - larH * k, larC * k), vh - 20, cam(Math.min(ew - 40 - larH * k, larC * k) / k)));
  // poses
  const py = vy + vh + 60, pw = (W - 2 * M) / Math.max(1, poses.length);
  body += rotulo(M, py - 10, 'Poses', 20, '#2b211c', 'start', 700);
  poses.forEach((p, i) => {
    const x = M + i * pw;
    body += `<rect x="${n(x + 6)}" y="${py}" width="${n(pw - 12)}" height="300" rx="10" fill="#dfe0d6"/>`;
    add(celula(Cr, { estilo, vista: 'lado-dir', pose: lib.poses[p], ampliacao: amp }, x + 6, py, pw - 12, 300, 'criatura'));
    body += rotulo(x + pw / 2, py + 324, lib.poses[p]?.nome ?? p, 16);
  });
  // paleta + regras
  const ry = py + 370;
  body += rotulo(M, ry, 'Paleta', 18, '#2b211c', 'start', 700);
  const cores = Object.entries(Cr.paleta ?? {});
  cores.forEach(([nome, cor], i) => {
    const x = M + i * 96;
    body += `<rect x="${x}" y="${ry + 12}" width="88" height="46" rx="8" fill="${cor}" stroke="#2b211c" stroke-width="2"/>` + rotulo(x + 44, ry + 40, cor, 11, luminance(cor) > 0.35 ? '#2b211c' : '#f4f3ee', 'middle', 500) + rotulo(x + 44, ry + 76, nome, 11, '#5a554a', 'middle', 500);
  });
  const rx0 = M + Math.max(6, cores.length) * 96 + 30;
  body += rotulo(rx0, ry, reg.fonte?.startsWith('Criação própria') ? 'Regras visuais (proposta)' : 'Do livro (afeta o visual)', 18, '#2b211c', 'start', 700);
  const linhas = [`Deslocamento: ${reg.deslocamento ?? '—'}`, ...(reg.tracosVisuais ?? [])];
  if (Cr.sugestao) linhas.push(`Sugestão: ${Cr.sugestao}`);
  linhas.forEach((l, i) => { body += rotulo(rx0, ry + 28 + i * 22, '• ' + l, 15, '#3a352c', 'start', 500); });
  return { svg: svgDoc({ width: W, height: H, defs, body, title: `Ficha — ${Cr.nome}`, fundo: '#ecebe4' }), avisos };
}
