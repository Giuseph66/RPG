// Palco: câmera, ordem de desenho, luz por ator (ambiente + recorte), contorno mágico e acabamento.
import { Elenco, entre, lerp } from '/skill/rpg-visual-studio/scripts/lib/anima.mjs';
import { enquadrar } from './vertical.mjs';

const nova = (W, H) => { const k = new OffscreenCanvas(W, H); return [k, k.getContext('2d')]; };
export const LUZ = { amb: '#6f74b8', forca: 0.42, rim: '#9fd6ff', rimF: 0.5, dir: -1 };

export class Palco {
  constructor(dados, W, H) {
    this.expr = dados.expressoes;
    this.el = new Elenco(dados); this.W = W; this.H = H; this.vert = H > W; // tela lógica: 1920×1080 ou 1080×1920
    [this.VW, this.VH] = this.vert ? [1080, 1920] : [1920, 1080]; this.CX = this.VW / 2; this.CY = this.VH / 2; this.S = W / this.VW;
    [this.A, this.a] = nova(W, H); [this.B, this.b] = nova(W, H); [this.C, this.c] = nova(W, H);
  }

  comecar(ctx, cam, t, luz = {}) {
    if (this.vert) { cam = enquadrar(this.plano.nome, this.plano.t, cam); this.CY = cam.cy; }
    this.ctx = ctx; this.t = t; this.luz = { ...LUZ, ...luz }; this.itens = []; this.presentes = new Set();
    const tr = cam.treme ?? 0, s = Math.floor(t * 24);
    const r = (k) => Math.sin(s * 12.9898 * k + k * 78.233) * Math.cos(s * 4.137 * k);
    this.cam = { x: cam.x + r(1.3) * tr / cam.z, y: cam.y + r(2.1) * tr / cam.z, z: cam.z, rot: (cam.rot ?? 0) + r(3.7) * tr * 0.0006 };
  }

  /** Transformação da câmera; p = paralaxe da camada (1 = plano dos atores). */
  camera(c, p = 1) {
    const { x, y, z, rot } = this.cam, S = this.S, zp = p === 1 ? z : 0.62 * (z / 0.62) ** (0.35 + 0.65 * p);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.translate(this.CX * S, this.CY * S); c.rotate(rot); c.scale(zp * S, zp * S);
    c.translate(-x * p, -(p < 1 ? lerp(-620, y, 0.35 + 0.65 * p) : y));
  }
  tela(c = this.ctx) { c.setTransform(this.S, 0, 0, this.S, 0, 0); }
  naTela([x, y]) { const { x: cx, y: cy, z } = this.cam; return [this.CX + (x - cx) * z, this.CY + (y - cy) * z]; }

  /** Enfileira um desenho livre em coordenadas do mundo. */
  fx(z, f) { this.itens.push({ z, f }); }

  /** Enfileira um ator. Retorna âncoras (humanoide) ou pontos (criatura) no mundo. */
  ator(id, o) {
    if (this.presentes.has(id) && !o.eco) throw new Error(`ator repetido no quadro: ${id}`);
    if (!o.eco) this.presentes.add(id);
    // Forma Selvagem: Bromm e o urso são a mesma pessoa, nunca aparecem juntos
    if (this.presentes.has('bromm') && this.presentes.has('urso-marrom')) throw new Error('Bromm e a forma de urso no mesmo quadro');
    const criatura = this.el.ent[id].tipo === 'criatura';
    o = { t: this.t, ...o };
    // boca acompanha a voz: humanoide abre os lábios; dragão e urso mexem a mandíbula
    const fala = !o.eco && this.boca && (this.boca.quem === id || (this.boca.quem === 'bromm' && id === 'urso-marrom')) ? this.boca.v : null;
    if (fala !== null) {
      if (id.startsWith('dragao')) o.pose = { ...o.pose, mandibula: (o.pose?.mandibula ?? 3) + 24 * fala };
      else if (criatura) o.pose = { ...o.pose, boca: (o.pose?.boca ?? 0) + 22 * fala };
      else { const base = (typeof o.expr === 'string' ? this.expr[o.expr] : o.expr) ?? {}; o.expr = { ...base, boca: fala > 0.1 ? { forma: fala < 0.35 ? 'o' : 'aberta', abertura: 0.25 + 0.75 * fala, fala: true } : { forma: 'neutra', abertura: 0 } }; }
    }
    let r, svg = null;
    if (criatura) {
      svg = this.el.svg(id, o); const k = o.esc ?? 1, m = o.vista === 'lado-esq' ? -1 : 1;
      r = { k, m, H: svg.anat.H }; for (const [n, q] of Object.entries(svg.anat.pontos ?? {})) r[n] = [o.x + q[0] * m * k, (o.y ?? 0) + q[1] * k];
    } else r = this.el.ancoras(id, o);
    this.itens.push({ z: o.z ?? o.y ?? 0, id, o, svg });
    return r;
  }

  render() {
    this.itens.sort((a, b) => a.z - b.z);
    for (const i of this.itens) { if (i.f) { this.camera(this.ctx); this.ctx.save(); i.f(this.ctx); this.ctx.restore(); } else this.pintarAtor(i); }
    this.itens = [];
  }

  pintarAtor({ id, o, svg }) {
    const { a, b, c, A, B, C, W, H, ctx } = this, L = { ...this.luz, ...(o.luz ?? {}) }, z = this.cam.z * this.S;
    if (o.sombra !== 0 && !o.eco) {
      const larg = (id.startsWith('dragao') ? 900 : id === 'urso-marrom' ? 260 : 105) * (o.esc ?? 1) * (1 - Math.min(0.6, (o.voo ?? 0) / 900));
      this.camera(ctx); ctx.fillStyle = `rgba(8,5,22,${0.42 * (o.sombra ?? 1)})`; ctx.beginPath(); ctx.ellipse(o.x, (o.y ?? 0) + 4, larg, larg * 0.13, 0, 0, 7); ctx.fill();
    }
    for (const k of [a, b, c]) { k.setTransform(1, 0, 0, 1, 0, 0); k.globalCompositeOperation = 'source-over'; k.globalAlpha = 1; }
    a.clearRect(0, 0, W, H); this.camera(a);
    if (svg) { a.save(); a.translate(o.x, o.y ?? 0); a.scale((o.esc ?? 1) * (o.ex ?? 1), (o.esc ?? 1) * (o.ey ?? 1)); this.el.constructor.pintarSvg(a, svg); a.restore(); } else this.el.desenhar(a, id, o);
    a.setTransform(1, 0, 0, 1, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const silhueta = (cor) => { b.globalCompositeOperation = 'copy'; b.drawImage(A, 0, 0); b.globalCompositeOperation = 'source-in'; b.fillStyle = cor; b.fillRect(0, 0, W, H); b.globalCompositeOperation = 'source-over'; };
    if (o.eco) { silhueta(o.eco); ctx.globalAlpha = o.alfa ?? 0.3; ctx.drawImage(B, 0, 0); ctx.globalAlpha = 1; return; }
    if (o.aura) { // contorno luminoso (Fogo das Fadas, maldição)
      silhueta(o.aura.cor); const n = 14;
      for (const [r, al] of [[26, 0.1], [15, 0.2], [7, 0.8]]) { ctx.globalAlpha = al * (o.aura.f ?? 1); for (let i = 0; i < n; i++) ctx.drawImage(B, Math.cos(i / n * 6.283) * r * z * 1.6, Math.sin(i / n * 6.283) * r * z * 1.6); }
      ctx.globalAlpha = 1;
    }
    // ambiente: multiplica e devolve o recorte do ator
    b.globalCompositeOperation = 'copy'; b.drawImage(A, 0, 0);
    b.globalCompositeOperation = 'multiply'; b.globalAlpha = L.forca; b.fillStyle = L.amb; b.fillRect(0, 0, W, H); b.globalAlpha = 1;
    if (L.quente) { // clarão direcional (fogo, magia)
      const [gx, gy] = this.naTela(L.quente.p).map((v) => v * this.S), g = b.createRadialGradient(gx, gy, 0, gx, gy, L.quente.r * z);
      g.addColorStop(0, L.quente.cor); g.addColorStop(1, 'rgba(0,0,0,0)'); b.globalCompositeOperation = 'screen'; b.globalAlpha = L.quente.f; b.fillStyle = g; b.fillRect(0, 0, W, H); b.globalAlpha = 1;
    }
    if (o.branco) { b.globalCompositeOperation = 'source-over'; b.fillStyle = o.corBranco ?? '#fff'; b.globalAlpha = o.branco; b.fillRect(0, 0, W, H); b.globalAlpha = 1; }
    b.globalCompositeOperation = 'destination-in'; b.drawImage(A, 0, 0);
    ctx.globalAlpha = o.alfa ?? 1; ctx.drawImage(B, 0, 0);
    // recorte de luz na borda voltada para a fonte
    if (L.rimF > 0.02) {
      const d = Math.max(1.2, 6 * z) * L.dir;
      c.globalCompositeOperation = 'copy'; c.drawImage(A, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = L.rim; c.fillRect(0, 0, W, H);
      c.globalCompositeOperation = 'destination-out'; c.drawImage(A, -d, Math.abs(d) * 0.55); c.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = L.rimF * (o.alfa ?? 1); ctx.globalCompositeOperation = 'screen'; ctx.drawImage(C, 0, 0); ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 1;
  }

  acabamento({ vinheta = 0.55, faixa = 0, preto = 0, clarao = 0, corClarao = '#fff' } = {}) {
    const c = this.ctx, { VW, VH } = this; this.tela(c);
    const g = c.createRadialGradient(VW / 2, VH / 2 - 20, 560, VW / 2, VH / 2, 1230); g.addColorStop(0, 'rgba(6,3,20,0)'); g.addColorStop(1, `rgba(6,3,20,${vinheta})`); c.fillStyle = g; c.fillRect(0, 0, VW, VH);
    if (clarao > 0.01) { c.globalAlpha = Math.min(1, clarao); c.fillStyle = corClarao; c.fillRect(0, 0, VW, VH); c.globalAlpha = 1; }
    if (faixa > 0) { c.fillStyle = '#000'; c.fillRect(0, 0, VW, 118 * faixa); c.fillRect(0, VH - 118 * faixa, VW, 118 * faixa); }
    if (preto > 0) { c.globalAlpha = Math.min(1, preto); c.fillStyle = '#000'; c.fillRect(0, 0, VW, VH); c.globalAlpha = 1; }
  }
}
export { entre };
