// Desenha em Canvas 2D o SVG produzido pelo motor (subconjunto que ele emite).
// Serve à animação: a cena monta a pose, o motor devolve o SVG e isto pinta o quadro,
// sem passar pelo DOM. Mesmos paths, recortes, texturas e contornos das fichas.
import { ell, rr } from './util.mjs';

const cache = new Map();
export function caminho(d) {
  let p = cache.get(d);
  if (!p) { if (cache.size > 30000) cache.clear(); p = new Path2D(d); cache.set(d, p); }
  return p;
}

const TAG = /<(\/?)([a-zA-Z]+)((?:\s+[^\s=>]+="[^"]*")*)\s*(\/?)>/g;
const ATR = /([^\s=]+)="([^"]*)"/g;
export function compilar(svg, defs = {}) {
  const raiz = { t: 'g', a: {}, f: [] }, pilha = [raiz];
  TAG.lastIndex = 0;
  let m;
  while ((m = TAG.exec(svg))) {
    if (m[1]) { pilha.pop(); continue; }
    const a = {};
    ATR.lastIndex = 0;
    let x;
    while ((x = ATR.exec(m[3]))) a[x[1]] = x[2];
    const no = { t: m[2], a, f: [] };
    if (a.id) defs[a.id] = no;
    pilha.at(-1).f.push(no);
    if (!m[4]) pilha.push(no);
  }
  return { raiz, defs };
}

const trans = new Map();
function transformar(c, s) {
  let ops = trans.get(s);
  if (!ops) {
    ops = [...s.matchAll(/(\w+)\(([^)]*)\)/g)].map((m) => [m[1], m[2].split(/[\s,]+/).filter(Boolean).map(Number)]);
    if (trans.size > 20000) trans.clear();
    trans.set(s, ops);
  }
  for (const [k, v] of ops) {
    if (k === 'translate') c.translate(v[0], v[1] ?? 0);
    else if (k === 'scale') c.scale(v[0], v[1] ?? v[0]);
    else if (k === 'rotate') { if (v.length > 1) { c.translate(v[1], v[2]); c.rotate(v[0] * Math.PI / 180); c.translate(-v[1], -v[2]); } else c.rotate(v[0] * Math.PI / 180); } else if (k === 'matrix') c.transform(...v);
  }
}

const ladrilhos = new Map();
function padrao(c, no, defs) {
  const w = +no.a.width, h = +no.a.height, chave = JSON.stringify(no);
  let cv = ladrilhos.get(chave);
  const Q = 3; // nitidez do ladrilho em close
  if (!cv) {
    cv = new OffscreenCanvas(Math.max(1, Math.round(w * Q)), Math.max(1, Math.round(h * Q)));
    const x = cv.getContext('2d');
    x.scale(cv.width / w, cv.height / h);
    for (const f of no.f) pintar(x, f, defs, {});
    ladrilhos.set(chave, cv);
  }
  const p = c.createPattern(cv, 'repeat');
  const M = new DOMMatrix();
  const r = /rotate\(([-\d.]+)\)/.exec(no.a.patternTransform ?? '');
  if (r) M.rotateSelf(+r[1]);
  M.scaleSelf(w / cv.width, h / cv.height);
  p.setTransform(M);
  return p;
}

function tinta(c, v, defs, no) {
  const m = /^url\(#(.+)\)$/.exec(v);
  if (!m) return v;
  const d = defs[m[1]];
  if (!d) return 'transparent';
  if (d.t === 'pattern') return padrao(c, d, defs);
  const cx = +(no.a.cx ?? 0), cy = +(no.a.cy ?? 0), r = +(no.a.r ?? Math.max(+no.a.rx || 1, +no.a.ry || 1));
  const g = c.createRadialGradient(cx, cy, 0, cx, cy, r);
  for (const s of d.f) { const o = +(s.a['stop-opacity'] ?? 1), h = s.a['stop-color']; g.addColorStop(+s.a.offset, h + Math.round(o * 255).toString(16).padStart(2, '0')); }
  return g;
}

function pathDe(no, defs) {
  const a = no.a;
  switch (no.t) {
    case 'path': return caminho(a.d);
    case 'circle': return caminho(ell(+(a.cx ?? 0), +(a.cy ?? 0), +a.r));
    case 'ellipse': return caminho(ell(+(a.cx ?? 0), +(a.cy ?? 0), +a.rx, +a.ry));
    case 'rect': return caminho(rr(+(a.x ?? 0), +(a.y ?? 0), +a.width, +a.height, +(a.rx ?? 0)));
    case 'line': return caminho(`M${a.x1},${a.y1} L${a.x2},${a.y2}`);
    case 'use': return pathDe(defs[a.href.slice(1)], defs);
    default: return null;
  }
}

/** Pinta um nó compilado. her = atributos herdados dos grupos. */
export function pintar(c, no, defs, her = {}) {
  const a = no.a;
  if (no.t === 'g') {
    const h = a.fill || a['fill-rule'] || a.stroke ? { ...her, ...(a.fill && { fill: a.fill }), ...(a['fill-rule'] && { regra: a['fill-rule'] }) } : her;
    const estilo = a.style ?? '';
    const salva = a.transform || a['clip-path'] || a.opacity || estilo;
    if (salva) {
      c.save();
      if (a.transform) transformar(c, a.transform);
      if (a.opacity) c.globalAlpha *= +a.opacity;
      if (estilo.includes('screen')) c.globalCompositeOperation = 'screen';
      const cp = /url\(#(.+)\)/.exec(a['clip-path'] ?? '');
      if (cp) c.clip(pathDe(defs[cp[1]].f[0], defs), h.regra ?? 'nonzero');
    }
    for (const f of no.f) pintar(c, f, defs, h);
    if (salva) c.restore();
    return;
  }
  if (a.mask) return;
  const p = pathDe(no, defs);
  if (!p) return;
  const fill = a.fill ?? her.fill ?? '#000', stroke = a.stroke;
  const mexe = a.transform || a.opacity;
  if (mexe) { c.save(); if (a.transform) transformar(c, a.transform); if (a.opacity) c.globalAlpha *= +a.opacity; }
  const g0 = c.globalAlpha;
  if (fill !== 'none') {
    c.fillStyle = tinta(c, fill, defs, no);
    if (a['fill-opacity']) c.globalAlpha = g0 * +a['fill-opacity'];
    c.fill(p, a['fill-rule'] ?? her.regra ?? 'nonzero');
    c.globalAlpha = g0;
  }
  if (stroke && stroke !== 'none') {
    c.strokeStyle = stroke;
    c.lineWidth = +(a['stroke-width'] ?? 1);
    c.lineJoin = a['stroke-linejoin'] ?? 'miter';
    c.lineCap = a['stroke-linecap'] ?? 'butt';
    c.setLineDash(a['stroke-dasharray'] ? a['stroke-dasharray'].split(/[\s,]+/).map(Number) : []);
    c.stroke(p);
  }
  if (mexe) c.restore();
}

/** Atalho: SVG do motor + defs do Ctx -> canvas, na transformação corrente. */
export function desenharSvg(c, svg, defsSvg) {
  const { defs } = compilar(defsSvg);
  const { raiz } = compilar(svg, defs);
  pintar(c, raiz, defs, {});
}
