// Efeitos em canvas, no mesmo traço ilustrado. Tudo é função pura de t (sementes fixas),
// então qualquer quadro pode ser desenhado por qualquer trabalhador, em qualquer ordem.
import { clamp, lerp, entre, E } from '/skill/rpg-visual-studio/scripts/lib/anima.mjs';
import { rng } from '/skill/rpg-visual-studio/scripts/lib/util.mjs';
import { halo } from './cenario.mjs';
export { halo };
const TAU = Math.PI * 2, LINHA = '#1a1024';
export const h01 = (i, k = 1) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
const tela = (c, f) => { c.save(); c.globalCompositeOperation = 'screen'; f(); c.restore(); };
const poli = (c, p, fecha = true) => { c.beginPath(); p.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); if (fecha) c.closePath(); };

export function brilho(c, [x, y], r, cor, f = 1) { tela(c, () => halo(c, x, y, r, cor, clamp(f))); }

/** Estouro de impacto: estrela em quadrinhos + linhas. u = 0..1 */
export function impacto(c, [x, y], u, R, cor = '#ffe9a8', sem = 1) {
  if (u <= 0 || u >= 1) return;
  const k = E.forte(u), n = 9;
  brilho(c, [x, y], R * 1.7, cor, (1 - u) * 0.9);
  if (u < 0.5) { const p = [], v = 1 - u * 2; for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * TAU + sem, r = R * (i % 2 ? 0.32 : 0.75 + 0.45 * h01(i, sem)) * (0.5 + 0.6 * k); p.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); } c.globalAlpha = Math.min(1, v * 1.6); poli(c, p); c.fillStyle = cor; c.fill(); poli(c, p.map((q) => [lerp(x, q[0], 0.55), lerp(y, q[1], 0.55)])); c.fillStyle = '#fff'; c.fill(); }
  c.lineCap = 'round';
  for (let i = 0; i < 14; i++) { const a = h01(i, sem) * TAU, r0 = R * (0.5 + k * (0.7 + h01(i, 3))), r1 = r0 + R * 0.5 * (1 - u); c.globalAlpha = 1 - u; c.strokeStyle = i % 3 ? cor : '#fff'; c.lineWidth = R * 0.05 * (1 - u) + 1; c.beginPath(); c.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); c.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); c.stroke(); }
  c.globalAlpha = 1;
}

/** Poeira em rolos com contorno. */
export function poeira(c, [x, y], u, larg, n = 14, cor = '#8f86c4', sem = 1) {
  if (u <= 0 || u >= 1) return;
  const k = E.out(u);
  for (let passo = 0; passo < 2; passo++) for (let i = 0; i < n; i++) {
    const s = h01(i, sem) < 0.5 ? -1 : 1, d = larg * k * (0.25 + h01(i, 2 + sem) * 0.8) * s, r = larg * 0.13 * (0.5 + h01(i, 4)) * (0.35 + k) * (1 - u ** 3 * 0.8);
    const px = x + d, py = y - r * 0.5 - k * larg * 0.22 * h01(i, 5);
    c.globalAlpha = (1 - u) * 0.85; c.beginPath(); c.arc(px, py, r + (passo ? 0 : 4), 0, TAU); c.fillStyle = passo ? cor : '#4a4286'; c.fill();
    if (passo) { c.globalAlpha *= 0.5; c.fillStyle = '#c6bff0'; c.beginPath(); c.arc(px - r * 0.25, py - r * 0.28, r * 0.5, 0, TAU); c.fill(); }
  }
  c.globalAlpha = 1;
}
export function pedras(c, [x, y], t, n, v = 900, cor = '#6d64ad', sem = 1) {
  if (t <= 0) return;
  for (let i = 0; i < n; i++) { const a = -Math.PI * (0.15 + 0.7 * h01(i, sem)), V = v * (0.4 + h01(i, 2)), px = x + Math.cos(a) * V * t, py = y + Math.sin(a) * V * t + 1300 * t * t, r = 8 + 20 * h01(i, 3); if (py > y + 60) continue; c.save(); c.translate(px, py); c.rotate(t * 9 * (h01(i, 4) - 0.5)); poli(c, [[-r, r * 0.5], [-r * 0.5, -r * 0.7], [r * 0.6, -r * 0.6], [r, r * 0.4], [0, r * 0.8]]); c.fillStyle = cor; c.fill(); c.lineWidth = 3; c.strokeStyle = LINHA; c.stroke(); c.restore(); }
}

/** Arco de corte: meia-lua afiada varrendo de a0 a a1 (rad). */
export function corte(c, [x, y], r, a0, a1, u, cor = '#e8f4ff', larg = 0.34) {
  if (u <= 0 || u >= 1) return;
  const f = E.forte(clamp(u * 1.8)), ini = lerp(a0, a1, clamp(u * 1.8 - 0.8)), fim = lerp(a0, a1, f), N = 22, fora = [], den = [];
  for (let i = 0; i <= N; i++) { const s = i / N, a = lerp(ini, fim, s), w = r * larg * Math.sin(Math.PI * s ** 1.6); fora.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); den.push([x + Math.cos(a) * (r - w), y + Math.sin(a) * (r - w)]); }
  c.globalAlpha = 1 - u ** 3; poli(c, [...fora, ...den.reverse()]); c.shadowColor = cor; c.shadowBlur = 24; c.fillStyle = cor; c.fill(); c.shadowBlur = 0;
  const m = fora.map((q, i) => [lerp(q[0], den[N - i][0], 0.3), lerp(q[1], den[N - i][1], 0.3)]); poli(c, [...fora, ...m.reverse()]); c.fillStyle = '#fff'; c.fill(); c.globalAlpha = 1;
}

export function flecha(c, [x, y], g, L = 150, o = {}) {
  c.save(); c.translate(x, y); c.rotate(g);
  if (o.rastro) { const gr = c.createLinearGradient(-o.rastro, 0, 0, 0); gr.addColorStop(0, 'rgba(143,224,168,0)'); gr.addColorStop(1, 'rgba(200,255,220,.85)'); c.fillStyle = gr; c.beginPath(); c.moveTo(-o.rastro, 0); c.lineTo(-20, -11); c.lineTo(-20, 11); c.fill(); }
  c.strokeStyle = LINHA; c.lineWidth = 9; c.beginPath(); c.moveTo(-L, 0); c.lineTo(-8, 0); c.stroke(); c.strokeStyle = '#8a6240'; c.lineWidth = 4.5; c.stroke();
  poli(c, [[-L - 6, 0], [-L + 6, -11], [-L + 40, -11], [-L + 32, 0], [-L + 40, 11], [-L + 6, 11]]); c.fillStyle = '#d8dce6'; c.fill(); c.lineWidth = 3; c.strokeStyle = LINHA; c.stroke();
  if (!o.fincada) { poli(c, [[-14, -10], [18, 0], [-14, 10], [-8, 0]]); c.fillStyle = '#cfd6e2'; c.fill(); c.stroke(); }
  c.restore();
}

/** Marca do Caçador: mira rúnica que fecha sobre o alvo. */
export function marca(c, [x, y], t, u, R = 120, cor = '#8fe0a8') {
  if (u <= 0) return; const k = E.volta(clamp(u)), r = R * lerp(2.6, 1, k);
  brilho(c, [x, y], r * 1.8, cor, 0.55 * clamp(u));
  c.save(); c.translate(x, y); c.rotate(t * 0.8 + (1 - k) * 3); c.globalAlpha = clamp(u * 1.5); c.lineCap = 'round';
  for (const [w, s] of [[13, '#143524'], [6, cor], [2, '#fff']]) { c.lineWidth = w; c.strokeStyle = s; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(0, 0, r, i * TAU / 4 + 0.22, (i + 1) * TAU / 4 - 0.22); c.stroke(); c.beginPath(); c.moveTo(Math.cos(i * TAU / 4) * r * 1.22, Math.sin(i * TAU / 4) * r * 1.22); c.lineTo(Math.cos(i * TAU / 4) * r * 0.62, Math.sin(i * TAU / 4) * r * 0.62); c.stroke(); } c.beginPath(); c.arc(0, 0, r * 0.3, 0, TAU); c.stroke(); }
  c.restore();
}

/** Fitas de vento em espiral ao redor de um eixo vertical. */
export function espiral(c, [x, y], t, u, o = {}) {
  const { R = 130, alt = 460, n = 5, cor = '#c9ffe0', voltas = 1.3, vel = 6 } = o; if (u <= 0) return;
  c.lineCap = 'round';
  for (let i = 0; i < n; i++) { const f0 = h01(i, 6), pts = []; for (let k = 0; k <= 18; k++) { const s = k / 18, yy = ((f0 + s * 0.35 + t * 0.55) % 1), a = f0 * TAU + s * voltas * 2.6 + t * vel, r = R * (0.6 + 0.5 * Math.sin(yy * Math.PI)); if (k && Math.abs(yy - pts.at(-1)[2]) > 0.5) break; pts.push([x + Math.cos(a) * r, y - yy * alt + Math.sin(a) * r * 0.24, yy]); }
    for (let k = 1; k < pts.length; k++) { c.globalAlpha = clamp(u) * Math.sin(k / pts.length * Math.PI) * 0.85; c.strokeStyle = cor; c.lineWidth = 2 + 7 * Math.sin(k / pts.length * Math.PI); c.beginPath(); c.moveTo(pts[k - 1][0], pts[k - 1][1]); c.lineTo(pts[k][0], pts[k][1]); c.stroke(); } }
  c.globalAlpha = 1;
}
const CORF = ['#6cae4f', '#8fdc6a', '#c9d65a', '#d99a3e', '#4d8a45'];
export function folhas(c, [x, y], t, u, o = {}) {
  const { n = 60, R = 200, alt = 420, abre = 0 } = o; if (u <= 0) return;
  for (let i = 0; i < n; i++) { const s = h01(i, 7), yy = (s + t * (0.35 + h01(i, 8) * 0.4)) % 1, a = h01(i, 9) * TAU + t * (5 + 3 * h01(i, 10)), r = R * (0.35 + 0.75 * h01(i, 11)) * (0.5 + 0.7 * Math.sin(yy * Math.PI)) * (1 + abre * 3), px = x + Math.cos(a) * r, py = y - yy * alt + Math.sin(a) * r * 0.2, q = 13 + 13 * h01(i, 12);
    c.save(); c.globalAlpha = clamp(u * 1.4) * (1 - abre); c.translate(px, py); c.rotate(a * 1.3 + i); c.scale(1, 0.45 + 0.4 * Math.sin(t * 8 + i)); c.beginPath(); c.moveTo(-q, 0); c.quadraticCurveTo(0, -q * 0.8, q, 0); c.quadraticCurveTo(0, q * 0.8, -q, 0); c.fillStyle = CORF[i % 5]; c.fill(); c.lineWidth = 2.4; c.strokeStyle = '#22361f'; c.stroke(); c.restore(); }
  c.globalAlpha = 1;
}

function raioPts(a, b, sem, amp, n = 14) { const p = [], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1; for (let i = 0; i <= n; i++) { const s = i / n, d = (h01(i, sem) - 0.5) * 2 * amp * Math.sin(Math.PI * s) ** 0.6; p.push([a[0] + dx * s - dy / L * d, a[1] + dy * s + dx / L * d]); } return p; }
/** Relâmpago contínuo: muda de forma 12x/s e solta ramos. */
export function raio(c, a, b, t, o = {}) {
  const { cor = '#6fa8ff', w = 15, amp = 60, f = 1, ramos = 4 } = o, s = Math.floor(t * 14) + (o.sem ?? 0); if (f <= 0) return;
  c.save(); c.globalAlpha = f; c.lineJoin = 'round'; c.lineCap = 'round';
  const linhas = [[raioPts(a, b, s, amp), 1], [raioPts(a, b, s + 50, amp * 1.4), 0.4]];
  for (let i = 0; i < ramos; i++) { const q = linhas[0][0][3 + Math.floor(h01(i, s) * 9)], g = Math.atan2(b[1] - a[1], b[0] - a[0]) + (h01(i, s + 9) - 0.5) * 2; linhas.push([raioPts(q, [q[0] + Math.cos(g) * 190, q[1] + Math.sin(g) * 190], s + i * 7, 30, 6), 0.4]); }
  for (const [k, cr, al] of [[3.4, cor, 0.22], [1.6, cor, 0.7], [0.62, '#fff', 1]]) { c.globalCompositeOperation = k > 1 ? 'screen' : 'source-over'; for (const [p, e] of linhas) { c.globalAlpha = f * al; c.strokeStyle = cr; c.lineWidth = w * k * e; poli(c, p, false); c.stroke(); } }
  c.restore(); brilho(c, a, 120, cor, 0.9 * f); brilho(c, b, 230, cor, 0.95 * f);
}
/** Rajada Mística: feixe crepitante que viaja de a até b. */
export function rajada(c, a, b, t, u, cor = '#ff4a3d') {
  if (u <= 0 || u >= 1) return;
  const ini = E.in(entre(u, 0.45, 1)), fim = E.out(entre(u, 0, 0.3)), P = (s) => [lerp(a[0], b[0], s), lerp(a[1], b[1], s)], p = P(ini), q = P(fim), g = Math.atan2(b[1] - a[1], b[0] - a[0]), nx = -Math.sin(g), ny = Math.cos(g), N = 26;
  const faixa = (w, sem) => { const A = [], B = []; for (let i = 0; i <= N; i++) { const s = i / N, m = [lerp(p[0], q[0], s), lerp(p[1], q[1], s)], e = w * (0.55 + 0.6 * h01(i, sem + Math.floor(t * 24))) * Math.min(1, s * 5, (1 - s) * 7 + 0.2); A.push([m[0] + nx * e, m[1] + ny * e]); B.push([m[0] - nx * e, m[1] - ny * e]); } return [...A, ...B.reverse()]; };
  tela(c, () => { c.globalAlpha = 0.35; poli(c, faixa(74, 1)); c.fillStyle = cor; c.fill(); }); poli(c, faixa(38, 2)); c.fillStyle = '#5c0e1c'; c.fill(); poli(c, faixa(28, 3)); c.fillStyle = cor; c.fill(); poli(c, faixa(12, 4)); c.fillStyle = '#ffe6d8'; c.fill();
  raio(c, p, q, t, { cor, w: 6, amp: 70, ramos: 2, f: 0.8 }); brilho(c, q, 260, cor, 0.9);
}
/** Selo giratório de maldição. */
export function selo(c, [x, y], t, u, R, cor = '#ff4a3d') {
  if (u <= 0) return; const k = E.volta(clamp(u)); c.save(); c.translate(x, y); c.scale(k, k * 0.92); c.rotate(-t * 1.1); c.globalAlpha = clamp(u); c.lineJoin = 'round';
  for (const [w, s] of [[11, '#3a0a18'], [5, cor]]) { c.lineWidth = w; c.strokeStyle = s; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.stroke(); c.beginPath(); c.arc(0, 0, R * 0.8, 0, TAU); c.stroke(); for (const d of [0, 1]) { poli(c, [0, 1, 2].map((i) => [Math.cos(i * TAU / 3 + d * Math.PI) * R * 0.8, Math.sin(i * TAU / 3 + d * Math.PI) * R * 0.8])); c.stroke(); } c.beginPath(); c.ellipse(0, 0, R * 0.3, R * 0.16, 0, 0, TAU); c.stroke(); }
  c.restore(); brilho(c, [x, y], R * 1.8, cor, 0.5 * clamp(u));
}
export function gelo(c, [x, y], u, R, n = 16, sem = 1) {
  if (u <= 0 || u >= 1) return; const k = E.forte(clamp(u * 2)), al = 1 - entre(u, 0.55, 1);
  brilho(c, [x, y], R * 2, '#9fe8ff', al);
  for (let i = 0; i < n; i++) { const a = i / n * TAU + h01(i, sem) * 0.4, L = R * (0.6 + 0.8 * h01(i, sem + 2)) * k, w = R * 0.11, o = R * 0.25, C = Math.cos(a), S = Math.sin(a), P = (d, e) => [x + C * d - S * e, y + S * d + C * e]; c.globalAlpha = al; poli(c, [P(o, 0), P(o + L * 0.35, w), P(o + L, 0), P(o + L * 0.35, -w)]); c.fillStyle = '#a9ecff'; c.fill(); c.lineWidth = 4; c.strokeStyle = '#2b5a94'; c.stroke(); poli(c, [P(o, 0), P(o + L * 0.35, w * 0.8), P(o + L * 0.9, 0)]); c.fillStyle = '#f2fdff'; c.fill(); }
  c.globalAlpha = 1;
}
export function orbe(c, [x, y], t, r, cor = '#8fe4ff') {
  brilho(c, [x, y], r * 4, cor, 0.95); c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = cor; c.fill(); c.lineWidth = 4; c.strokeStyle = '#2a4e8e'; c.stroke(); c.beginPath(); c.arc(x - r * 0.2, y - r * 0.25, r * 0.5, 0, TAU); c.fillStyle = '#fff'; c.fill();
  c.lineWidth = 4; for (let i = 0; i < 3; i++) { c.strokeStyle = ['#ff9ad5', '#fff3a0', '#a8ffcf'][i]; c.globalAlpha = 0.9; c.beginPath(); c.ellipse(x, y, r * 1.7, r * 0.5, t * 3 + i * 1.05, 0.4 + t * 5, 3.4 + t * 5); c.stroke(); } c.globalAlpha = 1;
}
export function motes(c, [x, y], t, u, o = {}) { // partículas mágicas que sobem
  const { n = 40, R = 120, alt = 340, cores = ['#c79bff', '#fff', '#ff9ad5'], tam = 7 } = o; if (u <= 0) return;
  c.save(); c.globalCompositeOperation = 'screen'; for (let i = 0; i < n; i++) { const v = (h01(i, 21) + t * (0.4 + 0.5 * h01(i, 22))) % 1, a = h01(i, 23) * TAU + t * 1.5, r = R * (0.3 + h01(i, 24)), px = x + Math.cos(a) * r, py = y - v * alt, q = tam * (0.4 + h01(i, 25)) * Math.sin(v * Math.PI); c.globalAlpha = clamp(u); c.fillStyle = cores[i % cores.length]; poli(c, [[px, py - q * 2], [px + q * 0.6, py], [px, py + q * 2], [px - q * 0.6, py]]); c.fill(); poli(c, [[px - q * 2, py], [px, py - q * 0.6], [px + q * 2, py], [px, py + q * 0.6]]); c.fill(); } c.restore();
}
/** Pó lançado de a para b (Fogo das Fadas). */
export function po(c, a, b, t, u, o = {}) {
  const { n = 130, abre = 260, cores = ['#c79bff', '#e9d3ff', '#ff9ad5', '#9fb8ff'] } = o; if (u <= 0 || u >= 1.6) return;
  c.save(); c.globalCompositeOperation = 'screen'; for (let i = 0; i < n; i++) { const s = clamp(u * 1.5 - h01(i, 31) * 0.5); if (s <= 0 || s >= 1) continue; const k = E.out(s), px = lerp(a[0], b[0], k) + (h01(i, 32) - 0.5) * abre * 2 * k, py = lerp(a[1], b[1], k) + (h01(i, 33) - 0.5) * abre * 2.4 * k - Math.sin(s * 3.1) * 130, r = 5 + 11 * h01(i, 34); c.globalAlpha = Math.sin(s * Math.PI) ** 0.5; c.fillStyle = cores[i % 4]; c.beginPath(); c.arc(px, py, r * (1 - s * 0.5), 0, TAU); c.fill(); c.globalAlpha *= 0.3; c.beginPath(); c.arc(px, py, r * 2.6, 0, TAU); c.fill(); } c.restore();
}

/** Chamas em camadas de cor chapada: todas as bolhas de uma cor antes da próxima, o fogo vira uma massa única. */
const FOGO = [['#5e0f22', 1.16], ['#d2321c', 1], ['#ff7a1c', 0.76], ['#ffc23c', 0.5], ['#fff4c8', 0.27]];
function massa(c, bolhas) {
  FOGO.forEach(([cor, k], n) => {
    c.fillStyle = cor; c.beginPath();
    for (const [x, y, r, v, g, h] of bolhas) {
      if (h !== undefined && n > 2 && h > (n === 3 ? 0.7 : 0.4)) continue;
      const q = r * (n < 2 ? k : k * clamp(v * 1.5)); if (q <= 1) continue;
      if (g === undefined) { c.moveTo(x + q, y); c.arc(x, y, q, 0, TAU); continue; }
      // língua: gota com a ponta apontando para trás do movimento
      const L = Math.min(q * 2.2 + 90, q * (1.5 + 2.2 * (h ?? 0.5))), C = Math.cos(g), S = Math.sin(g);
      c.moveTo(x + S * q, y - C * q); c.quadraticCurveTo(x + C * q * 1.5, y + S * q * 1.5, x - S * q, y + C * q); c.quadraticCurveTo(x - C * L * 0.5 - S * q * 0.8, y - S * L * 0.5 + C * q * 0.8, x - C * L, y - S * L); c.quadraticCurveTo(x - C * L * 0.5 + S * q * 0.8, y - S * L * 0.5 - C * q * 0.8, x + S * q, y - C * q);
    }
    c.fill();
  });
}
/** Sopro: jato de p na direção g (rad), emitido de t0 a t1. escudo {c, R}: o fogo bate nele,
 *  sobe pela casca e passa por cima; a parte de baixo morre no chão à frente. */
export function sopro(c, [x, y], g, t, t0, t1, o = {}) {
  const { alc = 1900, abre = 0.2, escudo = null, chao = 60 } = o, taxa = 560, V = 0.66, b = [], C = Math.cos(g), S = Math.sin(g);
  const i0 = Math.max(0, Math.ceil((t - V - t0) * taxa)), i1 = Math.floor((Math.min(t, t1) - t0) * taxa);
  const bar = escudo ? Math.hypot(escudo.c[0] - x, escudo.c[1] - y) - escudo.R : 1e9;
  for (let i = i0; i <= i1; i++) {
    const a = (t - t0 - i / taxa) / V; if (a <= 0 || a >= 1) continue;
    const d = alc * (1 - (1 - a) ** 1.35), lado = (h01(i, 41) - 0.5) * 2, e = lado * abre * (d + 60) + Math.sin(i * 0.031 - t * 9 + d * 0.006) * 34 * Math.min(1, d / 500);
    let r = (46 + 0.075 * d) * (0.35 + 1.0 * h01(i, 42) ** 1.6) * (1 - a ** 5), ang = g + lado * abre, px = x + C * d - S * e, py = y + S * d + C * e;
    if (d > bar) {
      const ex = d - bar, m = clamp(ex / 160), a0 = Math.atan2(y - escudo.c[1], x - escudo.c[0]) - lado * 0.5, off = Math.abs(e) * 0.8 - 30 + Math.sin(i * 0.05 - t * 13) * 26, Re = escudo.R + off; let qx, qy;
      if (h01(i, 43) < 0.76) { const L1 = Re * Math.max(0, a0 + Math.PI / 2); if (ex < L1) { const k = a0 - ex / Re; qx = escudo.c[0] + Re * Math.cos(k); qy = escudo.c[1] + Re * Math.sin(k); ang = k - Math.PI / 2; } else { const z = ex - L1; qx = escudo.c[0] - z; qy = escudo.c[1] - Re - z * (0.16 + 0.22 * h01(i, 45)); ang = Math.PI + 0.3; } } else { const k = Math.min(0.75, a0 + ex / Re); qx = escudo.c[0] + Re * Math.cos(k) + ex * 0.25 * h01(i, 44); qy = escudo.c[1] + Re * Math.sin(k); r *= Math.max(0, 1 - ex / 560); }
      px = lerp(px, qx, m); py = lerp(py, qy, m);
    }
    if (py > chao - r * 0.3) py = chao - r * 0.3;
    if (r > 3) b.push([px, py, r, 1.1 - a * 0.95, ang + Math.PI * (h01(i, 46) < 0.8 ? 1 : 0.8) + (h01(i, 47) - 0.5) * 0.9, h01(i, 48)]);
  }
  massa(c, b);
  if (b.length) tela(c, () => { const m = Math.min(alc, bar) * 0.6; halo(c, x + C * m, y + S * m, 1200, '#ff6a1c', 0.38); });
}
/** Foguinhos presos ao chão. */
export function brasido(c, lista, t, f = 1) { if (f <= 0) return; const b = []; lista.forEach(([x, y, s], j) => { for (let i = 0; i < 26; i++) { const a = (h01(i, 51 + j) + t * (1.0 + 0.7 * h01(i, 52))) % 1; b.push([x + (h01(i, 53 + j) - 0.5) * s * 1.5 * (1 - a) ** 1.5 + Math.sin(t * 7 + i + a * 5) * 8 * a, y - a * s * 2.1 * f, s * 0.36 * (1 - a) ** 0.8 * f + 1, 1 - a * 0.75]); } }); massa(c, b); for (const [x, y, s] of lista) brilho(c, [x, y - s * 0.4], s * 3, '#ff7a2c', 0.4 * f); }
export function fumaca(c, [x, y], t, u, o = {}) { const { n = 12, alt = 420, R = 46, cor = '#2a2240' } = o; if (u <= 0) return; for (let i = 0; i < n; i++) { const a = (h01(i, 61) + t * 0.45) % 1; c.globalAlpha = 0.5 * Math.sin(a * Math.PI) * clamp(u); c.fillStyle = cor; c.beginPath(); c.arc(x + (h01(i, 62) - 0.5) * R * 2 + Math.sin(t * 2 + i) * 20 * a, y - a * alt, R * (0.4 + a), 0, TAU); c.fill(); } c.globalAlpha = 1; }

/** Ondas do rugido. */
export function ondas(c, [x, y], g, t, u, cor = '#ffd9b0') { if (u <= 0 || u >= 1) return; c.lineCap = 'round'; for (let i = 0; i < 5; i++) { const s = (t * 1.7 + i / 5) % 1, r = 130 + s * 1500; c.globalAlpha = Math.sin(s * Math.PI) * 0.42 * Math.sin(u * Math.PI) ** 0.5; c.strokeStyle = cor; c.lineWidth = 12 + 26 * s; c.beginPath(); c.arc(x, y, r, g - 0.5, g + 0.5); c.stroke(); } c.globalAlpha = 1; }
export function velocidade(P, t, f, g = 0, cor = '#fff') { if (f <= 0) return; const c = P.ctx; P.tela(c); c.save(); c.translate(P.CX, P.vert ? 960 : P.CY); c.rotate(g); const s = Math.floor(t * 24); for (let i = 0; i < 34; i++) { const y = (h01(i, s) - 0.5) * (P.vert ? 2300 : 1700), x = (h01(i, s + 3) - 0.5) * 2400, L = 260 + 700 * h01(i, s + 5); c.globalAlpha = f * 0.32 * h01(i, s + 7); c.fillStyle = cor; c.beginPath(); c.moveTo(x, y); c.lineTo(x + L, y - 3); c.lineTo(x + L, y + 3); c.fill(); } c.restore(); c.globalAlpha = 1; }
export function foco(P, p, t, f, cor = '#fff') { if (f <= 0) return; const c = P.ctx, [x, y] = P.naTela(p); P.tela(c); const s = Math.floor(t * 18); c.fillStyle = cor; for (let i = 0; i < 46; i++) { const a = i / 46 * TAU + h01(i, s) * 0.1, r = 520 + 260 * h01(i, s + 1), w = 0.006 + 0.016 * h01(i, s + 2); c.globalAlpha = f * 0.6; c.beginPath(); c.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); c.lineTo(x + Math.cos(a - w) * 2400, y + Math.sin(a - w) * 2400); c.lineTo(x + Math.cos(a + w) * 2400, y + Math.sin(a + w) * 2400); c.fill(); } c.globalAlpha = 1; }

// ---------------------------------------------------------------- dado de dez faces em 3D
const HZ = 0.105, V10 = [...Array.from({ length: 10 }, (_, k) => [Math.cos(k * TAU / 10), Math.sin(k * TAU / 10), k % 2 ? HZ : -HZ]), [0, 0, 1.05], [0, 0, -1.05]];
const FACES = Array.from({ length: 10 }, (_, k) => [k % 2 ? 11 : 10, (k + 9) % 10, k, (k + 1) % 10]);
const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], ponto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], un = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); }, sub = (a, b) => a.map((v, i) => v - b[i]);
const baseFace = (k) => { const [ap, a, b, d] = FACES[k].map((i) => V10[i]); let nn = un(cruz(sub(d, a), sub(b, ap))); const m = [0, 1, 2].map((i) => (ap[i] + a[i] + b[i] + d[i]) / 4); if (ponto(nn, m) < 0) nn = nn.map((v) => -v); const cima = un(sub(ap, b)); return { n: nn, cima, dir: cruz(cima, nn), m: [0, 1, 2].map((i) => b[i] * 0.42 + ap[i] * 0.24 + (a[i] + d[i]) * 0.17) }; };
/** valor na face 0. rot = [rx, ry, rz] que decai a zero quando o dado assenta. */
export function d10(c, [x, y], R, rot, rotulos, cor = '#2f5fd0', brilhoF = 0) {
  const B = baseFace(0), M = [B.dir, B.cima.map((v) => -v), B.n], [rx, ry, rz] = rot;
  const gira = (v) => { let [a, b, d] = [ponto(v, M[0]), ponto(v, M[1]), ponto(v, M[2])]; let k = Math.cos(rx), s = Math.sin(rx); [b, d] = [b * k - d * s, b * s + d * k]; k = Math.cos(ry); s = Math.sin(ry); [a, d] = [a * k + d * s, -a * s + d * k]; k = Math.cos(rz); s = Math.sin(rz); [a, b] = [a * k - b * s, a * s + b * k]; return [a, b, d]; };
  const V = V10.map(gira); if (brilhoF > 0) brilho(c, [x, y], R * 2.6, '#8fb8ff', brilhoF);
  for (let k = 0; k < 10; k++) { const F = baseFace(k), nn = gira(F.n); if (nn[2] <= 0.02) continue; const p = FACES[k].map((i) => [x + V[i][0] * R, y + V[i][1] * R]), luz = clamp(0.35 + 0.75 * ponto(nn, un([-0.5, -0.7, 0.8])));
    poli(c, p); c.fillStyle = cor; c.fill(); c.fillStyle = luz > 0.6 ? `rgba(255,255,255,${(luz - 0.6) * 0.7})` : `rgba(10,5,40,${(0.6 - luz) * 0.9})`; c.fill(); c.lineWidth = R * 0.05; c.lineJoin = 'round'; c.strokeStyle = '#10143a'; c.stroke();
    const a = gira(F.dir), b = gira(F.cima.map((v) => -v)), m = gira(F.m); c.save(); c.transform(a[0], a[1], b[0], b[1], x + m[0] * R, y + m[1] * R); c.font = `bold ${R * 0.52}px "DejaVu Serif", serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = R * 0.07; c.strokeStyle = '#10143a'; c.strokeText(rotulos[k], 0, 0); c.fillStyle = k === 0 && brilhoF > 0.3 ? '#fff6b8' : '#f3f6ff'; c.fillText(rotulos[k], 0, 0); c.restore(); }
}

// ---------------------------------------------------------------- penas
const PENAS = ['#7fd6ff', '#c79bff', '#ff9ad5', '#ffe08a', '#8ff0b8', '#ffffff'];
export function pena(c, x, y, g, L, cor) { c.save(); c.translate(x, y); c.rotate(g); c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(L * 0.1, -L * 0.24, L * 0.7, -L * 0.26, L, 0); c.bezierCurveTo(L * 0.72, L * 0.2, L * 0.2, L * 0.22, 0, 0); c.fillStyle = cor; c.fill(); c.lineWidth = Math.max(1.5, L * 0.035); c.strokeStyle = '#3a2a50'; c.stroke(); c.beginPath(); c.moveTo(-L * 0.1, 0); c.quadraticCurveTo(L * 0.4, -L * 0.03, L * 0.86, 0); for (const s of [0.35, 0.52, 0.68]) { c.moveTo(L * s, 0); c.lineTo(L * (s + 0.1), -L * 0.11); c.moveTo(L * s, 0); c.lineTo(L * (s + 0.1), L * 0.1); } c.lineWidth *= 0.7; c.stroke(); c.restore(); }
/** Barba de penas presa ao queixo. q = âncoras do ator; cresce 0..1. */
export function barbaPenas(c, a, cresce, t) { if (cresce <= 0) return; const g0 = Math.atan2(a.queixo[1] - a.topo[1], a.queixo[0] - a.topo[0]), h = a.h, m = a.m, bx = lerp(a.queixo[0], a.boca[0], 0.1), by = a.queixo[1] - h * 0.04; for (let f = 1; f >= 0; f--) for (let i = 0; i < 7; i++) { const s = (i - 3) / 3, L = h * (1.02 - 0.32 * Math.abs(s) - f * -0.16) * E.volta(cresce); pena(c, bx + s * h * 0.23, by - Math.abs(s) * h * 0.13 - f * h * 0.03, g0 - s * 0.5 * 1 - m * 0.14 + Math.sin(t * 3 + i + f) * 0.05, L, PENAS[(i + f * 2) % 6]); } }
/** Explosão de penas soprada na direção g. */
export function explosaoPenas(c, [x, y], g, u, o = {}) { const { n = 70, alc = 1300, abre = 0.55, L = 78, chao = 1e9 } = o; if (u <= 0 || u >= 1) return; for (let i = 0; i < n; i++) { const a = g + (h01(i, 71) - 0.5) * 2 * abre, k = E.forte(clamp(u * 1.25)), d = alc * (0.25 + 0.85 * h01(i, 72)) * k, py = y + Math.sin(a) * d + u * u * 420 * (0.4 + h01(i, 73)) + Math.sin(u * 9 + i) * 22, px = x + Math.cos(a) * d + Math.sin(u * 7 + i * 2) * 30 * u; c.globalAlpha = 1 - entre(u, 0.8, 1); pena(c, px, Math.min(py, chao), a + u * 7 * (h01(i, 74) - 0.5) + i, L * (0.6 + 0.7 * h01(i, 75)), PENAS[i % 6]); } c.globalAlpha = 1; }
/** Anel arco-íris do Surto de Magia Selvagem. */
export function surto(c, [x, y], t, u, R = 260) { if (u <= 0 || u >= 1) return; const k = E.out(u); c.save(); c.globalCompositeOperation = 'screen'; ['#ff5a7a', '#ffb04a', '#fff07a', '#7affa0', '#6fc8ff', '#b98aff'].forEach((cor, i) => { c.strokeStyle = cor; c.globalAlpha = (1 - u) * 0.95; c.lineWidth = 13 * (1 - u) + 3; c.beginPath(); for (let j = 0; j <= 60; j++) { const a = j / 60 * TAU, r = R * k * (0.7 + i * 0.1) * (1 + 0.09 * Math.sin(a * 7 + t * 14 + i)); c[j ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r); } c.stroke(); }); c.restore(); motes(c, [x, y + R * 0.5], t, 1 - u, { n: 50, R: R * k, alt: R * 1.6, cores: ['#ff9ad5', '#fff07a', '#7affa0', '#8fd0ff'], tam: 9 }); }
export { clamp, lerp, entre, E, rng };
