// Camada de mesa: barra do dragão, retratos com PV, cartas de magia/ataque com dados, legendas.
// Tudo é função pura do tempo global t; os eventos chegam prontos (combate.mjs).
import { clamp, lerp, entre, E } from '/skill/rpg-visual-studio/scripts/lib/anima.mjs';
import { MESA } from './vertical.mjs';
const FPS = 24; // mesmo ritmo de cena.mjs

export const COR = { aerendir: '#8fe0a8', amom: '#d9a2ff', bromm: '#a6e07c', ceelyn: '#7fb2ff', iris: '#d9b0ff', khaeron: '#ff7a6d', kiran: '#c3b6ff', dragao: '#ff8a4a' };
export const DANO = { perfurante: '#e8edf8', cortante: '#e8edf8', contundente: '#e8edf8', frio: '#8fe4ff', fogo: '#ff9a4a', energia: '#ff8a80', necrótico: '#c79bff', elétrico: '#8fc2ff', cura: '#a6f07c' };
const NOME = { aerendir: 'Aerendir', amom: 'Amom', bromm: 'Bromm', ceelyn: 'Ceelyn', iris: 'Iris', khaeron: 'Khaeron', kiran: 'Kiran', 'dragao-vermelho-escarlate': 'Dragão' };
const OURO = '#e3bd6a', PAPEL = '#f6ead0', TIT = (n) => `700 ${n}px Cinzel, Georgia, serif`, TXT = (n) => `500 ${n}px Alegreya, Georgia, serif`, NUM = (n) => `800 ${n}px Alegreya, Georgia, serif`;
const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
const texto = (c, s, x, y, f, cor, al = 'left') => { c.font = f; c.textAlign = al; c.textBaseline = 'alphabetic'; c.fillStyle = cor; c.fillText(s, x, y); };
const contorno = (c, s, x, y, f, cor, al = 'center', esp = 7) => { c.font = f; c.textAlign = al; c.textBaseline = 'alphabetic'; c.lineJoin = 'round'; c.lineWidth = esp; c.strokeStyle = 'rgba(10,5,24,.92)'; c.strokeText(s, x, y); c.fillStyle = cor; c.fillText(s, x, y); };
const quebra = (c, s, f, w) => { c.font = f; const l = []; let a = ''; for (const p of s.split(' ')) { const b = a ? a + ' ' + p : p; if (c.measureText(b).width > w && a) { l.push(a); a = p; } else a = b; } if (a) l.push(a); return l; };

/** Dado visto de cima: silhueta por número de faces. */
function dado(c, x, y, r, faces, valor, giro, cor, o = {}) {
  const lados = { 4: 3, 6: 4, 8: 4, 10: 6, 12: 5, 20: 6 }[faces], g0 = { 4: -90, 6: -45, 8: -90, 10: -90, 12: -90, 20: -90 }[faces];
  c.save(); c.translate(x, y); c.rotate(giro); c.beginPath();
  for (let i = 0; i < lados; i++) { const a = (g0 + i * 360 / lados) * Math.PI / 180, k = faces === 6 ? 1.12 : faces === 4 ? 1.22 : 1; c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r * k, Math.sin(a) * r * k); }
  c.closePath(); const g = c.createLinearGradient(-r, -r, r, r); g.addColorStop(0, cor); g.addColorStop(1, '#1a1030'); c.fillStyle = g; c.fill(); c.lineJoin = 'round'; c.lineWidth = Math.max(2, r * 0.09); c.strokeStyle = o.borda ?? '#120a22'; c.stroke();
  if (faces === 20 || faces === 10) { c.beginPath(); for (let i = 0; i < 3; i++) { const a = (-90 + i * 120) * Math.PI / 180; c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62); } c.closePath(); c.globalAlpha = 0.45; c.lineWidth = r * 0.05; c.strokeStyle = '#fff'; c.stroke(); c.globalAlpha = 1; }
  if (faces === 8) { c.globalAlpha = 0.35; c.lineWidth = r * 0.05; c.strokeStyle = '#fff'; c.beginPath(); c.moveTo(-r, 0); c.lineTo(r, 0); c.stroke(); c.globalAlpha = 1; }
  c.restore(); contorno(c, String(valor), x, y + r * (faces === 4 ? 0.5 : 0.33), NUM(r * (String(valor).length > 1 ? 0.95 : 1.1)), o.apaga ? '#8a80a8' : '#fff', 'center', r * 0.2);
}

export class Hud {
  constructor(el, ev) { this.el = el; this.ev = ev; this.ret = {}; }

  /** Retrato redondo: rosto do próprio personagem, desenhado uma vez. */
  retrato(id) {
    if (this.ret[id]) return this.ret[id];
    const N = 168, k = new OffscreenCanvas(N, N), c = k.getContext('2d'), el = this.el; c.beginPath(); c.arc(N / 2, N / 2, N / 2 - 2, 0, 7); c.clip();
    const g = c.createLinearGradient(0, 0, 0, N); g.addColorStop(0, '#5a4c92'); g.addColorStop(1, '#251a45'); c.fillStyle = g; c.fillRect(0, 0, N, N);
    if (id === 'urso-marrom') this.urso(c, N, 0);
    else { const a = el.ancoras(id, { x: 0, y: 0, pose: {} }), s = N * 0.6 / (Math.abs(a.cabeca[1] - a.topo[1]) * 2); c.translate(N * 0.5, N * 0.54); c.scale(s, s); c.translate(-(a.cabeca[0] * 0.45 + a.boca[0] * 0.55), -a.cabeca[1]); el.desenhar(c, id, { x: 0, y: 0, pose: {}, expr: 'determinacao', pano: { vento: 0, onda: 0 } }); }
    return (this.ret[id] = k);
  }

  /** Cabeça do urso (canto superior direito do desenho), com a boca aberta em `boca` graus. */
  urso(c, N, boca) {
    const L = 900, t = (this.telaUrso ??= new OffscreenCanvas(L, L)), x = t.getContext('2d', { willReadFrequently: true }), el = this.el;
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, L, L); x.translate(L / 2, L * 0.75); el.constructor.pintarSvg(x, el.svg('urso-marrom', { pose: { boca } }));
    if (!this.caixaUrso) { const d = x.getImageData(0, 0, L, L).data; let x1 = 0, y0 = L, y1 = 0; for (let py = 0; py < L; py += 2) for (let px = 0; px < L; px += 2) if (d[(py * L + px) * 4 + 3] > 200) { x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py); } const lado = (y1 - y0) * 0.66; this.caixaUrso = [x1 - lado * 0.98, y0 - lado * 0.08, lado]; }
    const [bx, by, lado] = this.caixaUrso; c.drawImage(t, bx, by, lado, lado, 0, 0, N, N);
  }

  /** Valor de PV no instante t, com a barra correndo atrás do golpe. */
  pv(id, t, ini) { let v = ini, lento = ini; for (const e of this.ev.pv) if (e.id === id && e.t <= t) { const a = v; v = Math.min(id === 'dragao' ? 372 : 999, Math.max(0, v + e.d)); lento = lerp(Math.max(lento, a), v, E.io(entre(t, e.t + 0.35, e.t + 1.1))); if (e.d > 0) lento = v; } return { v, lento: Math.max(v, lento) }; }

  visivel(t) { let f = 0; for (const [a, b] of this.ev.visivel) f = Math.max(f, E.io(entre(t, a, a + 0.5)) * (1 - E.io(entre(t, b - 0.4, b)))); return f; }

  desenhar(P, t) {
    this.vert = P.vert; const c = P.ctx, f = this.visivel(t); P.tela(c); c.save();
    if (f > 0.01) { c.globalAlpha = f; this.chefe(c, t, f, P); this.grupo(c, t, f); }
    let base = MESA.carta;
    for (const k of this.ev.cartas.filter((q) => t >= q.t && t < q.t + q.dur).reverse()) {
      if (!P.vert) { this.carta(c, t - k.t, k); continue; }
      const e = 1.3; c.save(); c.translate(MESA.esq, base); c.scale(e, e); base -= e * this.carta(c, t - k.t, { ...k, larg: MESA.larg / e, lado: 'v' }) + 14; c.restore();
    }
    this.legenda(c, t, f); c.restore(); c.globalAlpha = 1;
  }

  chefe(c, t, f, P) {
    const { v, lento } = this.pv('dragao', t, 372), V = P.vert, W = V ? 760 : 800, x = V ? 0 : 960 - W / 2, y = (V ? 0 : 58) - 60 * (1 - f), ult = this.ev.pv.findLast((e) => e.id === 'dragao' && e.t <= t), tre = ult && t - ult.t < 0.35 ? Math.sin(t * 90) * 5 * (1 - (t - ult.t) / 0.35) : 0;
    c.save(); if (V) { c.translate(90, MESA.barra); c.scale(1.184, 1.184); } c.translate(tre, 0);
    contorno(c, 'Dragão Vermelho Escarlate', x + 4, y - 14, TIT(27), '#ffd9b0', 'left', 6); contorno(c, `CA 21   PV ${v}/372`, x + W - 4, y - 14, NUM(27), PAPEL, 'right', 6);
    c.fillStyle = 'rgba(12,6,28,.88)'; rr(c, x - 4, y - 4, W + 8, 26, 9); c.fill(); c.lineWidth = 2.5; c.strokeStyle = OURO; c.stroke();
    const barra = (n, cor) => { if (n <= 0) return; c.fillStyle = cor; rr(c, x, y, Math.max(8, W * n / 372), 18, 6); c.fill(); };
    barra(lento, '#ffe3b8'); const g = c.createLinearGradient(0, y, 0, y + 18); g.addColorStop(0, '#ff6a4a'); g.addColorStop(1, '#b3152c'); barra(v, g);
    // estados do dragão
    let px = x; for (const e of this.ev.estados) { const k = E.volta(entre(t, e.t, e.t + 0.35)) * (1 - entre(t, (e.fim ?? 1e9) - 0.3, e.fim ?? 1e9)); if (t < e.t || k <= 0) continue; c.font = NUM(21); const w = c.measureText(e.nome).width + 40; c.save(); c.globalAlpha *= clamp(k); c.translate(px + w / 2, y + 45); c.scale(k, k); c.fillStyle = 'rgba(14,7,32,.86)'; rr(c, -w / 2, -16, w, 32, 16); c.fill(); c.strokeStyle = e.cor; c.lineWidth = 2.5; c.stroke(); c.fillStyle = e.cor; c.beginPath(); c.arc(-w / 2 + 17, 0, 5.5, 0, 7); c.fill(); texto(c, e.nome, -w / 2 + 29, 7, NUM(21), PAPEL); c.restore(); px += (w + 10) * clamp(k); }
    // números de dano saltando ao lado da barra
    this.ev.pv.filter((e) => e.id === 'dragao' && t >= e.t && t < e.t + 1.5).forEach((e) => { const u = (t - e.t) / 1.5, k = E.volta(entre(u, 0, 0.16)); c.save(); c.globalAlpha *= 1 - entre(u, 0.75, 1); c.translate(V ? x + W - 70 : x + W + 74, y + (V ? 96 : 24) - 24 * u); c.scale(k, k); contorno(c, e.d ? `${e.d}` : e.tipo, 0, 0, NUM(e.d ? (e.grande ? 84 : 58) : 40), e.d ? DANO[e.tipo] ?? '#fff' : '#ffb04a', 'center', 10); c.restore(); });
    c.restore();
  }

  grupo(c, t, f) {
    const L = [['aerendir', 25], ['kiran', 24], ['amom', 20], ['bromm', 24], ['khaeron', 21], ['iris', 14], ['ceelyn', 17]], V = this.vert, W = 240, x0 = V ? 24 : 960 - L.length * W / 2, desce = 90 * (1 - f);
    const [g0, g1, gw] = V ? [1240, 1920, 1080] : [940, 1080, 1920], g = c.createLinearGradient(0, g0, 0, g1); g.addColorStop(0, 'rgba(8,4,22,0)'); if (V) g.addColorStop(0.45, 'rgba(8,4,22,.7)'); g.addColorStop(1, 'rgba(8,4,22,.86)'); c.fillStyle = g; c.fillRect(0, g0, gw, g1 - g0);
    const fala = this.falando(t); L.forEach(([id, max], i) => {
      const x = x0 + (V ? (i % 4) * W + (i > 3 ? W / 2 : 0) : i * W), y = (V ? MESA.grupo[i > 3 ? 1 : 0] : 1002) + desce, urso = id === 'bromm' && t >= this.ev.urso[0] && t < this.ev.urso[1], pv = urso ? this.pv('urso', t, 34) : this.pv(id, t, max), m = urso ? 34 : max, temp = id === 'khaeron' ? this.pv('khaeron-temp', t, 0).v : 0;
      const caiu = this.ev.caidos.findLast((e) => e.id === id && e.t <= t), no_chao = caiu && !caiu.sobe;
      const ev = this.ev.pv.findLast((e) => e.id === (urso ? 'urso' : id) && e.t <= t && t < e.t + 1.4), dói = ev && ev.d < 0 && t - ev.t < 0.4 ? Math.sin(t * 80) * 6 * (1 - (t - ev.t) / 0.4) : 0, cor = COR[id], vivo = fala?.quem === id;
      c.save(); c.translate(dói, vivo ? -5 : 0);
      c.fillStyle = 'rgba(14,7,32,.8)'; rr(c, x + 34, y - 20, W - 46, 58, 13); c.fill(); c.lineWidth = vivo ? 3.5 : 2; c.strokeStyle = vivo ? cor : 'rgba(227,189,106,.55)'; c.stroke();
      c.filter = no_chao ? 'grayscale(1) brightness(0.45)' : 'none'; c.drawImage(this.retrato(urso ? 'urso-marrom' : id), x, y - 27, 72, 72); c.filter = 'none'; c.beginPath(); c.arc(x + 36, y + 9, 35, 0, 7); c.lineWidth = vivo ? 5 : 3.5; c.strokeStyle = cor; c.stroke();
      texto(c, urso ? 'Urso' : NOME[id], x + 80, y + 2, NUM(V ? 27 : 21), PAPEL); texto(c, no_chao ? 'caído' : `${pv.v}${temp ? '+' + temp : ''}`, x + W - 21, y + (V ? 29 : 2), NUM(V ? 26 : 21), no_chao || pv.v / m < 0.5 ? '#ff8d7d' : PAPEL, 'right');
      
      const bw = V ? (temp || no_chao ? 70 : 98) : W - 101, by = y + (V ? 14 : 13); c.fillStyle = 'rgba(0,0,0,.55)'; rr(c, x + 80, by, bw, 13, 6); c.fill(); if (pv.lento > pv.v) { c.fillStyle = '#ffe3b8'; rr(c, x + 80, by, bw * pv.lento / m, 13, 6); c.fill(); }
      if (pv.v > 0 && !no_chao) { const k = pv.v / m; c.fillStyle = k > 0.5 ? '#6fcf6a' : k > 0.25 ? '#f0b84a' : '#ef5a4a'; rr(c, x + 80, by, Math.max(8, bw * k), 13, 6); c.fill(); } if (temp) { c.fillStyle = '#8fe4ff'; rr(c, x + 80, by - 1, bw * temp / m, 6, 3); c.fill(); }
      if (ev && ev.d) { const u = (t - ev.t) / 1.4; c.globalAlpha *= 1 - entre(u, 0.7, 1); contorno(c, `${ev.d > 0 ? '+' : ''}${ev.d}`, x + (V ? 36 : 150), V ? y + 24 - 14 * E.out(u) : y - 30 - 26 * E.out(u), NUM(44), ev.d > 0 ? DANO.cura : DANO[ev.tipo] ?? '#fff', 'center', 8); }
      c.restore();
    });
  }

  falando(t) { return this.ev.falas.findLast((q) => t >= q.t && t < q.t + q.dur); }
  legenda(c, t, f) {
    const q = this.ev.falas.findLast((k) => t >= k.t - 0.05 && t < k.t + k.dur + 0.35); if (!q) return;
    const id = q.quem === 'dragao-vermelho-escarlate' ? 'dragao' : q.quem, y = lerp(1034, 948, f), al = c.globalAlpha; c.globalAlpha = E.out(entre(t, q.t - 0.05, q.t + 0.12)) * (1 - entre(t, q.t + q.dur + 0.15, q.t + q.dur + 0.35));
    if (this.vert) { // nome em cima, texto em até duas linhas, rosto à esquerda
      const rosto = !q.quem.startsWith('dragao'), x0 = MESA.esq + (rosto ? 186 : 0), l = quebra(c, q.texto, TXT(46), MESA.esq + MESA.larg - x0), y0 = MESA.fala - (l.length > 1 ? 24 : 6);
      contorno(c, NOME[q.quem], x0, y0, NUM(38), COR[id], 'left', 9); l.forEach((s, i) => contorno(c, s, x0, y0 + 46 + i * 46, TXT(46), '#fffaf0', 'left', 10));
      if (rosto) this.falante(c, q, t, MESA.esq + 86, MESA.fala + 4); c.globalAlpha = al; return;
    }
    const n = NOME[q.quem] + ':', fn = NUM(36), ft = TXT(38); c.font = fn; const a = c.measureText(n).width; c.font = ft; const b = c.measureText(q.texto).width, x = 960 - (a + 14 + b) / 2;
    contorno(c, n, x, y, fn, COR[id], 'left', 8); contorno(c, q.texto, x + a + 14, y, ft, '#fffaf0', 'left', 8);
    if (!q.quem.startsWith('dragao')) this.falante(c, q, t, x - 118, y - 62); // o dragão já aparece enorme; os outros nem sempre estão no quadro
    c.globalAlpha = al;
  }

  /** Close de quem fala, com a boca acompanhando a voz. */
  falante(c, q, t, cx, cy) {
    const R = 92, N = 2 * R, el = this.el, virou = q.quem === 'bromm' && t >= this.ev.urso[0] && t < this.ev.urso[1];
    const v = q.env?.[Math.floor((t - q.t) * FPS)] ?? 0, boca = v > 0.1 ? { forma: v < 0.35 ? 'o' : 'aberta', abertura: 0.25 + 0.75 * v, fala: true } : { forma: 'neutra', abertura: 0 };
    const img = (this.tela2 ??= new OffscreenCanvas(N, N)), k = img.getContext('2d'); k.setTransform(1, 0, 0, 1, 0, 0); k.clearRect(0, 0, N, N); k.save(); k.beginPath(); k.arc(R, R, R, 0, 7); k.clip();
    const g = k.createLinearGradient(0, 0, 0, N); g.addColorStop(0, '#5a4c92'); g.addColorStop(1, '#251a45'); k.fillStyle = g; k.fillRect(0, 0, N, N);
    if (virou) this.urso(k, N, 22 * v);
    else {
      const a = el.ancoras(q.quem, { x: 0, y: 0, pose: {} }), s = N * 0.95 / (Math.abs(a.cabeca[1] - a.topo[1]) * 2); k.translate(R, R * 1.02); k.scale(s, s); k.translate(-(a.cabeca[0] * 0.3 + a.boca[0] * 0.7), -(a.cabeca[1] * 0.45 + a.boca[1] * 0.55));
      el.desenhar(k, q.quem, { x: 0, y: 0, pose: {}, expr: { ...el.expr.determinacao, boca }, ocultar: ['mao-R', 'mao-L'], pano: { vento: 0, onda: 0 } });
    }
    k.restore();
    c.drawImage(img, cx - R, cy - R, N, N); c.beginPath(); c.arc(cx, cy, R, 0, 7); c.lineWidth = 6; c.strokeStyle = COR[q.quem]; c.stroke();
  }

  /** Carta: { t, dur, lado:'e'|'d', quem, titulo, sub, regra, rolagens:[{ rot, d20:[..], usa, bonus, alvo, contra, ok, em }], dano:{ em, dados:[[faces,valor]], mais, total, tipo, vezes }, linhas } */
  carta(c, u, k) {
    const cor = COR[k.quem] ?? OURO, W = k.larg ?? 560, x = k.lado === 'v' ? 0 : k.lado === 'e' ? 44 : 1920 - 44 - W, al0 = c.globalAlpha, inn = E.volta(entre(u, 0, 0.35)), out = E.in(entre(u, k.dur - 0.28, k.dur)), dx = (k.lado === 'd' ? 1 : -1) * (1 - inn + out) * 220;
    const regra = k.regra ? quebra(c, k.regra, TXT(25), W - 56) : [], nr = k.rolagens?.length ?? 0, hR = nr > 1 ? 62 : 104, nl = k.linhas?.length ?? 0;
    const H = 92 + nr * hR + (k.dano ? 88 : 0) + nl * 42 + (regra.length ? regra.length * 29 + 18 : 0) + 10; let y = k.lado === 'v' ? -H : (k.y ?? 520) - H / 2;
    c.save(); c.globalAlpha = clamp(entre(u, 0, 0.2)) * (1 - out); c.translate(dx, 0);
    c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 26; c.shadowOffsetY = 8; const g = c.createLinearGradient(0, y, 0, y + H); g.addColorStop(0, 'rgba(38,24,72,.95)'); g.addColorStop(1, 'rgba(16,9,36,.95)'); c.fillStyle = g; rr(c, x, y, W, H, 18); c.fill(); c.shadowColor = 'transparent';
    c.lineWidth = 3; c.strokeStyle = OURO; c.stroke(); c.save(); rr(c, x, y, W, H, 18); c.clip(); c.fillStyle = cor; c.fillRect(x, y, 9, H); c.restore();
    texto(c, k.titulo, x + 28, y + 42, TIT(k.titulo.length > 22 ? 26 : 31), '#ffe9b8'); texto(c, k.sub ?? '', x + 28, y + 72, NUM(23), cor); y += 92;
    for (const r of k.rolagens ?? []) {
      const ru = u - (r.em ?? 0.8), gira = ru < 0, ap = clamp((ru + 0.75) / 0.25), R = nr > 1 ? 25 : 40, cy = y + hR / 2 - 4; let xx = x + 34 + R;
      if (ap > 0) { c.globalAlpha *= ap; const faces = r.faces ?? 20, ds = r.d; ds.forEach((v, i) => { const s = Math.floor(u * 16) + i * 7, val = gira ? 1 + ((s * 7919 + i * 31) % faces) : v, fora = !gira && r.usa !== undefined && i !== r.usa; dado(c, xx, cy - (gira ? Math.abs(Math.sin(u * 14 + i)) * 12 : 0), R * (gira ? 1 : 1 + 0.3 * Math.exp(-ru * 9)), faces, val, gira ? u * 13 + i : 0, fora ? '#4a4268' : v === faces && !gira && faces === 20 ? '#ffb52e' : cor, { apaga: fora, borda: v === faces && !gira && faces === 20 ? '#fff0b0' : undefined }); xx += R * 2.2; });
        if (!gira) { const base = cy + (nr > 1 ? 9 : 2), fs = nr > 1 ? 27 : 31; c.font = NUM(fs); const s = `${r.bonus ? `+ ${r.bonus} = ${r.d[r.usa ?? 0] + r.bonus}` : r.bonus === 0 ? `+ 0 = ${r.d[r.usa ?? 0]}` : ''}${r.contra ? `  contra ${r.contra}` : ''}`; texto(c, s, xx - 4, base, NUM(fs), PAPEL); const cs = r.cor ?? (r.ok ? '#a6f07c' : '#ff8d7d'), k2 = E.volta(entre(ru, 0.1, 0.35)); c.save(); if (nr > 1) { texto(c, r.res, x + W - 26, base, NUM(26), cs, 'right'); } else { texto(c, r.res, xx - 4, base + 32, NUM(28 * Math.max(0.6, k2)), cs); } c.restore(); }
        c.globalAlpha = clamp(entre(u, 0, 0.2)) * (1 - out); }
      y += hR;
    }
    if (k.dano) { const d = k.dano, du = u - (d.em ?? 1.2), a = clamp(du / 0.2); if (a > 0) { c.save(); c.globalAlpha *= a; let xx = x + 58; const cy = y + 34; d.dados.forEach(([fa, v]) => { dado(c, xx, cy, 25 * (1 + 0.4 * Math.exp(-du * 9)), fa, v, 0, DANO[d.tipo] === '#e8edf8' ? '#7f7aa8' : DANO[d.tipo] ?? cor); xx += 58; }); const mais = d.mais ? `+ ${d.mais} ` : ''; texto(c, `${mais}${d.vezes ? `× ${d.vezes} ` : ''}=`, xx - 20, cy + 10, NUM(31), PAPEL); c.font = NUM(31); const w = c.measureText(`${mais}${d.vezes ? `× ${d.vezes} ` : ''}=`).width; const kk = 1 + 0.5 * Math.exp(-Math.max(0, du - 0.15) * 8); texto(c, String(d.total), xx - 8 + w, cy + 13, NUM(46 * kk), DANO[d.tipo] ?? '#fff'); c.font = NUM(46); texto(c, d.rot ?? d.tipo, xx + 4 + w + c.measureText(String(d.total)).width, cy + 10, NUM(25), DANO[d.tipo] ?? '#fff'); c.restore(); } y += 88; }
    for (const l of k.linhas ?? []) { const a = clamp((u - l.em) / 0.18); if (a > 0) { c.save(); c.globalAlpha *= a; texto(c, l.txt, x + 28 + 26 * (1 - E.out(a)), y + 26, NUM(25), PAPEL); texto(c, l.val, x + W - 26, y + 26, NUM(27), l.cor ?? '#fff', 'right'); c.restore(); } y += 42; }
    if (regra.length) { c.strokeStyle = 'rgba(227,189,106,.35)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x + 28, y + 2); c.lineTo(x + W - 28, y + 2); c.stroke(); regra.forEach((s, i) => texto(c, s, x + 28, y + 32 + i * 29, TXT(25), '#d9cdf0')); }
    c.restore(); c.globalAlpha = al0; return H;
  }
}
