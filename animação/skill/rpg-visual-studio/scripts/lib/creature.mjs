// Criaturas não humanoides, vista lateral (olhando para +x), chão em y = 0.
// Planos corporais implementados:
//   quadrupede: canino, urso, felino, cervo, suíno (cabeça, patas, cauda e
//               adornos configuráveis: galhada, juba, presas, corcova, papada)
//   dragao:     coluna contínua, asas com membrana, pernas com IK (dragao.mjs)
//   aracnideo:  cefalotórax + abdômen + 8 patas de 3 segmentos (IK de 2 ossos)
// Cada parte móvel é um grupo com pivô (rotate) para animação.
import { Ctx } from './draw.mjs';
import { rr, ell, capsule, tpath, mix, n, PX_POR_CM, rng } from './util.mjs';
import { CUSTOM } from './criaturas/index.mjs';
import { dragao } from './dragao.mjs';

const SOMBRA = (c) => mix(c, '#1e1830', 0.26);
const TINT = { cor: '#2a2340', forca: 0.28 };
const S = (d, k, dx = 0, dy = 0) => tpath(d, { sx: k, sy: k, dx, dy });
// utilidades entregues aos módulos de ajuste por criatura (criaturas/<id>.mjs)
const UTIL = { rr, ell, capsule, tpath, mix, n, S, SOMBRA, rng, fita: (...a) => fita(...a) };

// ---- fita afunilada ao longo de uma cúbica (caudas, tentáculos, rabos)
// P = 4 pontos [x,y]; w(t) = meia-largura; retorna { L, R, eixo, tan } (amostras)
const cub = (P, t) => { const m = 1 - t; return [0, 1].map((k) => m * m * m * P[0][k] + 3 * m * m * t * P[1][k] + 3 * m * t * t * P[2][k] + t * t * t * P[3][k]); };
function fita(P, w, N = 28) {
  const L = [], R = [], eixo = [], tan = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, [x, y] = cub(P, t);
    const [xa, ya] = cub(P, Math.max(0, t - 0.01)), [xb, yb] = cub(P, Math.min(1, t + 0.01));
    const l = Math.hypot(xb - xa, yb - ya) || 1, dx = (xb - xa) / l, dy = (yb - ya) / l;
    const ww = w(t);
    eixo.push([x, y]); tan.push([dx, dy]);
    L.push([x - dy * ww, y + dx * ww]); R.push([x + dy * ww, y - dx * ww]);
  }
  return { L, R, eixo, tan };
}
// franja de pelo (dente de serra): cada tufo cobre `passo` amostras; base larga, ponta varrida para a ponta da fita
function franja(lado, F, sinal, i0, i1, amp, passo = 3, R0 = null) {
  const out = [];
  let i = 0;
  while (i < lado.length) {
    out.push(lado[i]);
    if (i >= i0 && i + passo <= Math.min(i1, lado.length - 1)) {
      const j = i + passo, [dx, dy] = F.tan[j], k = amp * (0.75 + 0.5 * (R0 ? R0() : 0.5));
      const [x, y] = lado[j];
      out.push([x + sinal * dy * k + dx * k * 0.8, y - sinal * dx * k + dy * k * 0.8]);
      // volta para dentro (meia amostra antes do próximo tufo) — dá o "V" entre tufos
      const [mx, my] = lado[j];
      out.push([mx - sinal * dy * k * 0.15, my + sinal * dx * k * 0.15]);
      i = j + 1;
      continue;
    }
    i++;
  }
  return out;
}
const pl = (pts) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${n(x)},${n(y)}`).join(' ');

export const PLANOS_CORPORAIS = ['quadrupede', 'aracnideo', 'dragao'];

export function renderCriatura(Cr, opts = {}) {
  const vista = opts.vista ?? 'lado-dir';
  if (!PLANOS_CORPORAIS.includes(Cr.corpo)) throw new Error(`plano corporal não implementado: ${Cr.corpo}`);
  if (!vista.startsWith('lado')) throw new Error(`criatura: só vistas laterais implementadas (pedido: ${vista})`);
  const ctx = opts.ctx ?? new Ctx(opts.prefixo ?? `${Cr.id}-`, opts.estilo);
  ctx.escala = opts.escala ?? 1;
  const avisos = [];
  if (opts.pose && !opts.pose.vistas?.lado) avisos.push(`pose "${opts.pose.id}" sem vista lateral; usando repouso`);
  if (opts.pose?.corpo && opts.pose.corpo !== Cr.corpo) avisos.push(`pose "${opts.pose.id}" é de ${opts.pose.corpo}, não de ${Cr.corpo}`);
  const r = Cr.corpo === 'dragao' ? dragao(ctx, Cr, opts) : Cr.corpo === 'aracnideo' ? aracnideo(ctx, Cr, opts) : quadrupede(ctx, Cr, opts);
  const espelho = vista === 'lado-esq' ? ' transform="scale(-1,1)"' : '';
  const svg = `<g id="${ctx.id('personagem')}" data-criatura="${Cr.id}" data-origem="${Cr.origem?.personagem ?? ''}" data-vista="${vista}" data-pose="${opts.pose?.id ?? 'repouso'}"${espelho}>${r.svg}</g>`;
  return { svg, ctx, avisos, anat: r.anat };
}

// ================================================================== QUADRÚPEDE
const CABECAS = {
  canino: {
    forma: 'M-0.9,0.1 C-0.95,-0.7 -0.2,-1.0 0.4,-0.72 C0.8,-0.52 1.2,-0.32 1.62,-0.2 C1.76,-0.12 1.76,0.14 1.6,0.2 C1.2,0.36 0.7,0.56 0.3,0.66 C-0.3,0.8 -0.85,0.6 -0.9,0.1 Z',
    focinho: 'M0.5,0.18 C0.9,0.1 1.3,0.06 1.6,0.12 C1.5,0.3 1.0,0.48 0.4,0.6 C0.2,0.5 0.3,0.3 0.5,0.18 Z',
    orelha: 'M-0.42,-0.7 L-0.2,-1.62 L0.22,-0.82 Z', orelhaDentro: 'M-0.3,-0.78 L-0.18,-1.3 L0.06,-0.84 Z',
    olho: [0.36, -0.34], nariz: [1.62, -0.06, 0.16, 0.12], boca: 'M0.7,0.32 Q1.1,0.28 1.5,0.2',
  },
  urso: {
    forma: 'M-0.9,0.1 C-0.95,-0.8 -0.1,-1.05 0.5,-0.72 C0.8,-0.56 1.1,-0.46 1.3,-0.3 C1.46,-0.14 1.46,0.2 1.24,0.3 C0.9,0.5 0.5,0.7 0.0,0.75 C-0.5,0.76 -0.85,0.5 -0.9,0.1 Z',
    focinho: 'M0.55,-0.2 C0.85,-0.36 1.3,-0.3 1.4,-0.05 C1.42,0.2 1.1,0.36 0.7,0.44 C0.45,0.36 0.36,0.0 0.55,-0.2 Z',
    orelha: 'M-0.62,-0.78 C-0.7,-1.18 -0.2,-1.26 -0.1,-0.86 Z', orelhaDentro: 'M-0.5,-0.82 C-0.54,-1.06 -0.26,-1.1 -0.2,-0.88 Z',
    olho: [0.32, -0.38], nariz: [1.36, -0.12, 0.13, 0.11], boca: 'M0.8,0.3 Q1.05,0.3 1.25,0.18',
  },
  felino: {
    forma: 'M-0.85,0.0 C-0.85,-0.75 -0.1,-0.95 0.5,-0.7 C0.85,-0.5 1.06,-0.26 1.06,0.0 C1.06,0.3 0.8,0.55 0.4,0.62 C-0.2,0.72 -0.85,0.5 -0.85,0.0 Z',
    focinho: 'M0.55,0.0 C0.8,-0.08 1.04,0.0 1.04,0.14 C1.0,0.36 0.7,0.5 0.42,0.5 C0.34,0.32 0.4,0.1 0.55,0.0 Z',
    orelha: 'M-0.46,-0.66 C-0.5,-1.1 -0.26,-1.24 0.08,-0.84 Z', orelhaDentro: 'M-0.38,-0.72 C-0.4,-1.0 -0.26,-1.06 -0.04,-0.84 Z',
    olho: [0.42, -0.3], nariz: [1.0, -0.04, 0.09, 0.07], boca: 'M0.72,0.28 Q0.86,0.32 0.98,0.2', bigodes: true,
  },
  cervo: {
    forma: 'M-0.7,-0.1 C-0.7,-0.7 0.0,-0.86 0.5,-0.6 C1.0,-0.45 1.6,-0.35 1.9,-0.15 C2.0,0.0 1.96,0.26 1.76,0.3 C1.2,0.4 0.6,0.56 0.1,0.6 C-0.45,0.6 -0.7,0.36 -0.7,-0.1 Z',
    focinho: 'M1.2,-0.18 C1.6,-0.24 1.94,-0.12 1.94,0.06 C1.9,0.26 1.6,0.32 1.2,0.36 Z',
    orelha: 'M-0.3,-0.6 C-0.8,-1.1 -1.3,-1.12 -1.42,-0.96 C-1.1,-0.7 -0.7,-0.5 -0.2,-0.44 Z', orelhaDentro: 'M-0.4,-0.62 C-0.8,-0.96 -1.12,-0.98 -1.22,-0.9 C-0.96,-0.7 -0.66,-0.56 -0.32,-0.52 Z',
    olho: [0.3, -0.3], nariz: [1.88, -0.02, 0.1, 0.09], boca: 'M1.3,0.3 Q1.6,0.28 1.82,0.2',
  },
  alce: {
    forma: 'M-0.7,-0.15 C-0.72,-0.72 0.0,-0.86 0.5,-0.62 C1.0,-0.5 1.5,-0.42 1.85,-0.22 C2.12,-0.06 2.12,0.42 1.84,0.52 C1.3,0.6 0.7,0.62 0.1,0.62 C-0.45,0.6 -0.7,0.34 -0.7,-0.15 Z',
    focinho: 'M1.3,-0.2 C1.8,-0.24 2.1,-0.02 2.08,0.24 C2.0,0.5 1.6,0.56 1.26,0.52 Z',
    orelha: 'M-0.3,-0.6 C-0.78,-1.0 -1.2,-1.0 -1.3,-0.86 C-1.04,-0.64 -0.66,-0.48 -0.2,-0.44 Z', orelhaDentro: 'M-0.4,-0.62 C-0.74,-0.88 -1.02,-0.88 -1.1,-0.8 C-0.88,-0.64 -0.62,-0.54 -0.32,-0.52 Z',
    olho: [0.28, -0.3], nariz: [1.98, 0.12, 0.09, 0.12], boca: 'M1.4,0.44 Q1.7,0.46 1.96,0.38',
    papada: 'M0.1,0.56 C0.2,1.0 0.1,1.5 0.0,1.7 C-0.12,1.5 -0.2,1.0 -0.16,0.58 Z',
  },
  suino: {
    forma: 'M-0.8,0.1 C-0.85,-0.75 -0.1,-0.9 0.5,-0.6 C1.0,-0.4 1.5,-0.26 1.76,-0.2 L1.8,0.36 C1.4,0.46 0.8,0.6 0.2,0.68 C-0.4,0.72 -0.78,0.5 -0.8,0.1 Z',
    focinho: null,
    orelha: 'M-0.3,-0.66 L-0.44,-1.18 L0.06,-0.76 Z', orelhaDentro: 'M-0.26,-0.72 L-0.34,-1.02 L-0.04,-0.78 Z',
    olho: [0.36, -0.3], nariz: [1.8, 0.08, 0.08, 0.27], boca: 'M0.8,0.44 Q1.2,0.42 1.6,0.34',
    presa: 'M1.28,0.36 C1.3,0.14 1.4,-0.04 1.52,-0.12 C1.5,0.06 1.46,0.24 1.42,0.4 Z',
  },
};

// tamanho relativo da cabeça e posição em relação à cernelha
const ARQUETIPO = {
  canino: { hr: 0.2, cab: [0.1, -0.12], pescoco: 0.3, prof: 0.46, pernaW: 0.14, recolhe: 0.32 },
  urso: { hr: 0.23, cab: [0.1, 0.16], pescoco: 0.36, prof: 0.58, pernaW: 0.21, recolhe: 0.04 },
  felino: { hr: 0.18, cab: [0.08, -0.04], pescoco: 0.3, prof: 0.44, pernaW: 0.14, recolhe: 0.3 },
  cervo: { hr: 0.14, cab: [0.08, -0.5], pescoco: 0.22, prof: 0.38, pernaW: 0.09, recolhe: 0.26 },
  alce: { hr: 0.2, cab: [0.12, -0.08], pescoco: 0.34, prof: 0.42, pernaW: 0.12, recolhe: 0.14 },
  suino: { hr: 0.24, cab: [0.04, 0.26], pescoco: 0.42, prof: 0.6, pernaW: 0.13, recolhe: 0 },
};

function galhada(ctx, tipo, k, cor) {
  // traço duplo: contorno escuro + osso claro por cima
  const lw = k * 0.16;
  let d;
  if (tipo === 'palmada') {
    const palma = 'M-0.1,-0.7 C-0.4,-1.0 -0.8,-1.2 -1.3,-1.3 L-1.55,-1.85 L-1.3,-1.6 L-1.2,-2.05 L-1.0,-1.7 L-0.8,-2.15 L-0.66,-1.72 L-0.42,-2.1 L-0.36,-1.66 L-0.1,-1.9 L-0.14,-1.42 C-0.1,-1.1 0.0,-0.9 0.1,-0.72 Z';
    return ctx.part('galhada', S(palma, k), cor, SOMBRA(cor), { lw: ctx.lw * 0.9, noRim: true })
      + ctx.part('galhada-ponta', S('M0.02,-0.76 C0.3,-1.0 0.5,-1.3 0.62,-1.58 L0.46,-1.5 L0.36,-1.1 Z', k), cor, SOMBRA(cor), { lw: ctx.lw * 0.8, noRim: true });
  }
  d = 'M0,-0.7 C-0.2,-1.3 -0.5,-1.9 -0.4,-2.5 M-0.16,-1.2 C0.1,-1.5 0.3,-1.7 0.36,-2.0 M-0.32,-1.75 C-0.05,-2.0 0.05,-2.2 0.04,-2.45 M-0.4,-2.2 C-0.7,-2.4 -0.8,-2.5 -0.86,-2.7';
  return ctx.stroke(S(d, k), lw + ctx.lw * 1.6, ctx.line) + ctx.stroke(S(d, k), lw, cor);
}

function quadrupede(ctx, Cr, opts) {
  const cus = CUSTOM[Cr.id] ?? {};
  // eslint-disable-next-line no-use-before-define
  // geo usa getters: pescoço/cabeça só existem depois de calculados (acessar antes lança erro)
  const api = (extra = {}) => ({ ctx, Cr, pal, ang, f, u: UTIL, geo: {
    get Hc() { return Hc; }, get Lc() { return Lc; }, get D() { return D; }, get topY() { return topY; }, get bellyY() { return bellyY; },
    get legTop() { return legTop; }, get legW() { return legW; }, get shX() { return shX; }, get hipX() { return hipX; }, get corcova() { return corcova; },
    get nx() { return nx; }, get ny() { return ny; }, get hx() { return hx; }, get hy() { return hy; }, get hr() { return hr; }, get chest() { return chest; }, get rump() { return rump; },
  }, ...extra });
  const K = PX_POR_CM * ctx.escala * (opts.ampliacao ?? 1);
  const f = Cr.forma ?? {};
  const tipo = f.cabeca ?? 'canino';
  const ar = { ...ARQUETIPO[tipo], ...(f.ajustes ?? {}) };
  const Hc = (Cr.dimensoes?.alturaCm ?? 80) * K;
  const Lc = (Cr.dimensoes?.comprimentoCm ?? 120) * K;
  const pal = Cr.paleta;
  const pel = pal.pelagem, pelS = pal.sombra ?? SOMBRA(pel), ventre = pal.ventre ?? mix(pel, '#ffffff', 0.25);
  const ang = { pescoco: 0, cauda: 0, cabeca: 0, ombroR: 0, cotoveloR: 0, ombroL: 0, cotoveloL: 0, quadrilR: 10, jarreteR: -18, quadrilL: 10, jarreteL: -18, raizDy: 0, raizRot: 0, ...(opts.pose?.vistas?.lado?.angulos ?? {}) };
  const near = opts.vista === 'lado-esq' ? 'L' : 'R', far = near === 'R' ? 'L' : 'R';
  const topY = -Hc;
  const D = Hc * ar.prof;
  const bellyY = topY + D;
  const legTop = topY + D * 0.55;
  const legLen = -legTop;
  const legW = Hc * ar.pernaW;
  const shX = Lc * 0.34, hipX = -Lc * 0.34;
  const corcova = f.corcova ? Hc * 0.12 : 0;
  const out = [];
  ctx.junta('corpo', null, [0, (topY + bellyY) / 2]);

  // ---- cauda
  // raiz: dentro da garupa (a base fica escondida sob o corpo, que é desenhado depois)
  const raizPadrao = { peluda: [-Lc * 0.46, topY + D * 0.3], tufo: [-Lc * 0.47, topY + D * 0.28] };
  const [cx0, cy0] = cus.caudaRaiz ? cus.caudaRaiz(api()) : (raizPadrao[f.cauda ?? 'peluda'] ?? [-Lc * 0.5, topY + D * 0.2]);
  ctx.junta('cauda', 'corpo', [cx0, cy0]);
  const c = Hc;
  const corCauda = f.cauda === 'branca' ? (pal.cauda ?? '#f2ece0') : pel;
  const caudaPeluda = () => {
    // cauda de canídeo: sai arqueada da garupa e cai em direção ao jarrete; fofa no meio, ponta afilada
    const k = f.caudaEscala ?? 1, amp = c * 0.06 * (f.caudaPelo ?? 1);
    const P = [[cx0 + c * 0.14, cy0 + c * 0.05], [cx0 - c * 0.16 * k, cy0 - c * 0.03], [cx0 - c * 0.36 * k, cy0 + c * 0.16 * k], [cx0 - c * 0.42 * k, cy0 + c * 0.6 * k]];
    const larg = c * 0.075 * (f.caudaLargura ?? 1);
    const F = fita(P, (t) => larg * (0.8 + 0.75 * Math.sin(Math.PI * Math.min(1, Math.pow(t, 0.7) * 0.92))) * (t > 0.78 ? 0.15 + 0.85 * (1 - t) / 0.22 : 1));
    const R0 = rng(f.caudaSemente ?? 7);
    const Nn = F.L.length - 1;
    const Lf = franja(F.L, F, -1, Math.round(Nn * 0.28), Nn - 2, amp, 4, R0);
    const Rf = franja(F.R, F, 1, Math.round(Nn * 0.5), Nn - 2, amp * 0.75, 4, R0);
    const [tx, ty] = F.eixo[Nn], [dx, dy] = F.tan[Nn];
    const ponta = [tx + dx * c * 0.05, ty + dy * c * 0.05];
    const d = pl([...Lf, ponta, ...Rf.reverse()]) + ' Z';
    // ponta escura recortada pela própria cauda (sem contorno próprio)
    let inner = '';
    const corPonta = pal.caudaPonta;
    if (corPonta) {
      const i0 = Math.round(Nn * 0.74), out = (pt, s, i) => [pt[0] + s * F.tan[i][1] * c * 0.2, pt[1] - s * F.tan[i][0] * c * 0.2];
      const zona = [...F.L.slice(i0).map((p, j) => out(p, -1, i0 + j)), [ponta[0] + dx * c * 0.1, ponta[1] + dy * c * 0.1], ...F.R.slice(i0).map((p, j) => out(p, 1, i0 + j)).reverse()];
      // borda irregular (franja da ponta)
      const [ax, ay] = F.eixo[i0], [bx, by] = F.tan[i0], w0 = larg * 1.6;
      const serra = [-1, -0.5, 0, 0.5, 1].map((s, j) => [ax - by * w0 * s + bx * c * (j % 2 ? -0.07 : 0), ay + bx * w0 * s + by * c * (j % 2 ? -0.07 : 0)]);
      inner = ctx.flat(pl([...serra, ...zona]) + ' Z', corPonta);
    }
    return ctx.part('cauda-forma', d, corCauda, SOMBRA(corCauda), { tex: 'cabelo', inner });
  };
  const caudaTufo = () => {
    // rabo fino de suíno: cai rente à garupa com leve dobra e termina num pincel de cerdas
    const k = f.caudaEscala ?? 1, w = c * 0.026 * (f.caudaLargura ?? 1);
    const P = [[cx0 + c * 0.08, cy0 + c * 0.02], [cx0 - c * 0.12 * k, cy0 - c * 0.03], [cx0 - c * 0.12 * k, cy0 + c * 0.14 * k], [cx0 - c * 0.15 * k, cy0 + c * 0.27 * k]];
    const F = fita(P, (t) => w * (1.25 - 0.45 * t), 20);
    const Nn = F.L.length - 1, [tx, ty] = F.eixo[Nn], [dx, dy] = F.tan[Nn];
    // pincel em gota: alarga depois da ponta do rabo e fecha em 3 pontas de cerdas
    const T = c * 0.17 * (f.caudaPelo ?? 1), W = w * 1.6, ux = dx, uy = dy, vx = -dy, vy = dx;
    const P2 = (u, v) => [tx + ux * u + vx * v, ty + uy * u + vy * v];
    const tufo = [[0.25, 1], [0.6, 0.9], [0.85, 0.5], [0.8, 0.28], [1.1, 0.02], [0.86, -0.18], [0.92, -0.38], [0.62, -0.88], [0.25, -1]].map(([u, v]) => P2(u * T, v * W));
    const d = pl([...F.L, ...tufo, ...F.R.slice().reverse()]) + ' Z';
    // cerdas escuras (cor da crina) recortadas pela silhueta
    const corT = pal.juba ?? mix(corCauda, '#000', 0.3);
    const zona = [[0.15, 2], [0.3, 0.6], [0.42, 0.75], [0.5, 0.05], [0.4, -0.5], [0.25, -2], [1.6, -2], [1.6, 2]].map(([u, v]) => P2(u * T, v * W));
    const inner = ctx.flat(pl(zona) + ' Z', corT);
    return ctx.part('cauda-forma', d, corCauda, SOMBRA(corCauda), { tex: 'cabelo', lw: ctx.lw * 0.85, inner });
  };
  const caudas = {
    curta: () => ell(cx0 - c * 0.05, cy0 + c * 0.02, c * 0.08, c * 0.07),
    branca: () => `M${n(cx0 + c * 0.02)},${n(cy0 - c * 0.01)} C${n(cx0 - c * 0.05)},${n(cy0 - c * 0.12)} ${n(cx0 - c * 0.13)},${n(cy0 - c * 0.11)} ${n(cx0 - c * 0.12)},${n(cy0 - c * 0.01)} C${n(cx0 - c * 0.1)},${n(cy0 + c * 0.05)} ${n(cx0 - c * 0.04)},${n(cy0 + c * 0.07)} ${n(cx0 + c * 0.02)},${n(cy0 + c * 0.04)} Z`,
    longa: () => `M${n(cx0 + c * 0.02)},${n(cy0 - c * 0.03)} C${n(cx0 - c * 0.5)},${n(cy0 + c * 0.1)} ${n(cx0 - c * 0.6)},${n(cy0 + c * 0.6)} ${n(cx0 - c * 0.9)},${n(cy0 + c * 0.5)} C${n(cx0 - c * 1.0)},${n(cy0 + c * 0.44)} ${n(cx0 - c * 0.98)},${n(cy0 + c * 0.36)} ${n(cx0 - c * 0.9)},${n(cy0 + c * 0.38)} C${n(cx0 - c * 0.62)},${n(cy0 + c * 0.46)} ${n(cx0 - c * 0.5)},${n(cy0 + c * 0.06)} ${n(cx0 + c * 0.02)},${n(cy0 + c * 0.06)} Z`,
  };
  const tipoCauda = f.cauda ?? 'peluda';
  const caudaForma = cus.cauda ? cus.cauda(api({ cx0, cy0, corCauda }))
    : tipoCauda === 'peluda' ? caudaPeluda()
    : tipoCauda === 'tufo' ? caudaTufo()
    : ctx.part('cauda-forma', (caudas[tipoCauda] ?? caudas.curta)(), corCauda, SOMBRA(corCauda), { tex: 'cabelo' });
  out.push(`<g id="${ctx.id('cauda')}" data-pivot="${n(cx0)},${n(cy0)}" transform="rotate(${n(ang.cauda)},${n(cx0)},${n(cy0)})">` + caudaForma + '</g>');

  // ---- patas
  const pata = (lado, frontal) => {
    const x = frontal ? shX : hipX;
    const up = legLen * 0.5, low = legLen * 0.5;
    const kA = frontal ? `ombro${lado}` : `quadril${lado}`, kB = frontal ? `cotovelo${lado}` : `jarrete${lado}`;
    const nome = `pata-${frontal ? 'dianteira' : 'traseira'}-${lado}`;
    ctx.junta(nome, 'corpo', [x, legTop]);
    let g = `<g id="${ctx.id(nome)}" data-pivot="${n(x)},${n(legTop)}" transform="rotate(${n(ang[kA])},${n(x)},${n(legTop)})">`;
    const sup = frontal
      ? tpath(capsule(up + legW * 0.5, legW * 1.35, legW * 0.95), { dx: x, dy: legTop - legW * 0.5 })
      : `M${n(x - legW * 1.25)},${n(legTop - legW * 0.8)} C${n(x + legW * 1.6)},${n(legTop - legW * 1.1)} ${n(x + legW * 1.3)},${n(legTop + up * 0.6)} ${n(x + legW * 0.5)},${n(legTop + up)} L${n(x - legW * 0.5)},${n(legTop + up)} C${n(x - legW * 1.3)},${n(legTop + up * 0.5)} ${n(x - legW * 1.6)},${n(legTop)} ${n(x - legW * 1.25)},${n(legTop - legW * 0.8)} Z`;
    g += ctx.part(`${nome}-sup`, sup, pel, pelS, { tex: 'cabelo' });
    const jy = legTop + up;
    g += `<g data-pivot="${n(x)},${n(jy)}" transform="rotate(${n(ang[kB])},${n(x)},${n(jy)})">`;
    const casco = f.patas === 'cascos';
    const lw2 = legW * (casco ? 0.62 : 0.82);
    g += ctx.part(`${nome}-inf`, tpath(capsule(low - legW * 0.2, legW * (frontal ? 1.0 : 0.95), lw2), { dx: x, dy: jy }), pel, pelS, { tex: 'cabelo' });
    const pe = jy + low;
    const extraPata = () => (cus.pata ? cus.pata(api({ nome, x, jy, pe, frontal, lado, legW })) : '');
    if (casco) {
      const cc = pal.cascos ?? '#2a2224';
      g += ctx.part(`${nome}-casco`, `M${n(x - lw2 * 0.62)},${n(pe - legW * 0.5)} L${n(x + lw2 * 0.62)},${n(pe - legW * 0.5)} L${n(x + lw2 * 0.9)},${n(pe)} L${n(x - lw2 * 0.7)},${n(pe)} Z`, cc, SOMBRA(cc), { lw: ctx.lw * 0.85,
        inner: ctx.stroke(`M${n(x + lw2 * 0.1)},${n(pe - legW * 0.48)} L${n(x + lw2 * 0.18)},${n(pe)}`, ctx.iw * 0.7, SOMBRA(cc)) });
    } else {
      const pw = legW * (f.patas === 'garras' ? 1.5 : 1.25);
      g += ctx.part(`${nome}-pe`, `M${n(x - pw * 0.42)},${n(pe - legW * 0.5)} C${n(x + pw * 0.1)},${n(pe - legW * 0.72)} ${n(x + pw * 1.0)},${n(pe - legW * 0.5)} ${n(x + pw * 1.0)},${n(pe - legW * 0.08)} C${n(x + pw * 1.0)},${n(pe + legW * 0.02)} ${n(x - pw * 0.5)},${n(pe + legW * 0.02)} ${n(x - pw * 0.52)},${n(pe - legW * 0.12)} Z`, mix(pel, '#000000', 0.05), pelS, { lw: ctx.lw * 0.9,
        inner: ctx.stroke(`M${n(x + pw * 0.3)},${n(pe - legW * 0.3)} L${n(x + pw * 0.3)},${n(pe)} M${n(x + pw * 0.6)},${n(pe - legW * 0.2)} L${n(x + pw * 0.6)},${n(pe)}`, ctx.iw * 0.6, pelS) });
      if (f.patas === 'garras') g += ctx.stroke(`M${n(x + pw * 0.95)},${n(pe - legW * 0.1)} l${n(legW * 0.3)},${n(legW * 0.08)} M${n(x + pw * 0.8)},${n(pe - legW * 0.02)} l${n(legW * 0.28)},${n(legW * 0.1)}`, ctx.iw * 1.2, pal.garras ?? '#efe6d2');
    }
    return g + extraPata() + '</g></g>';
  };

  ctx.tint = TINT;
  out.push(pata(far, false), pata(far, true));
  ctx.tint = null;
  let pescocoSvg = '', cabecaSvg = '';

  const rump = -Lc * 0.5, chest = Lc * 0.5;
  // ---- pescoço + cabeça (antes do corpo)
  const nx = Lc * 0.38, ny = topY + D * 0.22;
  const hr = Hc * ar.hr;
  const hx = chest + Hc * ar.cab[0] + hr * 0.4, hy = topY + Hc * ar.cab[1];
  ctx.junta('pescoco', 'corpo', [nx, ny]);
  const tp = CABECAS[tipo];
  let cab = `<g id="${ctx.id('pescoco')}" data-pivot="${n(nx)},${n(ny)}" transform="rotate(${n(ang.pescoco)},${n(nx)},${n(ny)})">`;
  const nw = Hc * ar.pescoco;
  cab += ctx.part('pescoco-forma', `M${n(Lc * 0.14)},${n(topY + D * 0.04 - corcova * 0.6)} C${n(Lc * 0.3)},${n(topY - corcova - nw * 0.1)} ${n(hx - hr * 1.3)},${n(hy - hr * 0.9)} ${n(hx - hr * 0.5)},${n(hy - hr * 0.6)} L${n(hx + hr * 0.1)},${n(hy + hr * 0.62)} C${n(hx - hr * 0.6)},${n(hy + hr * 1.2)} ${n(chest + Lc * 0.04)},${n(topY + D * 0.3)} ${n(chest - Lc * 0.02)},${n(topY + D * 0.7)} L${n(Lc * 0.2)},${n(topY + D * 0.5)} Z`, pel, pelS, { tex: 'cabelo' });
  ctx.junta('cabeca', 'pescoco', [hx, hy]);
  let H = `<g id="${ctx.id('cabeca')}" data-pivot="${n(hx)},${n(hy)}" transform="rotate(${n(ang.cabeca)},${n(hx)},${n(hy)})">`;
  if (cus.cabeca) H += cus.cabeca(api()); else {
  if (tp.papada) H += ctx.part('papada', S(tp.papada, hr, hx, hy), pel, pelS, { tex: 'cabelo' });
  if (f.chifres) H += `<g transform="translate(${n(hx)},${n(hy)})">${galhada(ctx, f.chifres, hr * (f.chifres === 'palmada' ? 1.35 : 1.1), pal.chifres ?? '#e4d8be')}</g>`;
  H += ctx.part('orelha-longe', S(tp.orelha, hr, hx + hr * 0.18, hy - hr * 0.04), mix(pel, '#000000', 0.2), pelS, { lw: ctx.lw * 0.85, noRim: true });
  H += ctx.part('cabeca-forma', S(tp.forma, hr, hx, hy), pel, pelS, { tex: 'cabelo',
    inner: (tp.focinho ? ctx.flat(S(tp.focinho, hr, hx, hy), pal.focinho ?? ventre, 'opacity=".95"') : '') });
  if (tp.presa && f.presas !== false) H += ctx.part('presa', S(tp.presa, hr, hx, hy), pal.presas ?? '#efe6d2', SOMBRA(pal.presas ?? '#efe6d2'), { lw: ctx.iw * 1.2, noRim: true });
  H += ctx.part('orelha', S(tp.orelha, hr, hx, hy), pel, pelS, { lw: ctx.lw * 0.9,
    inner: ctx.flat(S(tp.orelhaDentro, hr, hx, hy), pal.orelhaDentro ?? mix(pel, '#d8a090', 0.45)) });
  const [ox, oy] = tp.olho;
  const eye = pal.olhos ?? '#1c1512';
  H += `<ellipse id="${ctx.id('olho')}" cx="${n(hx + ox * hr)}" cy="${n(hy + oy * hr)}" rx="${n(hr * 0.1)}" ry="${n(hr * 0.13)}" fill="${eye}" stroke="${ctx.line}" stroke-width="${n(ctx.iw * 0.6)}"/>`
    + `<ellipse cx="${n(hx + ox * hr + hr * 0.02)}" cy="${n(hy + oy * hr)}" rx="${n(hr * 0.04)}" ry="${n(hr * 0.09)}" fill="#120e10"/>`;
  H += ctx.stroke(`M${n(hx + (ox - 0.16) * hr)},${n(hy + (oy - 0.2) * hr)} L${n(hx + (ox + 0.16) * hr)},${n(hy + (oy - 0.16) * hr)}`, ctx.iw * 1.3, SOMBRA(pelS));
  const [nx2, ny2, nrx, nry] = tp.nariz;
  H += `<ellipse cx="${n(hx + nx2 * hr)}" cy="${n(hy + ny2 * hr)}" rx="${n(nrx * hr)}" ry="${n(nry * hr)}" fill="${tipo === 'suino' ? mix(pel, '#d8a090', 0.4) : '#1e1a1c'}" stroke="${ctx.line}" stroke-width="${n(ctx.iw * 0.8)}"/>`;
  H += ctx.stroke(S(tp.boca, hr, hx, hy), ctx.iw, '#2a1a16');
  if (tp.bigodes) H += ctx.stroke(S('M0.86,0.12 L1.4,0.0 M0.86,0.18 L1.42,0.2 M0.84,0.24 L1.36,0.36', hr, hx, hy), ctx.iw * 0.5, '#e8e2d8', 'opacity=".8"');
  }
  if (cus.cabecaExtra) H += cus.cabecaExtra(api());
  H += '</g>';
  pescocoSvg = cab + '</g>';
  cabecaSvg = `<g transform="rotate(${n(ang.pescoco)},${n(nx)},${n(ny)})">${H}</g>`;
  // ---- corpo (com corcova opcional)
  const tk = ar.recolhe ?? 0.2;
  const corpoD = cus.corpo ? cus.corpo(api()) : `M${n(rump + Lc * 0.06)},${n(topY + D * 0.12)} C${n(-Lc * 0.25)},${n(topY - D * 0.02)} ${n(-Lc * 0.05)},${n(topY + D * 0.06)} ${n(Lc * 0.12)},${n(topY + D * 0.02 - corcova * 0.5)} C${n(Lc * 0.22)},${n(topY - corcova)} ${n(Lc * 0.34)},${n(topY - corcova * 0.7)} ${n(Lc * 0.42)},${n(topY + D * 0.08)} C${n(chest + Lc * 0.04)},${n(topY + D * 0.3)} ${n(chest + Lc * 0.02)},${n(topY + D * 0.75)} ${n(Lc * 0.36)},${n(bellyY + D * 0.04)} C${n(Lc * 0.15)},${n(bellyY + D * 0.08)} ${n(-Lc * 0.05)},${n(bellyY - D * tk)} ${n(-Lc * 0.28)},${n(bellyY - D * (tk * 0.8 + 0.08))} C${n(rump - Lc * 0.02)},${n(bellyY - D * 0.2)} ${n(rump - Lc * 0.06)},${n(topY + D * 0.45)} ${n(rump + Lc * 0.06)},${n(topY + D * 0.12)} Z`;
  const ventreD = `M${n(chest + Lc * 0.02)},${n(topY + D * 0.55)} C${n(Lc * 0.3)},${n(bellyY - D * 0.22)} ${n(Lc * 0.05)},${n(bellyY - D * (tk + 0.16))} ${n(-Lc * 0.3)},${n(bellyY - D * (tk + 0.1))} L${n(-Lc * 0.3)},${n(bellyY + D * 0.3)} L${n(chest + Lc * 0.04)},${n(bellyY + D * 0.3)} Z`;
  let detalhes = ctx.flat(ventreD, ventre, 'opacity=".95"');
  if (pal.marca) detalhes += ctx.flat(ell(-Lc * 0.1, topY + D * 0.22, Lc * 0.22, D * 0.18), pal.marca, 'opacity=".75"');
  if (ctx.det >= 2) {
    const R = rng(Cr.id.length * 7);
    let pelos = '';
    for (let i = 0; i < 9; i++) { const x = rump + Lc * (0.15 + R() * 0.7), y = topY + D * (0.3 + R() * 0.4); pelos += `M${n(x)},${n(y)} l${n(-Hc * 0.05)},${n(Hc * 0.03)} `; }
    detalhes += ctx.stroke(pelos, 1.2 * ctx.escala, pelS, 'opacity=".6"');
  }
  out.push(pescocoSvg);
  // juba/eriçado ao longo do dorso
  if (f.juba) {
    const cj = pal.juba ?? mix(pel, '#000000', 0.25);
    const R = rng(11);
    const x0 = -Lc * 0.3, x1 = Lc * 0.44, N = 7;
    const yb = (t) => topY + D * 0.08 - corcova * Math.sin(Math.PI * Math.min(1, t * 1.1)) * 0.7;
    let d = `M${n(x0)},${n(yb(0) + D * 0.05)}`;
    for (let i = 0; i < N; i++) {
      const t0 = i / N, t1 = (i + 1) / N;
      const xa = x0 + (x1 - x0) * t1, ya = yb(t1);
      const alt = Hc * (0.07 + 0.03 * R() + 0.05 * Math.sin(Math.PI * t1));
      d += ` Q${n(x0 + (x1 - x0) * (t0 + 0.15 / N))},${n(ya - alt * 1.6)} ${n(xa)},${n(ya)}`;
    }
    d += ` L${n(x1)},${n(topY + D * 0.3)} L${n(x0)},${n(topY + D * 0.3)} Z`;
    out.push(ctx.part('juba', d, cj, SOMBRA(cj), { tex: 'cabelo', lw: ctx.lw * 0.85 }));
  }
  if (cus.antesCorpo) out.push(cus.antesCorpo(api()));
  out.push(ctx.part('corpo-forma', corpoD, pel, pelS, { tex: 'cabelo', inner: detalhes }));
  ctx.junta('pata-dianteira-' + near, 'corpo', [shX, legTop]);
  if (cus.depoisCorpo) out.push(cus.depoisCorpo(api()));
  out.push(pata(near, false), pata(near, true));
  out.push(cabecaSvg);
  if (cus.final) out.push(cus.final(api()));

  const dy = (ang.raizDy ?? 0) * Hc;
  const total = Hc + Math.max(0, -(hy - hr * (f.chifres ? 3.8 : 1.6)) - Hc);
  return {
    svg: `<g id="${ctx.id('raiz')}" data-pivot="0,0" transform="translate(0,${n(dy)}) rotate(${n(ang.raizRot ?? 0)},0,${n(-Hc / 2)})">${out.join('\n')}</g>`,
    anat: { total: Math.max(Hc * 1.2, total), h: hr * 2, ombrosW: Lc * 0.8, comprimento: Lc + hr * 2.4 },
  };
}

// ================================================================== ARACNÍDEO
function ik2(ax, ay, fx, fy, l1, l2, dobra = -1) {
  // retorna ângulos (graus, convenção rotate SVG a partir de "para baixo") do fêmur e da tíbia
  const dx = fx - ax, dy = fy - ay;
  let d = Math.hypot(dx, dy);
  d = Math.min(d, l1 + l2 - 1e-3);
  const a = Math.atan2(dy, dx);
  const cosB = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
  const b = Math.acos(Math.max(-1, Math.min(1, cosB)));
  const th1 = a + dobra * b; // direção do fêmur
  const kx = ax + Math.cos(th1) * l1, ky = ay + Math.sin(th1) * l1;
  const th2 = Math.atan2(fy - ky, fx - kx);
  const toRot = (th) => (th * 180) / Math.PI - 90; // rotate(θ) de um segmento que aponta para +y
  return { r1: toRot(th1), r2: toRot(th2) - toRot(th1), kx, ky };
}

function aracnideo(ctx, Cr, opts) {
  const cus = CUSTOM[Cr.id] ?? {};
  const api = (extra = {}) => ({ ctx, Cr, pal, pose, u: UTIL, geo: { L, H, cyBody, cefX, abdX, abdW, abdH, cw, ch, qx, qy, w, l1, l2 }, ...extra });
  const K = PX_POR_CM * ctx.escala * (opts.ampliacao ?? 1);
  const L = (Cr.dimensoes?.comprimentoCm ?? 150) * K; // corpo (cefalotórax + abdômen)
  const H = (Cr.dimensoes?.alturaCm ?? L / K * 0.6) * K; // altura dos "joelhos"
  const pal = Cr.paleta;
  const cor = pal.corpo, corS = pal.sombra ?? SOMBRA(cor), pernas = pal.pernas ?? cor;
  const pose = opts.pose?.vistas?.lado ?? {};
  const alvos = pose.alvos ?? {}; // deslocamento de pés por par: { 1: [dx, dy] } em unidades de L
  const corpoDy = (pose.angulos?.raizDy ?? 0) * H, corpoRot = pose.angulos?.raizRot ?? 0;
  const near = opts.vista === 'lado-esq' ? 'L' : 'R', far = near === 'R' ? 'L' : 'R';
  const cyBody = -H * 0.78 + corpoDy;
  const cefX = L * 0.2, abdX = -L * 0.32;
  const out = [];
  const l1 = L * 0.8, l2 = L * 1.0, w = L * (Cr.forma?.pernaW ?? 0.075);
  const pes = [1.3, 0.62, -0.5, -1.25]; // x dos pés (pares 1..4) em L
  const pata = (lado, i) => {
    // pares distribuídos ao longo do cefalotórax (frente → trás), levemente abaixo do centro
    const ax = cefX + L * (0.2 - i * 0.13), ay = cyBody + L * 0.04;
    const [ddx, ddy] = alvos[i + 1] ?? [0, 0];
    const off = lado === near ? 0 : L * 0.12;
    const fx = L * (pes[i] + ddx) + off, fy = ddy * L;
    const s = ik2(ax, ay, fx, fy, l1, l2, i < 2 ? -1 : 1);
    const nome = `pata-${i + 1}-${lado}`;
    ctx.junta(nome, 'corpo', [ax, ay]);
    let g = `<g id="${ctx.id(nome)}" data-pivot="${n(ax)},${n(ay)}" transform="rotate(${n(s.r1)},${n(ax)},${n(ay)})">`;
    g += ctx.part(`${nome}-femur`, tpath(capsule(l1, w * 1.2, w), { dx: ax, dy: ay }), pernas, SOMBRA(pernas), { tex: 'cabelo', lw: ctx.lw * 0.85 });
    g += ctx.part(`${nome}-joelho`, ell(ax, ay + l1, w * 0.75, w * 0.75), pernas, SOMBRA(pernas), { lw: ctx.lw * 0.8, noRim: true });
    g += `<g transform="rotate(${n(s.r2)},${n(ax)},${n(ay + l1)})">` + ctx.part(`${nome}-tibia`, tpath(capsule(l2, w, w * 0.45), { dx: ax, dy: ay + l1 }), pernas, SOMBRA(pernas), { tex: 'cabelo', lw: ctx.lw * 0.85,
      inner: ctx.det >= 1 ? ctx.stroke(`M${n(ax - w * 0.6)},${n(ay + l1 + l2 * 0.3)} l${n(-w * 0.5)},${n(-w * 0.3)} M${n(ax - w * 0.5)},${n(ay + l1 + l2 * 0.55)} l${n(-w * 0.5)},${n(-w * 0.3)}`, ctx.iw * 0.6, SOMBRA(pernas)) : '' })
      + (pal.faixas ? ctx.stroke(`M${n(ax - w * 0.6)},${n(ay + l1 + l2 * 0.1)} L${n(ax + w * 0.6)},${n(ay + l1 + l2 * 0.1)}`, w * 0.35, pal.faixas) : '') + '</g>';
    if (cus.pata) g += cus.pata(api({ nome, lado, i, ax, ay, kx: s.kx, ky: s.ky, fx, fy, r1: s.r1, r2: s.r2 }));
    return g + '</g>';
  };
  let abdW = 0, abdH = 0, cw = 0, ch = 0, qx = 0, qy = 0;
  ctx.tint = TINT;
  for (let i = 3; i >= 0; i--) out.push(pata(far, i));
  ctx.tint = null;
  ctx.junta('corpo', null, [0, cyBody]);
  // abdômen
  abdW = L * 0.46; abdH = L * 0.3;
  let marcas = '';
  if (pal.marca) {
    for (let i = 0; i < 3; i++) marcas += `<path d="M${n(abdX + abdW * (0.4 - i * 0.35))},${n(cyBody - abdH * 0.75)} l${n(-abdW * 0.12)},${n(abdH * 0.25)} l${n(-abdW * 0.12)},${n(-abdH * 0.25)}" fill="none" stroke="${pal.marca}" stroke-width="${n(L * 0.04)}" stroke-linejoin="round"/>`;
  }
  if (cus.abdomen) out.push(cus.abdomen(api())); else out.push(ctx.part('abdomen', `M${n(abdX + abdW)},${n(cyBody - abdH * 0.2)} C${n(abdX + abdW * 0.9)},${n(cyBody - abdH * 1.25)} ${n(abdX - abdW * 0.9)},${n(cyBody - abdH * 1.35)} ${n(abdX - abdW * 1.02)},${n(cyBody - abdH * 0.2)} C${n(abdX - abdW * 1.0)},${n(cyBody + abdH * 0.8)} ${n(abdX + abdW * 0.6)},${n(cyBody + abdH * 0.75)} ${n(abdX + abdW)},${n(cyBody - abdH * 0.2)} Z`, cor, corS, { tex: 'cabelo',
    inner: marcas + ctx.stroke(`M${n(abdX - abdW * 0.6)},${n(cyBody + abdH * 0.3)} Q${n(abdX)},${n(cyBody + abdH * 0.55)} ${n(abdX + abdW * 0.7)},${n(cyBody + abdH * 0.15)}`, ctx.iw, corS) }));
  out.push(ctx.part('fiandeiras', ell(abdX - abdW * 1.0, cyBody + abdH * 0.05, L * 0.05, L * 0.04), mix(cor, '#000000', 0.2), corS, { lw: ctx.iw * 1.2, noRim: true }));
  // cefalotórax
  cw = L * 0.3; ch = L * 0.2;
  if (cus.cefalotorax) out.push(cus.cefalotorax(api())); else out.push(ctx.part('cefalotorax', `M${n(cefX - cw)},${n(cyBody)} C${n(cefX - cw)},${n(cyBody - ch * 1.4)} ${n(cefX + cw * 0.9)},${n(cyBody - ch * 1.3)} ${n(cefX + cw * 1.05)},${n(cyBody - ch * 0.1)} C${n(cefX + cw)},${n(cyBody + ch * 0.8)} ${n(cefX - cw * 0.8)},${n(cyBody + ch * 0.8)} ${n(cefX - cw)},${n(cyBody)} Z`, pal.cefalotorax ?? cor, corS, { tex: 'cabelo' }));
  // quelíceras e presas
  qx = cefX + cw * 0.95; qy = cyBody + ch * 0.1;
  ctx.junta('queliceras', 'corpo', [qx, qy]);
  const ab = pose.angulos?.queliceras ?? 0;
  out.push(`<g id="${ctx.id('queliceras')}" data-pivot="${n(qx)},${n(qy)}" transform="rotate(${n(ab)},${n(qx)},${n(qy)})">`
    + ctx.part('quelicera', `M${n(qx - L * 0.04)},${n(qy - L * 0.04)} C${n(qx + L * 0.1)},${n(qy - L * 0.05)} ${n(qx + L * 0.12)},${n(qy + L * 0.06)} ${n(qx + L * 0.06)},${n(qy + L * 0.1)} L${n(qx - L * 0.02)},${n(qy + L * 0.08)} Z`, pal.cefalotorax ?? cor, corS, { lw: ctx.lw * 0.85 })
    + ctx.part('presa', `M${n(qx + L * 0.04)},${n(qy + L * 0.08)} C${n(qx + L * 0.08)},${n(qy + L * 0.14)} ${n(qx + L * 0.05)},${n(qy + L * 0.2)} ${n(qx + L * 0.0)},${n(qy + L * 0.22)} C${n(qx + L * 0.03)},${n(qy + L * 0.16)} ${n(qx + L * 0.02)},${n(qy + L * 0.12)} ${n(qx - L * 0.0)},${n(qy + L * 0.09)} Z`, pal.presas ?? '#e8dccb', SOMBRA(pal.presas ?? '#e8dccb'), { lw: ctx.iw * 1.1, noRim: true })
    + '</g>');
  // pedipalpo
  out.push(ctx.part('pedipalpo', tpath(capsule(L * 0.14, w * 0.8, w * 0.6), { dx: qx - L * 0.02, dy: qy - L * 0.02 }).replace(/^/, ''), pernas, SOMBRA(pernas), { lw: ctx.lw * 0.8 }));
  // olhos (aglomerado)
  const olhos = pal.olhos ?? '#1c1512';
  let ol = '';
  for (const [ex, ey, er] of [[0.82, -0.95, 0.042], [0.6, -1.08, 0.036], [0.95, -0.7, 0.03], [0.4, -1.12, 0.028]]) {
    ol += `<circle cx="${n(cefX + ex * cw)}" cy="${n(cyBody + ey * ch)}" r="${n(er * L)}" fill="${olhos}" stroke="${ctx.line}" stroke-width="${n(ctx.iw * 0.5)}"/><circle cx="${n(cefX + ex * cw - er * L * 0.3)}" cy="${n(cyBody + ey * ch - er * L * 0.3)}" r="${n(er * L * 0.3)}" fill="#fff" opacity=".7"/>`;
  }
  out.push(`<g id="${ctx.id('olhos')}">${ol}</g>`);
  for (let i = 3; i >= 0; i--) out.push(pata(near, i));
  if (cus.final) out.push(cus.final(api()));
  return {
    svg: `<g id="${ctx.id('raiz')}" transform="rotate(${n(corpoRot)},0,${n(cyBody)})">${out.join('\n')}</g>`,
    anat: { total: Math.max(H * 1.5, L * 0.9), h: L * 0.3, ombrosW: L * 1.8, comprimento: L * 2.0 },
  };
}
