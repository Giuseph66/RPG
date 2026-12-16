// Cenários em 8 camadas (pensadas para parallax futuro):
// 1 fundo distante · 2 fundo intermediário · 3 elementos arquitetônicos/terreno ·
// 4 plano de personagens (preenchido pelo compositor) · 5 objetos de interação ·
// 6 primeiro plano · 7 iluminação · 8 efeitos atmosféricos.
// Os cenários têm mais detalhe que os personagens, mas com o mesmo contorno escuro.
import { rng, mix, n, ell, rr } from './util.mjs';

export const LUZES = {
  dia: { ceu: ['#9cc0d2', '#d4e2dc', '#e8ecdc'], ambiente: null, sol: { x: 0.82, y: 0.14, r: 0.05, cor: '#fff6da' }, distante: '#a9bcb6', medio: '#86a08d', terreno: '#8d8b62', terrenoS: '#6f6f4e', folha: '#5f7f4a', folhaS: '#465f38', tronco: '#6b4e36', pedra: '#8f9389', raios: 0.06, nevoa: '#eef2ea' },
  crepusculo: { ceu: ['#4f4b7a', '#c98f7a', '#f2c38d'], ambiente: { cor: '#6a5a8a', op: 0.22 }, sol: { x: 0.2, y: 0.46, r: 0.06, cor: '#ffe2a6' }, distante: '#9a8fa6', medio: '#6f6b80', terreno: '#6d6450', terrenoS: '#4e4a43', folha: '#4f5f45', folhaS: '#363f36', tronco: '#4e3a30', pedra: '#7b7686', raios: 0.08, nevoa: '#e9c9b0' },
  noite: { ceu: ['#0d1430', '#1e2c52', '#34466e'], ambiente: { cor: '#28306a', op: 0.5 }, lua: { x: 0.78, y: 0.12, r: 0.04, cor: '#eef0ff' }, distante: '#2c3a5c', medio: '#22304a', terreno: '#3a4048', terrenoS: '#2a2e36', folha: '#2f4040', folhaS: '#1f2c30', tronco: '#2e2a30', pedra: '#4e5464', raios: 0, nevoa: '#8fa0c8' },
  tocha: { ceu: ['#1a1420', '#2a2030', '#3a2c38'], ambiente: { cor: '#3a2840', op: 0.42 }, distante: '#2a2230', medio: '#3a2e34', terreno: '#5a4a3e', terrenoS: '#3e3230', folha: '#3a4a36', folhaS: '#28322a', tronco: '#4e3a2e', pedra: '#6a6470', raios: 0, nevoa: '#c99a7a' },
  magica: { ceu: ['#140f2e', '#2c1f52', '#4a3a7a'], ambiente: { cor: '#2a1f5a', op: 0.42 }, distante: '#3a3468', medio: '#2c2a52', terreno: '#3e3c56', terrenoS: '#2c2a40', folha: '#2f3e5a', folhaS: '#202a44', tronco: '#2e2a40', pedra: '#5a5a7a', raios: 0, nevoa: '#a8b8ff' },
};

const L = (u) => 2.6 * u; // contorno de cenário

function pinheiro(x, y, s, c, cs, linha, u) {
  const p = `M${n(x)},${n(y - 120 * s)} L${n(x + 30 * s)},${n(y - 70 * s)} L${n(x + 16 * s)},${n(y - 70 * s)} L${n(x + 40 * s)},${n(y - 28 * s)} L${n(x + 22 * s)},${n(y - 28 * s)} L${n(x + 46 * s)},${n(y)} L${n(x - 46 * s)},${n(y)} L${n(x - 22 * s)},${n(y - 28 * s)} L${n(x - 40 * s)},${n(y - 28 * s)} L${n(x - 16 * s)},${n(y - 70 * s)} L${n(x - 30 * s)},${n(y - 70 * s)} Z`;
  return `<path d="${p}" fill="${c}"${linha ? ` stroke="${linha}" stroke-width="${n(L(u) * 0.8)}" stroke-linejoin="round"` : ''}/>`
    + (cs ? `<path d="M${n(x)},${n(y - 120 * s)} L${n(x + 30 * s)},${n(y - 70 * s)} L${n(x + 16 * s)},${n(y - 70 * s)} L${n(x + 40 * s)},${n(y - 28 * s)} L${n(x + 22 * s)},${n(y - 28 * s)} L${n(x + 46 * s)},${n(y)} L${n(x + 4 * s)},${n(y)} Z" fill="${cs}" opacity=".55"/>` : '');
}

function copa(x, y, r, c, cs, linha, u, seed) {
  const R = rng(seed);
  const bolhas = [[0, 0, 1], [-0.7, 0.25, 0.7], [0.72, 0.2, 0.72], [-0.35, -0.5, 0.68], [0.4, -0.45, 0.66], [0, 0.45, 0.7]];
  let base = '', sombra = '', luz = '';
  for (const [bx, by, br] of bolhas) {
    const rr2 = r * br * (0.9 + R() * 0.2);
    base += `<circle cx="${n(x + bx * r)}" cy="${n(y + by * r)}" r="${n(rr2)}"/>`;
    sombra += `<circle cx="${n(x + bx * r + rr2 * 0.25)}" cy="${n(y + by * r + rr2 * 0.3)}" r="${n(rr2 * 0.8)}"/>`;
    luz += `<circle cx="${n(x + bx * r - rr2 * 0.3)}" cy="${n(y + by * r - rr2 * 0.35)}" r="${n(rr2 * 0.42)}"/>`;
  }
  return `<g stroke="${linha}" stroke-width="${n(L(u) * 2)}" fill="${linha}">${base}</g><g fill="${c}">${base}</g><g fill="${cs}" opacity=".7">${sombra}</g><g fill="${mix(c, '#ffffff', 0.18)}" opacity=".5">${luz}</g>`;
}

function arvore(x, y, h, pal, linha, u, seed, det) {
  const w = h * 0.07;
  let g = `<path d="M${n(x - w)},${n(y)} C${n(x - w * 0.7)},${n(y - h * 0.3)} ${n(x - w * 0.6)},${n(y - h * 0.6)} ${n(x - w * 0.4)},${n(y - h * 0.8)} L${n(x + w * 0.4)},${n(y - h * 0.8)} C${n(x + w * 0.6)},${n(y - h * 0.6)} ${n(x + w * 0.7)},${n(y - h * 0.3)} ${n(x + w)},${n(y)} C${n(x + w * 1.6)},${n(y + w * 0.3)} ${n(x - w * 1.6)},${n(y + w * 0.3)} ${n(x - w)},${n(y)} Z" fill="${pal.tronco}" stroke="${linha}" stroke-width="${n(L(u))}" stroke-linejoin="round"/>`;
  g += `<path d="M${n(x + w * 0.2)},${n(y)} C${n(x + w * 0.4)},${n(y - h * 0.3)} ${n(x + w * 0.3)},${n(y - h * 0.6)} ${n(x + w * 0.2)},${n(y - h * 0.8)} L${n(x + w * 0.4)},${n(y - h * 0.8)} C${n(x + w * 0.6)},${n(y - h * 0.6)} ${n(x + w * 0.7)},${n(y - h * 0.3)} ${n(x + w)},${n(y)} Z" fill="#000" opacity=".2"/>`;
  if (det >= 1) g += `<path d="M${n(x - w * 0.3)},${n(y - h * 0.15)} C${n(x - w * 0.2)},${n(y - h * 0.3)} ${n(x - w * 0.4)},${n(y - h * 0.45)} ${n(x - w * 0.25)},${n(y - h * 0.6)}" fill="none" stroke="${linha}" stroke-width="${n(L(u) * 0.5)}" opacity=".5"/>`;
  g += copa(x, y - h * 0.82, h * 0.26, pal.folha, pal.folhaS, linha, u, seed);
  return g;
}

function rocha(x, y, s, pal, linha, u) {
  return `<g transform="translate(${n(x)},${n(y)}) scale(${n(s)})"><path d="M-30,0 L-24,-22 L-6,-32 L16,-26 L30,-8 L28,0 Z" fill="${pal.pedra}" stroke="${linha}" stroke-width="${n(L(u) / s)}" stroke-linejoin="round"/><path d="M-6,-32 L-2,-12 L-24,-22 M-2,-12 L16,-26 M-2,-12 L28,0" fill="none" stroke="${linha}" stroke-width="${n(L(u) * 0.5 / s)}" opacity=".55"/><path d="M-24,-22 L-6,-32 L-2,-12 Z" fill="#fff" opacity=".18"/><path d="M-2,-12 L28,0 L30,-8 L16,-26 Z" fill="#000" opacity=".18"/></g>`;
}

function tufo(x, y, s, c, linha, u) {
  return `<path d="M${n(x - 8 * s)},${n(y)} L${n(x - 4 * s)},${n(y - 12 * s)} L${n(x - 1 * s)},${n(y)} L${n(x + 2 * s)},${n(y - 15 * s)} L${n(x + 5 * s)},${n(y)} L${n(x + 9 * s)},${n(y - 10 * s)} L${n(x + 11 * s)},${n(y)} Z" fill="${c}" stroke="${linha}" stroke-width="${n(L(u) * 0.5)}" stroke-linejoin="round"/>`;
}

function samambaia(x, y, s, flip, c, cs, linha, u) {
  let g = `<g transform="translate(${n(x)},${n(y)}) scale(${n(flip * s)},${n(s)})">`;
  for (let i = 0; i < 5; i++) {
    const a = -70 + i * 22;
    g += `<g transform="rotate(${a})"><path d="M0,0 C20,-60 30,-140 10,-200 C-10,-140 -20,-60 0,0 Z" fill="${i % 2 ? c : cs}" stroke="${linha}" stroke-width="${n(L(u) / s)}"/></g>`;
  }
  return g + '</g>';
}

// ------------------------------------------------------------------ floresta
function floresta(W, H, pal, cfg, u, linha, det) {
  const hz = cfg.horizonte;
  const R = rng(cfg.seed ?? 7);
  const c = {};
  c[1] = `<path d="M0,${n(hz - 0.12 * H)} C${n(W * 0.2)},${n(hz - 0.2 * H)} ${n(W * 0.35)},${n(hz - 0.1 * H)} ${n(W * 0.5)},${n(hz - 0.16 * H)} C${n(W * 0.7)},${n(hz - 0.22 * H)} ${n(W * 0.85)},${n(hz - 0.1 * H)} ${n(W)},${n(hz - 0.14 * H)} L${n(W)},${n(hz + 40 * u)} L0,${n(hz + 40 * u)} Z" fill="${mix(pal.distante, pal.ceu[2], 0.35)}"/>`
    + `<path d="M0,${n(hz - 0.05 * H)} C${n(W * 0.25)},${n(hz - 0.1 * H)} ${n(W * 0.5)},${n(hz - 0.04 * H)} ${n(W * 0.7)},${n(hz - 0.08 * H)} C${n(W * 0.85)},${n(hz - 0.1 * H)} ${n(W * 0.95)},${n(hz - 0.05 * H)} ${n(W)},${n(hz - 0.06 * H)} L${n(W)},${n(hz + 40 * u)} L0,${n(hz + 40 * u)} Z" fill="${pal.distante}"/>`;
  let mid = '';
  const nPin = Math.round(W / (60 * u));
  for (let i = 0; i < nPin; i++) {
    const x = (i + R() * 0.8) * (W / nPin), s = (0.55 + R() * 0.5) * u;
    mid += pinheiro(x, hz + 10 * u, s, pal.medio, null, null, u);
  }
  c[2] = `<g opacity=".95">${mid}</g>`;
  // terreno + trilha + árvores de moldura
  let t = `<path d="M0,${n(hz)} C${n(W * 0.3)},${n(hz - 18 * u)} ${n(W * 0.6)},${n(hz + 10 * u)} ${n(W)},${n(hz - 6 * u)} L${n(W)},${n(H)} L0,${n(H)} Z" fill="${pal.terreno}" stroke="${linha}" stroke-width="${n(L(u))}"/>`;
  t += `<path d="M${n(W * 0.18)},${n(H)} C${n(W * 0.32)},${n(H * 0.82)} ${n(W * 0.44)},${n(hz + (H - hz) * 0.25)} ${n(W * 0.48)},${n(hz + 4 * u)} L${n(W * 0.54)},${n(hz + 4 * u)} C${n(W * 0.56)},${n(hz + (H - hz) * 0.3)} ${n(W * 0.68)},${n(H * 0.84)} ${n(W * 0.9)},${n(H)} Z" fill="${mix(pal.terreno, '#e8dcbc', 0.28)}"/>`;
  if (det >= 1) for (let i = 0; i < 26; i++) {
    const f = R(); const y = hz + (H - hz) * (0.15 + f * 0.85); const half = (0.03 + f * 0.2) * W;
    const x = W * 0.5 + (R() - 0.5) * half * 1.4; const w = (6 + f * 26) * u;
    t += `<path d="M${n(x - w)},${n(y)} L${n(x + w)},${n(y - w * 0.12)}" stroke="${pal.terrenoS}" stroke-width="${n(L(u) * 0.6)}" stroke-linecap="round" opacity=".7"/>`;
  }
  t += arvore(W * 0.08, hz + (H - hz) * 0.22, H * 0.62, pal, linha, u, 3, det) + arvore(W * 0.94, hz + (H - hz) * 0.12, H * 0.55, pal, linha, u, 5, det);
  c[3] = t;
  let o = rocha(W * 0.8, hz + (H - hz) * 0.62, 2.2 * u, pal, linha, u) + rocha(W * 0.14, hz + (H - hz) * 0.78, 1.6 * u, pal, linha, u) + rocha(W * 0.66, hz + (H - hz) * 0.22, 0.9 * u, pal, linha, u);
  o += `<g><path d="M${n(W * 0.3)},${n(hz + (H - hz) * 0.4)} l${n(70 * u)},0 l${n(8 * u)},${n(-26 * u)} l${n(-86 * u)},0 Z" fill="${pal.tronco}" stroke="${linha}" stroke-width="${n(L(u))}" stroke-linejoin="round"/><ellipse cx="${n(W * 0.3 - 4 * u)}" cy="${n(hz + (H - hz) * 0.4 - 13 * u)}" rx="${n(9 * u)}" ry="${n(13 * u)}" fill="${mix(pal.tronco, '#e8c8a0', 0.4)}" stroke="${linha}" stroke-width="${n(L(u) * 0.8)}"/></g>`;
  for (let i = 0; i < 18; i++) o += tufo(R() * W, hz + (H - hz) * (0.1 + R() * 0.9), (1.4 + R() * 1.4) * u, pal.folha, linha, u);
  c[5] = o;
  c[6] = samambaia(-10 * u, H + 10 * u, 1.3 * u, 1, pal.folha, pal.folhaS, linha, u) + samambaia(W + 10 * u, H + 20 * u, 1.1 * u, -1, pal.folha, pal.folhaS, linha, u)
    + `<g opacity=".92">${copa(W * 0.02, H * 0.02, H * 0.09, mix(pal.folha, '#000000', 0.35), mix(pal.folhaS, '#000000', 0.4), linha, u, 11)}</g>`;
  return c;
}

// ------------------------------------------------------------------ taverna
function taverna(W, H, pal, cfg, u, linha, det) {
  const hz = cfg.horizonte;
  const madeira = '#6e4a32', madeiraS = '#523624', pedra = '#7a7068';
  const c = {};
  let parede = `<rect width="${W}" height="${n(hz)}" fill="${madeira}"/>`;
  const tabuas = Math.round(W / (90 * u));
  for (let i = 1; i < tabuas; i++) parede += `<path d="M${n((i * W) / tabuas)},0 L${n((i * W) / tabuas)},${n(hz * 0.7)}" stroke="${madeiraS}" stroke-width="${n(L(u) * 1.2)}"/>`;
  // rodapé de pedra
  const R = rng(cfg.seed ?? 3);
  parede += `<rect y="${n(hz * 0.7)}" width="${W}" height="${n(hz * 0.3)}" fill="${pedra}"/>`;
  for (let row = 0; row < 3; row++) for (let i = -1; i < W / (80 * u) + 1; i++) {
    const x = i * 80 * u + (row % 2) * 40 * u, y = hz * 0.7 + row * hz * 0.1;
    parede += `<rect x="${n(x + 3 * u)}" y="${n(y + 3 * u)}" width="${n(74 * u)}" height="${n(hz * 0.1 - 6 * u)}" rx="${n(6 * u)}" fill="${mix(pedra, R() > 0.5 ? '#ffffff' : '#000000', R() * 0.12)}" stroke="${linha}" stroke-width="${n(L(u) * 0.8)}"/>`;
  }
  c[1] = parede;
  // janela com noite
  const jx = W * 0.62, jy = hz * 0.16, jw = W * 0.2, jh = hz * 0.3;
  c[2] = `<rect x="${n(jx)}" y="${n(jy)}" width="${n(jw)}" height="${n(jh)}" fill="#22305a" stroke="${linha}" stroke-width="${n(L(u) * 1.5)}"/><circle cx="${n(jx + jw * 0.7)}" cy="${n(jy + jh * 0.3)}" r="${n(jw * 0.1)}" fill="#eef0ff"/><path d="M${n(jx + jw / 2)},${n(jy)} L${n(jx + jw / 2)},${n(jy + jh)} M${n(jx)},${n(jy + jh / 2)} L${n(jx + jw)},${n(jy + jh / 2)}" stroke="${madeiraS}" stroke-width="${n(10 * u)}"/><rect x="${n(jx - 10 * u)}" y="${n(jy + jh)}" width="${n(jw + 20 * u)}" height="${n(16 * u)}" fill="${madeira}" stroke="${linha}" stroke-width="${n(L(u))}"/>`;
  // prateleira com garrafas + lareira
  let a = `<rect x="${n(W * 0.08)}" y="${n(hz * 0.36)}" width="${n(W * 0.38)}" height="${n(14 * u)}" fill="${madeiraS}" stroke="${linha}" stroke-width="${n(L(u))}"/>`;
  const garrafas = ['#3f6a4a', '#7a3a3a', '#c79a45', '#3a4f7a', '#6a4a7a'];
  for (let i = 0; i < 7; i++) {
    const x = W * 0.1 + i * W * 0.05, gh = (40 + R() * 30) * u, cor = garrafas[i % garrafas.length];
    a += `<path d="M${n(x)},${n(hz * 0.36)} L${n(x)},${n(hz * 0.36 - gh * 0.6)} Q${n(x)},${n(hz * 0.36 - gh * 0.75)} ${n(x + 6 * u)},${n(hz * 0.36 - gh * 0.8)} L${n(x + 6 * u)},${n(hz * 0.36 - gh)} L${n(x + 12 * u)},${n(hz * 0.36 - gh)} L${n(x + 12 * u)},${n(hz * 0.36 - gh * 0.8)} Q${n(x + 18 * u)},${n(hz * 0.36 - gh * 0.75)} ${n(x + 18 * u)},${n(hz * 0.36 - gh * 0.6)} L${n(x + 18 * u)},${n(hz * 0.36)} Z" fill="${cor}" stroke="${linha}" stroke-width="${n(L(u) * 0.8)}"/><rect x="${n(x + 3 * u)}" y="${n(hz * 0.36 - gh * 0.5)}" width="${n(3 * u)}" height="${n(gh * 0.3)}" fill="#fff" opacity=".4"/>`;
  }
  const fx = W * 0.06, fw = W * 0.34, fy = hz * 0.5;
  a += `<path d="M${n(fx)},${n(hz)} L${n(fx)},${n(fy)} L${n(fx + fw)},${n(fy)} L${n(fx + fw)},${n(hz)} Z" fill="${pedra}" stroke="${linha}" stroke-width="${n(L(u) * 1.2)}"/><path d="M${n(fx + fw * 0.18)},${n(hz)} L${n(fx + fw * 0.18)},${n(fy + (hz - fy) * 0.35)} Q${n(fx + fw / 2)},${n(fy + (hz - fy) * 0.05)} ${n(fx + fw * 0.82)},${n(fy + (hz - fy) * 0.35)} L${n(fx + fw * 0.82)},${n(hz)} Z" fill="#1c1418" stroke="${linha}" stroke-width="${n(L(u))}"/>`;
  a += fogo(fx + fw / 2, hz - 4 * u, 1.3 * u, linha, u);
  // chão de tábuas em perspectiva
  let chao = `<rect y="${n(hz)}" width="${W}" height="${n(H - hz)}" fill="#7a5a3e"/>`;
  for (let i = -6; i <= 6; i++) chao += `<path d="M${n(W / 2 + i * W * 0.06)},${n(hz)} L${n(W / 2 + i * W * 0.28)},${n(H)}" stroke="#5e4330" stroke-width="${n(L(u) * 0.9)}"/>`;
  for (let j = 1; j < 6; j++) { const y = hz + (H - hz) * (j / 6) ** 1.6; chao += `<path d="M0,${n(y)} L${n(W)},${n(y)}" stroke="#5e4330" stroke-width="${n(L(u) * 0.5)}" opacity=".6"/>`; }
  c[3] = a + chao + `<path d="M0,${n(hz)} L${n(W)},${n(hz)}" stroke="${linha}" stroke-width="${n(L(u) * 1.5)}"/>`;
  // mesa e banquinhos
  const mx = W * 0.7, my = hz + (H - hz) * 0.42;
  let m = `<rect x="${n(mx - 150 * u)}" y="${n(my - 70 * u)}" width="${n(18 * u)}" height="${n(80 * u)}" fill="${madeiraS}" stroke="${linha}" stroke-width="${n(L(u))}"/><rect x="${n(mx + 132 * u)}" y="${n(my - 70 * u)}" width="${n(18 * u)}" height="${n(80 * u)}" fill="${madeiraS}" stroke="${linha}" stroke-width="${n(L(u))}"/>`;
  m += `<path d="M${n(mx - 175 * u)},${n(my - 70 * u)} L${n(mx + 175 * u)},${n(my - 70 * u)} L${n(mx + 160 * u)},${n(my - 100 * u)} L${n(mx - 160 * u)},${n(my - 100 * u)} Z" fill="${madeira}" stroke="${linha}" stroke-width="${n(L(u))}" stroke-linejoin="round"/>`;
  for (const dx of [-60, 40]) m += `<path d="M${n(mx + dx * u)},${n(my - 96 * u)} L${n(mx + dx * u)},${n(my - 136 * u)} L${n(mx + (dx + 30) * u)},${n(my - 136 * u)} L${n(mx + (dx + 30) * u)},${n(my - 96 * u)} Z" fill="#c9a46a" stroke="${linha}" stroke-width="${n(L(u) * 0.9)}"/><rect x="${n(mx + dx * u)}" y="${n(my - 140 * u)}" width="${n(30 * u)}" height="${n(10 * u)}" fill="#f2ead8" stroke="${linha}" stroke-width="${n(L(u) * 0.7)}"/>`;
  m += `<g><ellipse cx="${n(W * 0.12)}" cy="${n(hz + (H - hz) * 0.6)}" rx="${n(60 * u)}" ry="${n(18 * u)}" fill="${madeira}" stroke="${linha}" stroke-width="${n(L(u))}"/><path d="M${n(W * 0.12 - 60 * u)},${n(hz + (H - hz) * 0.6)} L${n(W * 0.12 - 56 * u)},${n(hz + (H - hz) * 0.6 + 120 * u)} L${n(W * 0.12 + 56 * u)},${n(hz + (H - hz) * 0.6 + 120 * u)} L${n(W * 0.12 + 60 * u)},${n(hz + (H - hz) * 0.6)}" fill="${madeiraS}" stroke="${linha}" stroke-width="${n(L(u))}"/><path d="M${n(W * 0.12 - 59 * u)},${n(hz + (H - hz) * 0.6 + 40 * u)} L${n(W * 0.12 + 59 * u)},${n(hz + (H - hz) * 0.6 + 40 * u)} M${n(W * 0.12 - 58 * u)},${n(hz + (H - hz) * 0.6 + 90 * u)} L${n(W * 0.12 + 58 * u)},${n(hz + (H - hz) * 0.6 + 90 * u)}" stroke="#8d969c" stroke-width="${n(8 * u)}"/></g>`;
  c[5] = m;
  c[6] = `<rect x="${n(W - 60 * u)}" y="0" width="${n(60 * u)}" height="${H}" fill="${mix(madeiraS, '#000000', 0.45)}" stroke="${linha}" stroke-width="${n(L(u))}"/><rect x="0" y="0" width="${W}" height="${n(40 * u)}" fill="${mix(madeiraS, '#000000', 0.4)}"/>`;
  c.fontes = [{ x: fx + fw / 2, y: hz - 40 * u, r: 520 * u, cor: '#ffb560' }];
  return c;
}

function fogo(x, y, s, linha, u) {
  return `<g transform="translate(${n(x)},${n(y)}) scale(${n(s)})"><path d="M-40,0 C-46,-30 -20,-50 -14,-80 C-4,-56 6,-60 4,-96 C24,-70 40,-50 36,-20 C40,-30 46,-34 48,-40 C56,-20 50,0 40,0 Z" fill="#f08a3a" stroke="${linha}" stroke-width="${n(2.4 / s)}"/><path d="M-22,0 C-26,-20 -8,-34 -4,-54 C8,-36 22,-30 20,0 Z" fill="#ffd166"/><rect x="-50" y="-4" width="100" height="10" rx="5" fill="#5a3a2a" stroke="${linha}" stroke-width="${n(2.4 / s)}"/></g>`;
}

// ------------------------------------------------------------------ masmorra
function masmorra(W, H, pal, cfg, u, linha, det) {
  const hz = cfg.horizonte;
  const R = rng(cfg.seed ?? 9);
  const pedra = '#5e5a66';
  const c = {};
  let p = `<rect width="${W}" height="${n(hz)}" fill="${mix(pedra, '#000000', 0.2)}"/>`;
  const bh = 70 * u;
  for (let row = 0; row * bh < hz; row++) for (let i = -1; i < W / (120 * u) + 1; i++) {
    const x = i * 120 * u + (row % 2) * 60 * u;
    p += `<rect x="${n(x + 3 * u)}" y="${n(row * bh + 3 * u)}" width="${n(114 * u)}" height="${n(bh - 6 * u)}" rx="${n(8 * u)}" fill="${mix(pedra, R() > 0.5 ? '#ffffff' : '#000000', R() * 0.14)}" stroke="${linha}" stroke-width="${n(L(u) * 0.8)}"/>`;
  }
  c[1] = p;
  const ax = W / 2, aw = W * 0.32, ay = hz * 0.28;
  c[2] = `<path d="M${n(ax - aw / 2)},${n(hz)} L${n(ax - aw / 2)},${n(ay + aw / 2)} A${n(aw / 2)},${n(aw / 2)} 0 0 1 ${n(ax + aw / 2)},${n(ay + aw / 2)} L${n(ax + aw / 2)},${n(hz)} Z" fill="#0c0a12" stroke="${linha}" stroke-width="${n(L(u) * 1.6)}"/>`;
  let a = '';
  for (const x of [W * 0.12, W * 0.88]) a += `<rect x="${n(x - 50 * u)}" y="0" width="${n(100 * u)}" height="${n(hz)}" fill="${mix(pedra, '#ffffff', 0.06)}" stroke="${linha}" stroke-width="${n(L(u) * 1.2)}"/><rect x="${n(x - 62 * u)}" y="${n(hz - 40 * u)}" width="${n(124 * u)}" height="${n(40 * u)}" fill="${pedra}" stroke="${linha}" stroke-width="${n(L(u))}"/>`;
  for (const x of [W * 0.3, W * 0.7]) a += `<rect x="${n(x - 8 * u)}" y="${n(hz * 0.42)}" width="${n(16 * u)}" height="${n(60 * u)}" fill="#3a2e2a" stroke="${linha}" stroke-width="${n(L(u))}"/>` + fogo(x, hz * 0.42, 0.45 * u, linha, u);
  let chao = `<rect y="${n(hz)}" width="${W}" height="${n(H - hz)}" fill="${mix(pedra, '#000000', 0.1)}"/>`;
  for (let i = -8; i <= 8; i++) chao += `<path d="M${n(W / 2 + i * W * 0.07)},${n(hz)} L${n(W / 2 + i * W * 0.3)},${n(H)}" stroke="${linha}" stroke-width="${n(L(u) * 0.8)}" opacity=".7"/>`;
  for (let j = 1; j < 7; j++) { const y = hz + (H - hz) * (j / 7) ** 1.5; chao += `<path d="M0,${n(y)} L${n(W)},${n(y)}" stroke="${linha}" stroke-width="${n(L(u) * 0.7)}" opacity=".6"/>`; }
  c[3] = a + chao;
  let o = '';
  for (let i = 0; i < 10; i++) o += rocha(R() * W, hz + (H - hz) * (0.3 + R() * 0.7), (0.4 + R() * 0.5) * u, { ...pal, pedra }, linha, u);
  c[5] = o;
  c[6] = `<path d="M0,${n(H)} L0,${n(H - 140 * u)} L${n(80 * u)},${n(H - 90 * u)} L${n(160 * u)},${n(H - 120 * u)} L${n(220 * u)},${n(H)} Z" fill="${mix(pedra, '#000000', 0.5)}" stroke="${linha}" stroke-width="${n(L(u))}"/>`;
  c.fontes = [{ x: W * 0.3, y: hz * 0.38, r: 420 * u, cor: '#ffb560' }, { x: W * 0.7, y: hz * 0.38, r: 420 * u, cor: '#ffb560' }];
  return c;
}

const TIPOS = { floresta, taverna, masmorra };
export const TIPOS_CENARIO = Object.keys(TIPOS);

// ------------------------------------------------------------------ efeitos atmosféricos
export function efeito(tipo, W, H, u, seed = 1, opt = {}) {
  const R = rng(seed);
  let g = '';
  switch (tipo) {
    case 'nevoa': {
      const cor = opt.cor ?? '#eef2ea';
      for (let i = 0; i < 4; i++) {
        const y = H * (0.5 + i * 0.12);
        g += `<ellipse cx="${n(W * (0.2 + R() * 0.6))}" cy="${n(y)}" rx="${n(W * 0.7)}" ry="${n(H * 0.05)}" fill="${cor}" opacity="${n(0.12 + R() * 0.08)}" filter="url(#${opt.blur ?? '__blur'})"/>`;
      }
      return g;
    }
    case 'poeira': case 'vagalumes': case 'brasas': {
      const cor = tipo === 'brasas' ? '#ffb15a' : tipo === 'vagalumes' ? '#e9ff9a' : '#fff4d8';
      for (let i = 0; i < 60; i++) g += `<circle cx="${n(R() * W)}" cy="${n(R() * H)}" r="${n((1 + R() * 2.6) * u)}" fill="${cor}" opacity="${n(0.3 + R() * 0.6)}"/>`;
      return `<g style="mix-blend-mode:screen">${g}</g>`;
    }
    case 'chuva':
      for (let i = 0; i < 220; i++) { const x = R() * W, y = R() * H; g += `<path d="M${n(x)},${n(y)} l${n(-8 * u)},${n(36 * u)}" stroke="#c8d8f0" stroke-width="${n(1.6 * u)}" opacity="${n(0.25 + R() * 0.35)}"/>`; }
      return g;
    case 'neve':
      for (let i = 0; i < 160; i++) g += `<circle cx="${n(R() * W)}" cy="${n(R() * H)}" r="${n((2 + R() * 4) * u)}" fill="#ffffff" opacity="${n(0.5 + R() * 0.5)}"/>`;
      return g;
    case 'fumaca':
      for (let i = 0; i < 6; i++) g += `<circle cx="${n((opt.x ?? W / 2) + (R() - 0.5) * 80 * u)}" cy="${n((opt.y ?? H / 2) - i * 60 * u)}" r="${n((40 + i * 14) * u)}" fill="#9a94a0" opacity="${n(0.22 - i * 0.03)}" filter="url(#${opt.blur ?? '__blur'})"/>`;
      return g;
    case 'portal': {
      const x = opt.x ?? W / 2, y = opt.y ?? H * 0.6, r = (opt.r ?? 160) * u, cor = opt.cor ?? '#8a6cff';
      g += `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(r * 0.62)}" ry="${n(r)}" fill="#120c24" stroke="${cor}" stroke-width="${n(10 * u)}"/>`;
      for (let i = 1; i < 5; i++) g += `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(r * 0.62 * (1 - i * 0.17))}" ry="${n(r * (1 - i * 0.17))}" fill="none" stroke="${mix(cor, '#ffffff', i * 0.15)}" stroke-width="${n(4 * u)}" opacity=".7" stroke-dasharray="${n(30 * u)} ${n(16 * u)}"/>`;
      return `<g data-efeito="portal">${g}<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(r * 1.1)}" ry="${n(r * 1.5)}" fill="${cor}" opacity=".18" filter="url(#${opt.blur ?? '__blur'})" style="mix-blend-mode:screen"/></g>`;
    }
    case 'aura': {
      const x = opt.x ?? W / 2, y = opt.y ?? H / 2, r = (opt.r ?? 200) * u, cor = opt.cor ?? '#9fd8ff';
      return `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(r * 0.6)}" ry="${n(r)}" fill="${cor}" opacity=".35" filter="url(#${opt.blur ?? '__blur'})" style="mix-blend-mode:screen"/>`;
    }
    default: throw new Error(`efeito não implementado: ${tipo}`);
  }
}

/**
 * Gera as camadas do cenário. Retorna { defs, camadas: {1..8}, horizonte, luz, fontes }
 * cfg: { tipo, luz, horizonte (fração), seed, efeitos: [{tipo,...}], detalhe }
 */
export function cenario(cfg, W, H, prefixo = 'cen-') {
  const tipo = TIPOS[cfg.tipo];
  if (!tipo) throw new Error(`cenário não implementado: ${cfg.tipo} (disponíveis: ${TIPOS_CENARIO.join(', ')})`);
  const pal = LUZES[cfg.luz ?? 'dia'];
  if (!pal) throw new Error(`luz não implementada: ${cfg.luz}`);
  const u = Math.min(W, H) / 1080;
  const hz = H * (cfg.horizonte ?? (H > W ? 0.56 : 0.58));
  const linha = '#2b211c';
  const det = cfg.detalhe ?? 1;
  const c = tipo(W, H, pal, { ...cfg, horizonte: hz }, u, linha, det);
  const p = prefixo;
  let defs = `<linearGradient id="${p}ceu" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${pal.ceu[0]}"/><stop offset=".6" stop-color="${pal.ceu[1]}"/><stop offset="1" stop-color="${pal.ceu[2]}"/></linearGradient>`
    + `<filter id="${p}blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${n(18 * u)}"/></filter>`
    + `<radialGradient id="${p}vinheta" cx=".5" cy=".5" r=".75"><stop offset=".6" stop-color="#14122a" stop-opacity="0"/><stop offset="1" stop-color="#14122a" stop-opacity=".42"/></radialGradient>`;
  // camada 1 recebe o céu antes do conteúdo
  const ceu = cfg.tipo === 'floresta' ? `<rect width="${W}" height="${H}" fill="url(#${p}ceu)"/>` + (pal.sol ? `<circle cx="${n(pal.sol.x * W)}" cy="${n(pal.sol.y * H)}" r="${n(pal.sol.r * H)}" fill="${pal.sol.cor}"/><circle cx="${n(pal.sol.x * W)}" cy="${n(pal.sol.y * H)}" r="${n(pal.sol.r * H * 2.2)}" fill="${pal.sol.cor}" opacity=".22"/>` : '') + (pal.lua ? `<circle cx="${n(pal.lua.x * W)}" cy="${n(pal.lua.y * H)}" r="${n(pal.lua.r * H)}" fill="${pal.lua.cor}"/><circle cx="${n(pal.lua.x * W)}" cy="${n(pal.lua.y * H)}" r="${n(pal.lua.r * H * 3)}" fill="${pal.lua.cor}" opacity=".12"/>` : '') : '';
  c[1] = ceu + (c[1] ?? '');
  // camada 7: luz (ambiente multiplicado + fontes locais + raios)
  const fontes = [...(c.fontes ?? []), ...(cfg.fontes ?? []).map((f) => ({ ...f, x: f.x * W, y: f.y * H, r: (f.r ?? 400) * u }))];
  let luz = '';
  if (pal.ambiente) luz += `<rect width="${W}" height="${H}" fill="${pal.ambiente.cor}" opacity="${pal.ambiente.op}" style="mix-blend-mode:multiply"/>`;
  fontes.forEach((f, i) => {
    defs += `<radialGradient id="${p}f${i}"><stop offset="0" stop-color="${f.cor}" stop-opacity=".6"/><stop offset=".4" stop-color="${f.cor}" stop-opacity=".22"/><stop offset="1" stop-color="${f.cor}" stop-opacity="0"/></radialGradient>`;
    luz += `<circle cx="${n(f.x)}" cy="${n(f.y)}" r="${n(f.r)}" fill="url(#${p}f${i})" style="mix-blend-mode:screen"/>`;
  });
  if (pal.raios && cfg.tipo === 'floresta') {
    const sx = (pal.sol?.x ?? 0.8) * W, sy = (pal.sol?.y ?? 0.1) * H;
    for (let i = 0; i < 4; i++) luz += `<path d="M${n(sx)},${n(sy)} L${n(W * (i * 0.3 - 0.1))},${n(H)} L${n(W * (i * 0.3 + 0.05))},${n(H)} Z" fill="${pal.sol?.cor ?? '#fff'}" opacity="${pal.raios}" style="mix-blend-mode:screen"/>`;
  }
  luz += `<rect width="${W}" height="${H}" fill="url(#${p}vinheta)"/>`;
  c[7] = luz;
  // camada 8: efeitos
  c[8] = (cfg.efeitos ?? []).map((e, i) => efeito(e.tipo, W, H, u, (cfg.seed ?? 1) + i, { blur: `${p}blur`, cor: e.cor ?? (e.tipo === 'nevoa' ? pal.nevoa : undefined), ...e, x: e.x !== undefined ? e.x * W : undefined, y: e.y !== undefined ? e.y * H : undefined })).join('');
  return { defs, camadas: c, horizonte: hz, luz: pal, u, fontes };
}

export const NOMES_CAMADAS = { 1: 'fundo-distante', 2: 'fundo-intermediario', 3: 'elementos-arquitetonicos', 4: 'personagens', 5: 'objetos-interacao', 6: 'primeiro-plano', 7: 'iluminacao', 8: 'atmosfera' };
