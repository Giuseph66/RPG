// Caverna colossal em ruínas: azul-violeta frio para o dragão escarlate saltar aos olhos.
import { rng } from '/skill/rpg-visual-studio/scripts/lib/util.mjs';
import { caminho } from '/skill/rpg-visual-studio/scripts/lib/canvas.mjs';
const LINHA = '#120d24';
const pol = (p) => 'M' + p.map((q) => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join('L') + 'Z';

function forma(c, d, cor, lw = 0, linha = LINHA) { const p = caminho(d); c.fillStyle = cor; c.fill(p); if (lw) { c.strokeStyle = linha; c.lineWidth = lw; c.lineJoin = 'round'; c.stroke(p); } }
export function halo(c, x, y, r, cor, f = 1) { const g = c.createRadialGradient(x, y, 0, x, y, r); const h = cor.length === 4 ? cor.replace(/[^#]/g, '$&$&') : cor.slice(0, 7); g.addColorStop(0, cor); g.addColorStop(1, h + '00'); const a = c.globalAlpha; c.globalAlpha = a * f; c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); c.globalAlpha = a; }

function pedra(R, x, y, w, h) { // base em y
  const N = 7, p = [[x - w / 2, y]];
  for (let i = 1; i < N; i++) { const t = i / N; p.push([x - w / 2 + w * t + (R() - 0.5) * w * 0.12, y - h * Math.sin(Math.PI * Math.pow(t, 0.85)) * (0.75 + R() * 0.35)]); }
  p.push([x + w / 2, y]);
  return { d: pol(p), s: pol([p[4], p[5], p[6], [x + w / 2, y], [x + w * 0.08, y]]), l: pol([p[1], p[2], p[3], [x - w * 0.05, y - h * 0.62], [x - w * 0.28, y - h * 0.35]]) };
}
function coluna(R, x, y, w, h, quebrada) {
  const topo = y - h, t = quebrada ? [[x - w / 2, topo + w * 0.2], [x - w * 0.22, topo - w * 0.25], [x, topo + w * 0.12], [x + w * 0.24, topo - w * 0.1], [x + w / 2, topo + w * 0.45]] : [[x - w / 2, topo], [x + w / 2, topo]];
  let sulcos = ''; for (const f of [-0.28, -0.08, 0.12, 0.31]) sulcos += `M${x + w * f},${topo + w * 0.5}L${x + w * f},${y - w * 0.3}`;
  return { d: pol([[x - w / 2, y], ...t, [x + w / 2, y]]), s: pol([[x + w * 0.16, y], [x + w * 0.16, topo + w * 0.3], [x + w / 2, topo + w * 0.45], [x + w / 2, y]]), sulcos, base: pol([[x - w * 0.72, y], [x - w * 0.66, y - w * 0.26], [x + w * 0.66, y - w * 0.26], [x + w * 0.72, y]]), cap: quebrada ? null : pol([[x - w * 0.55, topo + w * 0.2], [x - w * 0.8, topo - w * 0.16], [x + w * 0.8, topo - w * 0.16], [x + w * 0.55, topo + w * 0.2]]) };
}
function cogumelo(x, y, s, cor, inc = 0) {
  const cx = x + inc * s * 0.5, cy = y - s;
  return { x: cx, y: cy, s, cor, pe: `M${x - s * 0.1},${y} C${x - s * 0.04},${y - s * 0.5} ${cx - s * 0.12},${cy + s * 0.4} ${cx - s * 0.08},${cy} L${cx + s * 0.08},${cy} C${cx + s * 0.08},${cy + s * 0.4} ${x + s * 0.12},${y - s * 0.5} ${x + s * 0.14},${y} Z`,
    ch: `M${cx - s * 0.62},${cy + s * 0.08} C${cx - s * 0.6},${cy - s * 0.5} ${cx + s * 0.6},${cy - s * 0.52} ${cx + s * 0.62},${cy + s * 0.08} C${cx + s * 0.3},${cy + s * 0.2} ${cx - s * 0.3},${cy + s * 0.2} ${cx - s * 0.62},${cy + s * 0.08} Z`,
    baixo: `M${cx - s * 0.6},${cy + s * 0.07} C${cx - s * 0.3},${cy - s * 0.03} ${cx + s * 0.3},${cy - s * 0.03} ${cx + s * 0.6},${cy + s * 0.07} C${cx + s * 0.3},${cy + s * 0.2} ${cx - s * 0.3},${cy + s * 0.2} ${cx - s * 0.6},${cy + s * 0.07} Z`,
    pint: [[-0.26, -0.2, 0.07], [0.06, -0.28, 0.09], [0.3, -0.14, 0.06]].map(([a, b, r]) => [cx + a * s, cy + b * s, r * s]) };
}
function pintaCog(c, g, t, lw, k = 1) {
  const p = 0.8 + 0.2 * Math.sin(t * 1.7 + g.x);
  forma(c, g.pe, '#9fb3d8', lw); forma(c, g.ch, g.cor, lw); forma(c, g.baixo, '#d8fff4');
  c.fillStyle = '#eafff8'; for (const [x, y, r] of g.pint) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
  c.globalCompositeOperation = 'screen'; halo(c, g.x, g.y, g.s * 2.1, g.cor, 0.42 * p * k); c.globalCompositeOperation = 'source-over';
}

export class Cenario {
  constructor() {
    const R = rng(77), xs = (n, a, b) => Array.from({ length: n }, (_, i) => a + (b - a) * (i + R() * 0.7) / n);
    const estal = (n, a, b, y, hmin, hmax, w) => xs(n, a, b).map((x) => { const h = hmin + R() * (hmax - hmin), l = w * (0.5 + R()); return pol([[x - l, y], [x - l * 0.45, y + h * 0.45], [x + (R() - 0.5) * l * 0.4, y + h], [x + l * 0.4, y + h * 0.5], [x + l, y]]); });
    this.longe = { torres: xs(15, -900, 2200).map((x) => { const w = 90 + R() * 170, h = 420 + R() * 760; return pol([[x - w, 0], [x - w * 0.62, -h * 0.5], [x - w * 0.4, -h], [x + w * 0.3, -h * (0.9 + R() * 0.16)], [x + w * 0.6, -h * 0.45], [x + w, 0]]); }), teto: estal(26, -1200, 2500, -2300, 700, 1250, 70) };
    this.medio = { teto: estal(20, -1500, 3600, -2350, 700, 1400, 95), cid: [], jan: [], cog: xs(9, -500, 2700).map((x) => cogumelo(x, -30, 110 + R() * 190, R() < 0.5 ? '#3fd0c8' : '#7d7bf0', R() - 0.5)) };
    for (const x of xs(11, -400, 2600)) { const w = 110 + R() * 130, h = 260 + R() * 460, q = R() < 0.5; this.medio.cid.push(pol(q ? [[x - w / 2, 0], [x - w / 2, -h], [x - w * 0.2, -h - 60], [x, -h + 30], [x + w / 2, -h * 0.72], [x + w / 2, 0]] : [[x - w / 2, 0], [x - w / 2, -h], [x, -h - w * 0.7], [x + w / 2, -h], [x + w / 2, 0]])); for (let i = 0; i < 3; i++) if (R() < 0.6) this.medio.jan.push([x + (R() - 0.5) * w * 0.5, -h * (0.35 + R() * 0.5)]); }
    this.arco = 'M250,0 L250,-560 C250,-900 780,-900 780,-560 L780,0 L690,0 L690,-540 C690,-780 340,-780 340,-540 L340,0 Z';
    this.perto = { col: [[260, 150, 900, 1], [1120, 170, 1500, 0], [2050, 160, 620, 1], [2900, 175, 1650, 0], [3700, 160, 980, 1]].map(([x, w, h, q]) => coluna(R, x, -60, w, h, q)), ped: xs(16, -300, 4300).map((x) => pedra(R, x, -40, 170 + R() * 280, 70 + R() * 190)), cog: [[520, 260, '#46e0cf'], [700, 150, '#7f86ff'], [1620, 210, '#8a7bff'], [2460, 300, '#46e0cf'], [2610, 160, '#4bb8ff'], [3380, 230, '#7f86ff'], [4050, 280, '#46e0cf']].map(([x, s, k], i) => cogumelo(x, -50, s, k, (i % 3 - 1) * 0.5)) };
    this.lajes = [];
    for (let l = 0; l < 7; l++) { const y0 = -150 + 14 * l * l + l * 22, y1 = -150 + 14 * (l + 1) ** 2 + (l + 1) * 22, w = 150 + l * 62; for (let x = -1500 + (l % 2) * w * 0.5; x < 6200; x += w * (0.85 + R() * 0.3)) { if (R() < 0.24) continue; const j = () => (R() - 0.5) * 16; this.lajes.push([pol([[x + j(), y0 + 5], [x + w * 0.9 + j(), y0 + 5 + j() * 0.2], [x + w * 0.93 + j(), y1 - 4], [x - 8 + j(), y1 - 4]]), R()]); } }
    this.entulho = xs(30, -600, 5200).map((x) => { const y = -120 + R() * 40, s = 26 + R() * 70; return pedra(R, x, y, s * 1.6, s); });
    this.cogC = [[150, 60], [230, 36], [1500, 44], [1560, 70], [3330, 76], [3420, 44], [4200, 60]].map(([x, s], i) => cogumelo(x, -118, s, i % 2 ? '#46e0cf' : '#8a86ff', 0.3 - 0.3 * (i % 3)));
    this.frente = [[-300, 700, 330], [900, 420, 150], [2100, 620, 210], [3600, 520, 190], [5000, 900, 380], [6400, 700, 300]].map(([x, w, h]) => pedra(R, x, 560, w, h));
    this.frenteCog = [[-60, 320], [2380, 190], [5300, 330]].map(([x, s], i) => cogumelo(x, 540, s, i % 2 ? '#6d6bff' : '#2fbfb4', 0.3));
    this.esporos = Array.from({ length: 90 }, () => [R(), R(), R(), R()]);
  }

  fundo(P, t, { calor = 0 } = {}) {
    const c = P.ctx, { VW, VH } = P; P.tela(c);
    let g = c.createLinearGradient(0, 0, 0, VH); g.addColorStop(0, '#0d0b26'); g.addColorStop(0.45, '#2a2460'); g.addColorStop(0.8, '#56489a'); g.addColorStop(1, '#3a2f72'); c.fillStyle = g; c.fillRect(0, 0, VW, VH);
    if (calor > 0) { g = c.createLinearGradient(0, 0, 0, VH); g.addColorStop(0, 'rgba(90,16,30,0)'); g.addColorStop(1, 'rgba(255,96,40,.6)'); c.globalAlpha = calor; c.fillStyle = g; c.fillRect(0, 0, VW, VH); c.globalAlpha = 1; }
    // camada distante com fenda no teto e luar
    P.camera(c, 0.18);
    c.globalCompositeOperation = 'screen'; halo(c, 640, -1750, 1100, '#8fb2ff', 0.75); c.globalCompositeOperation = 'source-over';
    for (const d of this.longe.torres) forma(c, d, '#342c70');
    for (const d of this.longe.teto) forma(c, d, '#231d52');
    if (P.vert) { c.fillStyle = '#231d52'; c.fillRect(-4000, -6300, 9000, 4004); }
    c.fillStyle = '#342c70'; c.fillRect(-4000, -4, 9000, 2000);
    c.globalCompositeOperation = 'screen';
    for (const [x, w, a] of [[380, 170, 0.2], [620, 260, 0.28], [900, 150, 0.17]]) { const r = c.createLinearGradient(0, -2200, 0, 60); r.addColorStop(0, `rgba(170,200,255,${a * 1.5})`); r.addColorStop(1, 'rgba(170,200,255,0)'); c.fillStyle = r; c.beginPath(); c.moveTo(x - w * 0.3, -2400); c.lineTo(x + w * 0.3, -2400); c.lineTo(x + w * 1.1 - 200, 60); c.lineTo(x - w * 1.1 - 200, 60); c.fill(); }
    c.globalCompositeOperation = 'source-over';
    P.camera(c, 0.42);
    for (const d of this.medio.teto) forma(c, d, '#1a1540');
    if (P.vert) { c.fillStyle = '#1a1540'; c.fillRect(-4000, -6350, 12000, 4004); }
    forma(c, this.arco, '#2b2560'); for (const d of this.medio.cid) forma(c, d, '#2b2560');
    c.fillStyle = '#8ff0ff'; for (const [x, y] of this.medio.jan) { c.globalAlpha = 0.5 + 0.2 * Math.sin(t * 2 + x); c.fillRect(x - 9, y - 16, 18, 32); } c.globalAlpha = 1;
    c.fillStyle = '#2b2560'; c.fillRect(-4000, -34, 12000, 2000);
    for (const k of this.medio.cog) pintaCog(c, k, t, 0, 0.7);
    P.camera(c, 0.74);
    for (const k of this.perto.col) { forma(c, k.d, '#443c86', 5); forma(c, k.s, '#332c69'); c.strokeStyle = '#332c69'; c.lineWidth = 6; c.stroke(caminho(k.sulcos)); forma(c, k.base, '#4d4594', 5); if (k.cap) forma(c, k.cap, '#4d4594', 5); }
    for (const k of this.perto.ped) { forma(c, k.d, '#3d3578', 5); forma(c, k.s, '#2e2860'); }
    c.fillStyle = '#352e6b'; c.fillRect(-4000, -52, 14000, 2000);
    for (const k of this.perto.cog) pintaCog(c, k, t, 5);
    // névoa fria entre as camadas
    P.tela(c); g = c.createLinearGradient(0, P.CY - 240, 0, P.CY + 360); g.addColorStop(0, 'rgba(120,130,220,0)'); g.addColorStop(1, 'rgba(120,130,220,.22)'); c.fillStyle = g; c.fillRect(0, 0, VW, VH);
    // chão de lajes
    P.camera(c);
    g = c.createLinearGradient(0, -150, 0, 620); g.addColorStop(0, '#5a5298'); g.addColorStop(0.35, '#463e80'); g.addColorStop(1, '#221c4a'); c.fillStyle = g; c.fillRect(-9000, -150, 22000, 3000);
    for (const [d, r] of this.lajes) { c.globalAlpha = 0.32 + r * 0.3; forma(c, d, r < 0.5 ? '#6d64ad' : '#5b5399'); } c.globalAlpha = 1;
    for (const k of this.entulho) { forma(c, k.d, '#5d5599', 4); forma(c, k.s, '#453d7c'); forma(c, k.l, '#7a72b8'); }
    for (const k of this.cogC) pintaCog(c, k, t, 4);
    if (calor > 0) { c.globalAlpha = calor * 0.4; g = c.createLinearGradient(0, -150, 0, 400); g.addColorStop(0, 'rgba(255,120,50,.9)'); g.addColorStop(1, 'rgba(255,80,40,.1)'); c.fillStyle = g; c.fillRect(-9000, -150, 22000, 900); c.globalAlpha = 1; }
  }

  primeiro(P, t, { brasas = 0, vento = 0 } = {}) {
    const c = P.ctx, { VH } = P; P.camera(c, 1.35);
    for (const k of this.frenteCog) pintaCog(c, k, t, 6, 0.6);
    for (const k of this.frente) { forma(c, k.d, '#15102f'); forma(c, k.l, '#211a45'); }
    P.tela(c); c.globalCompositeOperation = 'screen';
    for (const [i, [a, b, s, f]] of this.esporos.entries()) {
      const br = i / 90 < brasas, v = br ? 90 + f * 160 : 14 + f * 20;
      const x = ((a * 2100 + t * (30 * (f - 0.5) - vento * 900) + Math.sin(t * (0.6 + s) + i) * 34) % 2100 + 2100) % 2100 - 90, y = ((b * (VH + 120) - t * v) % (VH + 120) + VH + 120) % (VH + 120) - 60, r = br ? 2.5 + s * 4 : 2 + s * 3.4;
      c.globalAlpha = 0.35 + 0.5 * Math.abs(Math.sin(t * (1 + s * 2) + i)); c.fillStyle = br ? (f > 0.5 ? '#ffb04a' : '#ff6a2c') : f > 0.5 ? '#9ff5ea' : '#b9b4ff'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }
}
