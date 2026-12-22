// Cabeça e rosto em "unidades de cabeça" (h = 1), origem no queixo, y para cima negativo.
// Vistas: frente, costas, lado (de perfil olhando para +x).
import { tpath, ell, n, mix, luminance } from './util.mjs';
import { CABELO_EXTRA, BARBA_EXTRA, tranca } from './hair.mjs';

export const EXPRESSAO_NEUTRA = {
  olhos: 'aberto', olhar: [0, 0],
  sobrancelhas: { interna: 0, altura: 0, assimetria: 0 },
  boca: { forma: 'neutra', abertura: 0 },
  cabeca: { inclinacao: 0 },
  extras: [],
};

export function resolverExpressao(e = {}) {
  return {
    ...EXPRESSAO_NEUTRA, ...e,
    sobrancelhas: { ...EXPRESSAO_NEUTRA.sobrancelhas, ...(e.sobrancelhas ?? {}) },
    boca: { ...EXPRESSAO_NEUTRA.boca, ...(e.boca ?? {}) },
    cabeca: { ...EXPRESSAO_NEUTRA.cabeca, ...(e.cabeca ?? {}) },
    extras: e.extras ?? [],
  };
}

const COR_BOCA = '#4a2219';

// ---------------------------------------------------------------- formas (unidade)
const CRANIO = {
  suave: 'M0,-0.98 C0.3,-0.98 0.47,-0.8 0.47,-0.52 C0.47,-0.3 0.41,-0.13 0.27,-0.045 C0.17,0.005 -0.17,0.005 -0.27,-0.045 C-0.41,-0.13 -0.47,-0.3 -0.47,-0.52 C-0.47,-0.8 -0.3,-0.98 0,-0.98 Z',
  primitiva: 'M0,-1 C0.27,-1 0.48,-0.8 0.48,-0.5 C0.48,-0.2 0.27,0 0,0 C-0.27,0 -0.48,-0.2 -0.48,-0.5 C-0.48,-0.8 -0.27,-1 0,-1 Z',
};
const CRANIO_LADO = {
  suave: 'M-0.3,-0.12 C-0.5,-0.3 -0.53,-0.76 -0.25,-0.93 C-0.02,-1.05 0.38,-0.98 0.45,-0.66 L0.46,-0.44 C0.53,-0.39 0.555,-0.33 0.48,-0.305 L0.46,-0.26 C0.47,-0.18 0.44,-0.11 0.39,-0.06 C0.32,0 0.18,0.02 0.06,-0.02 C-0.06,-0.06 -0.18,-0.08 -0.3,-0.12 Z',
  primitiva: 'M-0.32,-0.14 C-0.52,-0.34 -0.52,-0.78 -0.22,-0.95 C0.06,-1.07 0.46,-0.92 0.47,-0.6 L0.47,-0.42 L0.53,-0.34 L0.47,-0.3 C0.47,-0.12 0.36,-0.01 0.16,-0.01 C0.02,-0.01 -0.16,-0.06 -0.32,-0.14 Z',
};
const FOCINHO_FRENTE = 'M0,-1 C0.26,-1 0.44,-0.84 0.45,-0.58 C0.46,-0.42 0.42,-0.32 0.38,-0.24 C0.36,-0.08 0.2,0.02 0,0.02 C-0.2,0.02 -0.36,-0.08 -0.38,-0.24 C-0.42,-0.32 -0.46,-0.42 -0.45,-0.58 C-0.44,-0.84 -0.26,-1 0,-1 Z';
const FOCINHO_LADO = 'M-0.36,-0.2 C-0.52,-0.42 -0.48,-0.82 -0.18,-0.96 C0.08,-1.06 0.36,-0.92 0.42,-0.66 C0.56,-0.58 0.76,-0.52 0.82,-0.4 C0.86,-0.3 0.82,-0.2 0.7,-0.16 L0.7,-0.12 C0.6,-0.04 0.3,-0.02 0.08,-0.04 C-0.1,-0.06 -0.24,-0.1 -0.36,-0.2 Z';

const CABELO = {
  'curto-baguncado': {
    frente: 'M-0.5,-0.42 C-0.56,-0.8 -0.33,-1.07 0.02,-1.05 C0.35,-1.04 0.56,-0.82 0.5,-0.42 L0.45,-0.5 C0.44,-0.62 0.4,-0.7 0.33,-0.75 C0.28,-0.66 0.19,-0.64 0.12,-0.71 C0.06,-0.62 -0.06,-0.62 -0.13,-0.71 C-0.21,-0.63 -0.3,-0.65 -0.35,-0.75 C-0.41,-0.7 -0.44,-0.6 -0.45,-0.5 Z',
    prim: 'M-0.5,-0.46 C-0.51,-0.85 -0.3,-1.04 0,-1.04 C0.3,-1.04 0.51,-0.85 0.5,-0.46 C0.42,-0.66 0.22,-0.73 0,-0.73 C-0.22,-0.73 -0.42,-0.66 -0.5,-0.46 Z',
    costas: 'M-0.5,-0.44 C-0.56,-0.82 -0.33,-1.06 0,-1.05 C0.33,-1.06 0.56,-0.82 0.5,-0.44 C0.48,-0.3 0.42,-0.2 0.36,-0.16 L0.26,-0.22 L0.18,-0.14 L0.08,-0.2 L0,-0.12 L-0.08,-0.2 L-0.18,-0.14 L-0.26,-0.22 L-0.36,-0.16 C-0.42,-0.2 -0.48,-0.3 -0.5,-0.44 Z',
    lado: 'M0.4,-0.74 C0.36,-0.99 0.02,-1.09 -0.27,-0.97 C-0.52,-0.85 -0.58,-0.5 -0.43,-0.22 L-0.31,-0.24 L-0.3,-0.17 C-0.2,-0.28 -0.15,-0.37 -0.12,-0.5 L0.0,-0.49 C0.05,-0.57 0.1,-0.63 0.2,-0.65 C0.26,-0.6 0.32,-0.64 0.34,-0.7 Z',
  },
  curto: {
    frente: 'M-0.49,-0.48 C-0.52,-0.84 -0.3,-1.04 0,-1.04 C0.3,-1.04 0.52,-0.84 0.49,-0.48 L0.44,-0.56 C0.4,-0.7 0.26,-0.76 0.06,-0.76 L0.0,-0.7 L-0.06,-0.76 C-0.26,-0.76 -0.4,-0.7 -0.44,-0.56 Z',
    prim: 'M-0.5,-0.48 C-0.51,-0.86 -0.3,-1.04 0,-1.04 C0.3,-1.04 0.51,-0.86 0.5,-0.48 C0.42,-0.68 0.22,-0.75 0,-0.75 C-0.22,-0.75 -0.42,-0.68 -0.5,-0.48 Z',
    costas: 'M-0.49,-0.46 C-0.53,-0.84 -0.3,-1.04 0,-1.04 C0.3,-1.04 0.53,-0.84 0.49,-0.46 C0.47,-0.32 0.4,-0.22 0.3,-0.18 C0.14,-0.14 -0.14,-0.14 -0.3,-0.18 C-0.4,-0.22 -0.47,-0.32 -0.49,-0.46 Z',
    lado: 'M0.4,-0.72 C0.36,-0.98 0.02,-1.08 -0.26,-0.96 C-0.5,-0.85 -0.56,-0.52 -0.44,-0.26 L-0.3,-0.2 C-0.2,-0.3 -0.15,-0.38 -0.12,-0.5 L0.0,-0.5 C0.06,-0.6 0.2,-0.68 0.4,-0.72 Z',
  },
  longo: {
    tras: 'M-0.52,-0.6 C-0.58,-0.95 -0.3,-1.08 0,-1.08 C0.3,-1.08 0.58,-0.95 0.52,-0.6 C0.6,-0.3 0.62,0.1 0.56,0.42 L0.38,0.36 L0.2,0.44 L0,0.38 L-0.2,0.44 L-0.38,0.36 L-0.56,0.42 C-0.62,0.1 -0.6,-0.3 -0.52,-0.6 Z',
    frente: 'M-0.5,-0.36 C-0.56,-0.82 -0.33,-1.07 0,-1.06 C0.33,-1.07 0.56,-0.82 0.5,-0.36 L0.43,-0.44 C0.42,-0.62 0.34,-0.72 0.2,-0.76 C0.1,-0.7 0.02,-0.72 -0.04,-0.78 C-0.2,-0.74 -0.38,-0.66 -0.43,-0.44 Z',
    prim: 'M-0.5,-0.4 C-0.51,-0.86 -0.3,-1.05 0,-1.05 C0.3,-1.05 0.51,-0.86 0.5,-0.4 C0.42,-0.66 0.22,-0.74 0,-0.74 C-0.22,-0.74 -0.42,-0.66 -0.5,-0.4 Z',
    costas: 'M-0.52,-0.6 C-0.58,-0.95 -0.3,-1.08 0,-1.08 C0.3,-1.08 0.58,-0.95 0.52,-0.6 C0.6,-0.3 0.62,0.1 0.56,0.42 L0.38,0.36 L0.2,0.44 L0,0.38 L-0.2,0.44 L-0.38,0.36 L-0.56,0.42 C-0.62,0.1 -0.6,-0.3 -0.52,-0.6 Z',
    lado: 'M0.4,-0.72 C0.36,-0.99 0.02,-1.1 -0.28,-0.98 C-0.54,-0.86 -0.6,-0.5 -0.56,-0.1 C-0.56,0.14 -0.5,0.32 -0.44,0.42 L-0.3,0.34 L-0.18,0.4 C-0.2,0.1 -0.14,-0.2 -0.12,-0.5 L0.0,-0.5 C0.06,-0.6 0.2,-0.68 0.4,-0.72 Z',
  },
};

const BARBA = {
  curta: {
    frente: 'M-0.468,-0.42 C-0.46,-0.2 -0.37,-0.02 -0.23,0.035 C-0.1,0.08 0.1,0.08 0.23,0.035 C0.37,-0.02 0.46,-0.2 0.468,-0.42 L0.4,-0.42 C0.39,-0.28 0.33,-0.15 0.2,-0.1 C0.12,-0.075 -0.12,-0.075 -0.2,-0.1 C-0.33,-0.15 -0.39,-0.28 -0.4,-0.42 Z',
    bigode: 'M-0.135,-0.222 C-0.09,-0.272 -0.025,-0.258 0,-0.238 C0.025,-0.258 0.09,-0.272 0.135,-0.222 C0.1,-0.208 0.04,-0.22 0,-0.212 C-0.04,-0.22 -0.1,-0.208 -0.135,-0.222 Z',
    lado: 'M-0.1,-0.42 C-0.1,-0.26 -0.02,-0.1 0.06,-0.04 C0.18,0.04 0.36,0.04 0.44,-0.04 C0.48,-0.08 0.49,-0.1 0.48,-0.12 L0.38,-0.1 C0.28,-0.08 0.14,-0.1 0.06,-0.18 C0.02,-0.26 0,-0.34 -0.02,-0.42 Z',
    bigodeLado: 'M0.34,-0.215 C0.38,-0.26 0.44,-0.26 0.475,-0.232 C0.46,-0.215 0.4,-0.205 0.34,-0.215 Z',
  },
  cheia: {
    frente: 'M-0.475,-0.46 C-0.48,-0.2 -0.4,0.08 -0.22,0.16 C-0.1,0.21 0.1,0.21 0.22,0.16 C0.4,0.08 0.48,-0.2 0.475,-0.46 L0.405,-0.46 C0.385,-0.33 0.31,-0.27 0.17,-0.27 C0.08,-0.3 -0.08,-0.3 -0.17,-0.27 C-0.31,-0.27 -0.385,-0.33 -0.405,-0.46 Z',
    furo: [0, -0.19, 0.135, 0.062],
    lado: 'M-0.1,-0.46 C-0.12,-0.22 -0.04,0.04 0.08,0.12 C0.22,0.2 0.42,0.14 0.48,0.0 C0.52,-0.1 0.5,-0.2 0.47,-0.26 L0.38,-0.27 C0.3,-0.3 0.2,-0.34 0.1,-0.4 L0.02,-0.46 Z',
  },
  longa: {
    frente: 'M-0.48,-0.46 C-0.5,-0.16 -0.42,0.2 -0.26,0.38 C-0.16,0.5 -0.06,0.6 0,0.64 C0.06,0.6 0.16,0.5 0.26,0.38 C0.42,0.2 0.5,-0.16 0.48,-0.46 L0.405,-0.46 C0.385,-0.33 0.31,-0.27 0.17,-0.27 C0.08,-0.3 -0.08,-0.3 -0.17,-0.27 C-0.31,-0.27 -0.385,-0.33 -0.405,-0.46 Z',
    furo: [0, -0.19, 0.135, 0.062],
    lado: 'M-0.1,-0.46 C-0.14,-0.2 -0.06,0.2 0.1,0.46 C0.18,0.56 0.26,0.62 0.3,0.62 C0.36,0.4 0.48,0.14 0.5,-0.06 C0.51,-0.16 0.5,-0.22 0.47,-0.26 L0.38,-0.27 C0.3,-0.3 0.2,-0.34 0.1,-0.4 L0.02,-0.46 Z',
  },
};
BARBA.rala = BARBA.curta;
Object.assign(CABELO, CABELO_EXTRA);
Object.assign(BARBA, BARBA_EXTRA(BARBA));
export const ESTILOS_CABELO = ['careca', ...Object.keys(CABELO)];
export const ESTILOS_BARBA = ['nenhuma', ...Object.keys(BARBA)];

const ORELHA = {
  humana: { frente: (s) => ell(0.47 * s, -0.44, 0.075, 0.11), lado: () => ell(-0.04, -0.43, 0.08, 0.12) },
  pontuda: { frente: (s) => `M${0.43 * s},-0.53 C${0.53 * s},-0.57 ${0.6 * s},-0.63 ${0.65 * s},-0.7 C${0.61 * s},-0.54 ${0.57 * s},-0.42 ${0.45 * s},-0.33 Z`, lado: () => 'M-0.1,-0.34 C-0.12,-0.45 -0.15,-0.55 -0.21,-0.64 C-0.04,-0.58 0.04,-0.5 0.04,-0.4 C0.02,-0.32 -0.04,-0.3 -0.1,-0.34 Z' },
  'pontuda-longa': { frente: (s) => `M${0.43 * s},-0.53 C${0.56 * s},-0.6 ${0.66 * s},-0.76 ${0.72 * s},-0.88 C${0.66 * s},-0.62 ${0.6 * s},-0.42 ${0.45 * s},-0.33 Z`, lado: () => 'M-0.1,-0.34 C-0.12,-0.5 -0.16,-0.66 -0.28,-0.84 C-0.04,-0.7 0.04,-0.56 0.04,-0.4 C0.02,-0.32 -0.04,-0.3 -0.1,-0.34 Z' },
  'pontuda-curta': { frente: (s) => `M${0.43 * s},-0.52 C${0.53 * s},-0.56 ${0.6 * s},-0.66 ${0.63 * s},-0.72 C${0.6 * s},-0.55 ${0.56 * s},-0.42 ${0.45 * s},-0.34 Z`, lado: () => 'M-0.1,-0.34 C-0.12,-0.48 -0.14,-0.58 -0.2,-0.68 C-0.02,-0.6 0.04,-0.5 0.04,-0.4 C0.02,-0.32 -0.04,-0.3 -0.1,-0.34 Z' },
  grande: { frente: (s) => `M${0.42 * s},-0.54 C${0.6 * s},-0.62 ${0.8 * s},-0.66 ${0.94 * s},-0.62 C${0.8 * s},-0.46 ${0.6 * s},-0.36 ${0.44 * s},-0.32 Z`, lado: () => 'M-0.08,-0.32 C-0.16,-0.46 -0.3,-0.6 -0.46,-0.7 C-0.2,-0.68 0.04,-0.56 0.04,-0.4 C0.02,-0.32 -0.02,-0.3 -0.08,-0.32 Z' },
};

// ---------------------------------------------------------------- rosto (frente)
function olho(ctx, x, y, e, cor, h, ladoSinal) {
  const [gx, gy] = e.olhar;
  const ox = x + gx * 0.03, oy = y + gy * 0.025;
  const S = (d) => tpath(d, { sx: h, sy: h });
  const w = 0.042 * h;
  switch (e.olhos) {
    case 'fechado': return ctx.stroke(S(`M${x - 0.05},${y} Q${x},${y + 0.035} ${x + 0.05},${y}`), w * 0.85, cor);
    case 'feliz': return ctx.stroke(S(`M${x - 0.05},${y + 0.015} Q${x},${y - 0.045} ${x + 0.05},${y + 0.015}`), w * 0.85, cor);
    case 'apertado': return ctx.stroke(S(`M${x - 0.05},${y - 0.02 * ladoSinal} L${x + 0.04},${y} L${x - 0.05},${y + 0.02 * ladoSinal}`), w * 0.75, cor);
    case 'semicerrado':
      return ctx.flat(S(`M${ox - 0.04},${oy - 0.005} L${ox + 0.04},${oy - 0.005} C${ox + 0.04},${oy + 0.05} ${ox - 0.04},${oy + 0.05} ${ox - 0.04},${oy - 0.005} Z`), cor)
        + ctx.stroke(S(`M${x - 0.06},${y - 0.01} L${x + 0.06},${y - 0.01}`), w * 0.55, cor);
    case 'cansado':
      return ctx.flat(S(`M${ox - 0.038},${oy} L${ox + 0.038},${oy} C${ox + 0.038},${oy + 0.05} ${ox - 0.038},${oy + 0.05} ${ox - 0.038},${oy} Z`), cor)
        + ctx.stroke(S(`M${x - 0.055},${y - 0.005} Q${x},${y - 0.02} ${x + 0.055},${y - 0.005}`), w * 0.5, cor)
        + ctx.stroke(S(`M${x - 0.04},${y + 0.075} Q${x},${y + 0.095} ${x + 0.04},${y + 0.075}`), w * 0.35, mix(cor, '#9a6a5a', 0.6), 'opacity=".6"');
    case 'arregalado':
      if (luminance(cor) > 0.1) return olhoColorido(ctx, ox, oy, 0.05, 0.068, cor, h);
      return `<ellipse cx="${n(ox * h)}" cy="${n(oy * h)}" rx="${n(0.046 * h)}" ry="${n(0.068 * h)}" fill="${ctx.cor(cor)}"/>`
        + `<circle cx="${n((ox - 0.014) * h)}" cy="${n((oy - 0.024) * h)}" r="${n(0.012 * h)}" fill="#fff" opacity=".85"/>`;
    default:
      if (luminance(cor) > 0.1) return olhoColorido(ctx, ox, oy, 0.043, 0.056, cor, h);
      return `<ellipse cx="${n(ox * h)}" cy="${n(oy * h)}" rx="${n(0.037 * h)}" ry="${n(0.056 * h)}" fill="${ctx.cor(cor)}"/>`;
  }
}

// olho de cor clara (ex.: dourado, vermelho): íris colorida pequena com pupila escura
function olhoColorido(ctx, x, y, rx, ry, cor, h) {
  return `<ellipse cx="${n(x * h)}" cy="${n(y * h)}" rx="${n(rx * h)}" ry="${n(ry * h)}" fill="${ctx.cor(cor)}" stroke="${ctx.line}" stroke-width="${n(0.016 * h)}"/>`
    + `<ellipse cx="${n(x * h)}" cy="${n((y + 0.004) * h)}" rx="${n(rx * 0.38 * h)}" ry="${n(ry * 0.62 * h)}" fill="#1c1512"/>`;
}

function acessoriosCabeca(ctx, C, h, vista, fase) {
  const S = (d) => tpath(d, { sx: h, sy: h });
  let g = '';
  for (const a of C.acessorios ?? []) {
    if (fase === 'orelha' && a.tipo === 'brincos' && vista !== 'costas') {
      const xs = vista === 'lado' ? [-0.04] : [-0.5, 0.5];
      for (const x of xs) g += ctx.stroke(S(`M${x},-0.34 L${x},-0.24`), ctx.iw * 0.6, a.cor ?? '#c9a24a') + ctx.part(`brinco-${x < 0 ? 'a' : 'b'}`, S(`M${x},-0.25 L${x + 0.035},-0.18 L${x},-0.1 L${x - 0.035},-0.18 Z`), a.gema ?? '#3fa6c9', mix(a.gema ?? '#3fa6c9', '#000000', 0.3), { lw: ctx.iw * 0.8, noRim: true });
    }
    if (fase === 'cabelo') {
      if (a.tipo === 'tiara' && vista !== 'costas') {
        const d = vista === 'lado' ? 'M0.42,-0.74 C0.3,-0.86 0.0,-0.9 -0.2,-0.86' : 'M-0.46,-0.62 C-0.3,-0.78 0.3,-0.78 0.46,-0.62';
        g += ctx.stroke(S(d), 0.035 * h, mix(a.cor ?? '#c9a24a', '#000000', 0.25)) + ctx.stroke(S(d), 0.018 * h, a.cor ?? '#c9a24a');
        const gx = vista === 'lado' ? 0.42 : 0, gy = vista === 'lado' ? -0.72 : -0.74;
        g += ctx.part('tiara-gema', S(`M${gx},${gy - 0.04} L${gx + 0.035},${gy + 0.02} L${gx},${gy + 0.08} L${gx - 0.035},${gy + 0.02} Z`), a.gema ?? '#3fa6c9', mix(a.gema ?? '#3fa6c9', '#000000', 0.3), { lw: ctx.iw * 0.8, noRim: true });
      }
      if (a.tipo === 'enfeites-cabelo') {
        const pos = vista === 'lado' ? [[-0.24, -1.2], [-0.02, -1.24], [-0.36, -1.04]] : vista === 'costas' ? [[-0.1, -1.26], [0.2, -1.24], [0.0, -1.06]] : [[-0.1, -1.24], [0.22, -1.22], [0.3, -1.06]];
        pos.forEach(([x, y], i) => { g += ctx.part(`enfeite-${i}`, S(`M${x},${y - 0.05} L${x + 0.05},${y} L${x},${y + 0.05} L${x - 0.05},${y} Z`), a.cor ?? '#9a5ac8', mix(a.cor ?? '#9a5ac8', '#000000', 0.3), { lw: ctx.iw * 0.8, noRim: true }); });
      }
      if (a.tipo === 'chifre-testa') {
        const d = vista === 'lado' ? 'M0.2,-0.86 C0.22,-0.98 0.26,-1.08 0.34,-1.16 C0.34,-1.04 0.32,-0.94 0.3,-0.84 Z' : vista === 'costas' ? '' : 'M-0.05,-0.8 C-0.06,-0.96 -0.03,-1.1 0.04,-1.22 C0.06,-1.08 0.07,-0.94 0.06,-0.8 Z';
        if (d) g += ctx.part('chifre-testa', S(d), a.cor ?? '#1e1a22', mix(a.cor ?? '#1e1a22', '#000000', 0.3), { lw: ctx.iw * 1.1 });
      }
    }
  }
  return g;
}

function sobrancelha(ctx, s, e, cor, h, esp) {
  // s = sinal do lado na tela (-1 esquerda, +1 direita)
  const b = e.sobrancelhas;
  const alt = -b.altura * 0.05 + (s > 0 ? b.assimetria : -b.assimetria) * 0.03;
  const yi = -0.58 + alt - b.interna * 0.065;
  const yo = -0.585 + alt + b.interna * 0.015;
  const xi = 0.075 * s, xo = 0.275 * s;
  const ym = (yi + yo) / 2 - 0.022;
  const w = (esp ?? 0.05) * h;
  return ctx.stroke(tpath(`M${xi},${yi} Q${(xi + xo) / 2},${ym} ${xo},${yo}`, { sx: h, sy: h }), w, cor);
}

function boca(ctx, e, h, dx = 0) {
  const b = e.boca;
  const y = -0.185, w = 0.1;
  const S = (d) => tpath(d, { sx: h, sy: h, dx: dx * h });
  const lw = 0.028 * h;
  const ab = Math.max(0.15, b.abertura || 0.5);
  switch (b.forma) {
    case 'sorriso': return ctx.stroke(S(`M${-w},${y - 0.01} Q0,${y + 0.06} ${w},${y - 0.01}`), lw, COR_BOCA);
    case 'sorriso-aberto':
      return ctx.flat(S(`M${-w * 1.05},${y - 0.015} Q0,${y - 0.03} ${w * 1.05},${y - 0.015} Q${w * 0.7},${y + 0.08 * ab + 0.02} 0,${y + 0.085 * ab + 0.02} Q${-w * 0.7},${y + 0.08 * ab + 0.02} ${-w * 1.05},${y - 0.015} Z`), COR_BOCA, `stroke="${ctx.line}" stroke-width="${n(lw * 0.5)}" stroke-linejoin="round"`)
        + ctx.flat(S(`M${-w * 0.8},${y - 0.012} Q0,${y - 0.024} ${w * 0.8},${y - 0.012} L${w * 0.7},${y + 0.01} Q0,${y + 0.004} ${-w * 0.7},${y + 0.01} Z`), '#f4efe6');
    case 'triste': return ctx.stroke(S(`M${-w},${y + 0.025} Q0,${y - 0.035} ${w},${y + 0.025}`), lw, COR_BOCA);
    case 'aberta':
      return ctx.flat(S(`M${-w * 0.8},${y} Q0,${y - 0.03} ${w * 0.8},${y} Q${w * 0.7},${y + 0.09 * ab} 0,${y + 0.1 * ab} Q${-w * 0.7},${y + 0.09 * ab} ${-w * 0.8},${y} Z`), COR_BOCA, `stroke="${ctx.line}" stroke-width="${n(lw * 0.5)}" stroke-linejoin="round"`);
    case 'o': return `<ellipse cx="${n(dx * h)}" cy="${n((y + 0.01) * h)}" rx="${n(0.035 * h)}" ry="${n(0.045 * h * (0.6 + ab * 0.6))}" fill="${COR_BOCA}" stroke="${ctx.line}" stroke-width="${n(lw * 0.5)}"/>`;
    case 'dentes':
      return ctx.flat(S(`M${-w * 1.1},${y - 0.02} L${w * 1.1},${y - 0.02} Q${w * 1.15},${y + 0.035} ${w},${y + 0.04} L${-w},${y + 0.04} Q${-w * 1.15},${y + 0.035} ${-w * 1.1},${y - 0.02} Z`), '#f1ebe0', `stroke="${ctx.line}" stroke-width="${n(lw * 0.6)}" stroke-linejoin="round"`)
        + ctx.stroke(S(`M${-w},${y + 0.01} L${w},${y + 0.01} M${-w * 0.35},${y - 0.02} L${-w * 0.35},${y + 0.04} M${w * 0.35},${y - 0.02} L${w * 0.35},${y + 0.04}`), lw * 0.35, ctx.line);
    case 'ondulada': return ctx.stroke(S(`M${-w},${y} Q${-w / 2},${y - 0.03} 0,${y} Q${w / 2},${y + 0.03} ${w},${y}`), lw, COR_BOCA);
    case 'reta-tensa': return ctx.stroke(S(`M${-w * 0.9},${y} L${w * 0.9},${y}`), lw, COR_BOCA);
    case 'torta': return ctx.stroke(S(`M${-w},${y + 0.012} Q${0.01},${y + 0.01} ${w},${y - 0.03}`), lw, COR_BOCA);
    default: return ctx.stroke(S(`M${-w * 0.85},${y - 0.005} Q0,${y + 0.018} ${w * 0.85},${y - 0.005}`), lw, COR_BOCA);
  }
}

function extras(ctx, e, h, lado = false) {
  let g = '';
  const S = (d) => tpath(d, { sx: h, sy: h });
  for (const x of e.extras) {
    if (x === 'rubor') g += lado
      ? `<ellipse cx="${n(0.26 * h)}" cy="${n(-0.27 * h)}" rx="${n(0.07 * h)}" ry="${n(0.035 * h)}" fill="#e2735a" opacity=".38"/>`
      : `<g opacity=".38"><ellipse cx="${n(-0.27 * h)}" cy="${n(-0.29 * h)}" rx="${n(0.075 * h)}" ry="${n(0.04 * h)}" fill="#e2735a"/><ellipse cx="${n(0.27 * h)}" cy="${n(-0.29 * h)}" rx="${n(0.075 * h)}" ry="${n(0.04 * h)}" fill="#e2735a"/></g>`;
    if (x === 'suor') g += ctx.flat(S(lado ? 'M-0.2,-0.78 C-0.16,-0.72 -0.15,-0.68 -0.18,-0.66 C-0.21,-0.65 -0.24,-0.68 -0.22,-0.72 Z' : 'M0.4,-0.78 C0.44,-0.72 0.45,-0.68 0.42,-0.66 C0.39,-0.65 0.36,-0.68 0.38,-0.72 Z'), '#bfe3f2', `stroke="${ctx.line}" stroke-width="${n(ctx.iw * 0.6)}"`);
    if (x === 'lagrima') g += ctx.flat(S(lado ? 'M0.3,-0.36 C0.33,-0.3 0.34,-0.25 0.31,-0.23 C0.28,-0.22 0.26,-0.25 0.27,-0.3 Z' : 'M-0.19,-0.36 C-0.16,-0.3 -0.15,-0.25 -0.18,-0.23 C-0.21,-0.22 -0.23,-0.25 -0.22,-0.3 Z M0.15,-0.36 C0.18,-0.3 0.19,-0.25 0.16,-0.23 C0.13,-0.22 0.11,-0.25 0.12,-0.3 Z'), '#bfe3f2', `stroke="${ctx.line}" stroke-width="${n(ctx.iw * 0.6)}"`);
    if (x === 'rugas-testa') g += ctx.stroke(S(lado ? 'M0.3,-0.7 Q0.36,-0.72 0.4,-0.7' : 'M-0.12,-0.7 Q0,-0.73 0.12,-0.7 M-0.08,-0.76 Q0,-0.78 0.08,-0.76'), ctx.iw * 0.6, '#8a5a48', 'opacity=".55"');
  }
  return g;
}

function marcas(ctx, C, h, vista) {
  let g = '';
  for (const m of C.rosto?.marcas ?? []) {
    // lado R = direita do personagem. Na frente fica à esquerda da tela.
    const sFrente = m.lado === 'L' ? 1 : -1;
    if (vista === 'costas') continue;
    if (vista === 'lado' && m._ladoProximo === false) continue;
    const cor = m.cor ?? mix(C.paleta.pele, '#7a3b30', 0.45);
    const pos = {
      sobrancelha: vista === 'lado' ? [0.28, -0.6, 0.36, -0.48] : [0.16, -0.66, 0.24, -0.5],
      bochecha: vista === 'lado' ? [0.2, -0.34, 0.3, -0.26] : [0.2, -0.36, 0.3, -0.26],
      olho: vista === 'lado' ? [0.26, -0.58, 0.32, -0.3] : [0.15, -0.6, 0.2, -0.3],
    }[m.regiao ?? 'bochecha'];
    if (!pos) continue;
    const s = vista === 'lado' ? 1 : sFrente;
    if (m.tipo === 'faixa-olhos') continue;
    if (m.tipo === 'cicatriz') g += ctx.stroke(tpath(`M${pos[0] * s},${pos[1]} L${pos[2] * s},${pos[3]}`, { sx: h, sy: h }), ctx.iw * 1.1, cor);
    else if (m.tipo === 'pinta') g += `<circle cx="${n(pos[2] * s * h)}" cy="${n(pos[3] * h)}" r="${n(0.014 * h)}" fill="${cor}"/>`;
  }
  return g;
}

// ---------------------------------------------------------------- montagem
export function cabeca(ctx, C, A, vista, expr) {
  const h = A.h;
  const e = resolverExpressao(expr);
  const pal = C.paleta;
  const S = (d, sx = 1) => tpath(d, { sx: h * sx, sy: h });
  const esp = A.P;
  const reptil = esp.focinho === 'reptil';
  const caveira = esp.caveira;
  const pele = caveira ? (pal.osso ?? '#e6dcc4') : pal.pele;
  const peleS = caveira ? mix(pele, '#6b6250', 0.35) : (pal.peleSombra ?? mix(pal.pele, '#5a2f2a', 0.22));
  const hairStyle = C.cabelo?.estilo ?? 'careca';
  const hair = CABELO[hairStyle];
  const hairC = C.cabelo?.cor ?? pal.cabelo ?? '#4a3020';
  const hairS = mix(hairC, '#140d10', 0.28);
  const beardStyle = C.barba?.estilo ?? 'nenhuma';
  const beard = BARBA[beardStyle];
  const beardC = C.barba?.cor ?? hairC;
  const orelhaTipo = C.rosto?.orelhas ?? esp.orelhas;
  const eyeC = C.rosto?.corOlhos ?? pal.olhos ?? '#1c1512';
  const browC = mix(hairC, '#140d10', 0.35);
  const out = [];
  let tras = '';

  if (vista === 'frente' || vista === 'costas') {
    const costas = vista === 'costas';
    // cabelo longo atrás vai numa camada própria, desenhada atrás do tronco
    if (hair?.tras && !costas) tras = ctx.part('cabelo-tras', S(hair.tras), hairC, hairS, { tex: 'cabelo' });
    if (esp.chifres && costas) out.push(chifres(ctx, h, pal, 'frente'));
    const o = C._capuzLevantado ? null : ORELHA[orelhaTipo]; // capuz levantado esconde as orelhas
    const orelhasDepois = !costas && !!hair?.tras && orelhaTipo !== 'humana';
    const orelhas = () => (o ? [-1, 1].map((s) => ctx.part(`orelha-${s < 0 ? (costas ? 'L' : 'R') : (costas ? 'R' : 'L')}`, S(o.frente(s)), pele, peleS, { lw: ctx.lw * 0.8 })).join('') : '') + acessoriosCabeca(ctx, C, h, vista, 'orelha');
    if (!orelhasDepois) out.push(orelhas());
    const cranio = reptil ? FOCINHO_FRENTE : CRANIO[ctx.prim ? 'primitiva' : 'suave'];
    out.push(ctx.part('cranio', S(cranio), pele, peleS));
    if (!costas) {
      let rosto = '';
      if (beard && beardStyle !== 'nenhuma' && beard.frente) {
        const d = S(beard.frente) + (beard.furo ? ' ' + ell(beard.furo[0] * h, beard.furo[1] * h, beard.furo[2] * h, beard.furo[3] * h) : '');
        if (beardStyle === 'rala') rosto += `<path id="${ctx.id('barba')}" d="${d}" fill="${ctx.cor(beardC)}" fill-rule="evenodd" opacity=".35"/>`;
        else rosto += ctx.part('barba', d, beardC, mix(beardC, '#140d10', 0.28), { tex: 'cabelo', attrs: 'fill-rule="evenodd"',
          inner: ctx.det >= 1 && !ctx.prim ? ctx.stroke(S('M-0.3,-0.12 Q-0.26,-0.04 -0.18,0.0 M0.3,-0.12 Q0.26,-0.04 0.18,0.0'), ctx.iw * 0.7, mix(beardC, '#140d10', 0.35)) : '' });
      }
      if (beard?.trancas) for (const [tx, y0, y1] of beard.trancas) {
        rosto += `<g id="${ctx.id('tranca')}">` + tranca(tx, y0, y1).map((t) => t.tipo === 'elo'
          ? ctx.part('tranca-elo', ell(t.cx * h, t.cy * h, t.rx * h, t.ry * h), beardC, mix(beardC, '#140d10', 0.28), { lw: ctx.iw * 1.1, noRim: true })
          : ctx.part('tranca-conta', ell(t.cx * h, t.cy * h, t.r * h, t.r * h), C.barba?.contas ?? '#c79a45', mix(C.barba?.contas ?? '#c79a45', '#000000', 0.3), { lw: ctx.iw * 1.1, noRim: true })).join('') + '</g>';
      }
      rosto += `<g id="${ctx.id('rosto')}">`;
      for (const m of C.rosto?.marcas ?? []) if (m.tipo === 'faixa-olhos') rosto += ctx.flat(S('M-0.36,-0.47 C-0.2,-0.52 0.2,-0.52 0.36,-0.47 C0.32,-0.4 0.2,-0.38 0,-0.39 C-0.2,-0.38 -0.32,-0.4 -0.36,-0.47 Z'), m.cor ?? '#5a1c22', `opacity="${m.opacidade ?? 0.4}"`);
      if (C.rosto?.rugas) rosto += ctx.stroke(S('M-0.2,-0.3 Q-0.25,-0.22 -0.2,-0.14 M0.2,-0.3 Q0.25,-0.22 0.2,-0.14 M-0.1,-0.72 Q0,-0.74 0.1,-0.72'), ctx.iw * 0.6, peleS, 'opacity=".75"');
      if (beard?.bigode && beardStyle !== 'rala') rosto += ctx.part('bigode', S(beard.bigode), beardC, mix(beardC, '#140d10', 0.28), { lw: ctx.iw * 1.2, noRim: true });
      if (caveira) {
        rosto += `<g id="${ctx.id('olhos')}">` + [-1, 1].map((s) => ctx.flat(ell(0.17 * s * h, -0.44 * h, 0.09 * h, 0.1 * h), '#2a2024')).join('')
          + [-1, 1].map((s) => `<circle cx="${n((0.17 * s + e.olhar[0] * 0.03) * h)}" cy="${n(-0.44 * h)}" r="${n(0.022 * h)}" fill="${C.rosto?.corOlhos ?? '#9fe3ff'}"/>`).join('') + '</g>';
        rosto += ctx.flat(S('M0,-0.34 L0.04,-0.26 L-0.04,-0.26 Z'), '#2a2024');
        rosto += ctx.stroke(S('M-0.12,-0.14 L0.12,-0.14 M-0.06,-0.18 L-0.06,-0.1 M0,-0.18 L0,-0.1 M0.06,-0.18 L0.06,-0.1'), ctx.iw * 0.8, '#2a2024');
      } else {
        const ey = reptil ? -0.56 : -0.44, ex = reptil ? 0.22 : 0.17;
        rosto += `<g id="${ctx.id('olhos')}">${olho(ctx, -ex, ey, e, eyeC, h, -1)}${olho(ctx, ex, ey, e, eyeC, h, 1)}`;
        if (C.rosto?.cilios && !['fechado', 'feliz', 'apertado'].includes(e.olhos)) rosto += [-1, 1].map((s) => ctx.stroke(S(`M${s * (ex + 0.03)},${ey - 0.04} L${s * (ex + 0.07)},${ey - 0.07}`), ctx.iw * 0.8, eyeC === '#1c1512' ? eyeC : '#1c1512')).join('');
        rosto += '</g>';
        if (!reptil) rosto += `<g id="${ctx.id('sobrancelhas')}">${sobrancelha(ctx, -1, e, browC, h, C.rosto?.sobrancelhaEspessura)}${sobrancelha(ctx, 1, e, browC, h, C.rosto?.sobrancelhaEspessura)}</g>`;
        else rosto += `<g id="${ctx.id('sobrancelhas')}">${ctx.stroke(S(`M-0.32,${-0.68 - e.sobrancelhas.altura * 0.04 + e.sobrancelhas.interna * 0.03} L-0.12,${-0.66 - e.sobrancelhas.interna * 0.05}`), ctx.iw * 1.6, peleS)}${ctx.stroke(S(`M0.32,${-0.68 - e.sobrancelhas.altura * 0.04 + e.sobrancelhas.interna * 0.03} L0.12,${-0.66 - e.sobrancelhas.interna * 0.05}`), ctx.iw * 1.6, peleS)}</g>`;
        const nariz = C.rosto?.nariz ?? (esp.cabecas < 3.5 && !reptil ? 'grande' : 'pequeno');
        rosto += `<g id="${ctx.id('nariz')}">`;
        if (reptil) rosto += [-1, 1].map((s) => `<ellipse cx="${n(0.07 * s * h)}" cy="${n(-0.3 * h)}" rx="${n(0.018 * h)}" ry="${n(0.01 * h)}" fill="${ctx.line}"/>`).join('');
        else if (nariz === 'grande') rosto += ctx.part('nariz-forma', ell(0, -0.32 * h, 0.08 * h, 0.065 * h), mix(pele, '#d06a5a', 0.12), peleS, { lw: ctx.iw * 1.2, noRim: true });
        else if (nariz === 'largo') rosto += ctx.stroke(S('M-0.06,-0.3 Q0,-0.26 0.06,-0.3'), ctx.iw, peleS);
        else rosto += ctx.prim ? ctx.stroke(S('M-0.015,-0.31 L0.02,-0.31'), ctx.iw * 1.1, peleS) : ctx.stroke(S('M0.0,-0.39 Q0.055,-0.31 -0.01,-0.285'), ctx.iw * 1.05, peleS);
        rosto += '</g>';
        rosto += `<g id="${ctx.id('boca')}">${reptil ? ctx.stroke(S(e.boca.forma.startsWith('sorriso') ? 'M-0.26,-0.16 Q0,-0.08 0.26,-0.16' : e.boca.forma === 'triste' ? 'M-0.26,-0.12 Q0,-0.18 0.26,-0.12' : 'M-0.26,-0.14 Q0,-0.12 0.26,-0.14'), ctx.iw * 1.2, COR_BOCA) : boca(ctx, e, h)}</g>`;
        if (esp.presas) {
          const t = esp.presas === 'grandes' ? 0.09 : 0.055;
          rosto += `<g id="${ctx.id('presas')}">` + [-1, 1].map((s) => ctx.flat(S(`M${0.09 * s},-0.17 L${0.115 * s},${-0.17 - t} L${0.14 * s},-0.17 Z`), '#f1e8d2', `stroke="${ctx.line}" stroke-width="${n(ctx.iw * 0.7)}" stroke-linejoin="round"`)).join('') + '</g>';
        }
        rosto += marcas(ctx, C, h, 'frente');
        rosto += extras(ctx, e, h);
      }
      rosto += '</g>';
      out.push(rosto);
    }
    if (hair && hairStyle !== 'careca' && !(C._capuzLevantado && !hair.tras)) {
      const d = costas ? hair.costas : (ctx.prim ? hair.prim ?? hair.frente : hair.frente);
      out.push(ctx.part('cabelo', S(d), hairC, hairS, { tex: 'cabelo',
        inner: !costas && !ctx.prim && ctx.det >= 1 ? ctx.stroke(S('M-0.2,-0.95 C-0.1,-0.99 0.04,-0.99 0.14,-0.95'), ctx.iw * 0.75, hairS) + (ctx.det >= 2 ? ctx.stroke(S('M0.24,-0.92 C0.32,-0.88 0.38,-0.82 0.42,-0.74 M-0.38,-0.84 C-0.34,-0.88 -0.3,-0.9 -0.26,-0.92'), 1.2, hairS) : '') + (hair.linhas?.frente ? ctx.stroke(S(hair.linhas.frente), ctx.iw * 0.7, hairS) : '') : '' }));
      for (const [i, x] of (hair.extras?.[costas ? 'costas' : 'frente'] ?? []).entries()) out.push(ctx.part(`cabelo-extra-${i}`, S(x), hairC, hairS, { tex: 'cabelo', lw: ctx.lw * 0.85 }));
    }
    if (orelhasDepois) out.push(orelhas());
    out.push(acessoriosCabeca(ctx, C, h, vista, 'cabelo'));
    if (esp.chifres && !costas) out.push(chifres(ctx, h, pal, 'frente'));
    if (costas && beard && beardStyle === 'longa') out.unshift(ctx.part('barba-costas', S('M-0.4,-0.1 C-0.3,0.3 0.3,0.3 0.4,-0.1 Z'), beardC, mix(beardC, '#140d10', 0.28)));
  } else {
    // ---- perfil (olhando para +x)
    if (hair?.tras) { /* cabelo longo de perfil já inclui a parte de trás */ }
    const cranio = reptil ? FOCINHO_LADO : CRANIO_LADO[ctx.prim ? 'primitiva' : 'suave'];
    if (esp.chifres) out.push(chifres(ctx, h, pal, 'lado-tras'));
    out.push(ctx.part('cranio', S(cranio), pele, peleS));
    let rosto = '';
    if (beard && beardStyle !== 'nenhuma' && !reptil && !caveira && beard.lado) {
      const d = S(beard.lado) + (beard.furo ? ' ' + ell(0.4 * h, -0.19 * h, 0.08 * h, 0.05 * h) : '');
      if (beardStyle === 'rala') rosto += `<path id="${ctx.id('barba')}" d="${d}" fill="${ctx.cor(beardC)}" fill-rule="evenodd" opacity=".35"/>`;
      else rosto += ctx.part('barba', d, beardC, mix(beardC, '#140d10', 0.28), { tex: 'cabelo', attrs: 'fill-rule="evenodd"' });
    }
    if (beard?.trancas && !reptil && !caveira) rosto += `<g id="${ctx.id('tranca')}">` + tranca(0.34, 0.4, 1.0).map((t) => t.tipo === 'elo'
      ? ctx.part('tranca-elo', ell(t.cx * h, t.cy * h, t.rx * h, t.ry * h), beardC, mix(beardC, '#140d10', 0.28), { lw: ctx.iw * 1.1, noRim: true })
      : ctx.part('tranca-conta', ell(t.cx * h, t.cy * h, t.r * h, t.r * h), C.barba?.contas ?? '#c79a45', mix(C.barba?.contas ?? '#c79a45', '#000000', 0.3), { lw: ctx.iw * 1.1, noRim: true })).join('') + '</g>';
    rosto += `<g id="${ctx.id('rosto')}">`;
    for (const m of C.rosto?.marcas ?? []) if (m.tipo === 'faixa-olhos') rosto += ctx.flat(S('M0.14,-0.47 C0.26,-0.51 0.4,-0.5 0.47,-0.47 L0.47,-0.4 C0.38,-0.38 0.26,-0.38 0.14,-0.4 Z'), m.cor ?? '#5a1c22', `opacity="${m.opacidade ?? 0.4}"`);
    if (C.rosto?.rugas) rosto += ctx.stroke(S('M0.36,-0.3 Q0.32,-0.22 0.36,-0.15'), ctx.iw * 0.6, peleS, 'opacity=".75"');
    if (beard?.bigodeLado && beardStyle !== 'rala' && !reptil && !caveira) rosto += ctx.part('bigode', S(beard.bigodeLado), beardC, mix(beardC, '#140d10', 0.28), { lw: ctx.iw * 1.2, noRim: true });
    if (caveira) {
      rosto += `<g id="${ctx.id('olhos')}">${ctx.flat(ell(0.28 * h, -0.45 * h, 0.08 * h, 0.1 * h), '#2a2024')}<circle cx="${n(0.3 * h)}" cy="${n(-0.45 * h)}" r="${n(0.02 * h)}" fill="${C.rosto?.corOlhos ?? '#9fe3ff'}"/></g>`;
      rosto += ctx.stroke(S('M0.24,-0.14 L0.44,-0.14 M0.3,-0.18 L0.3,-0.1 M0.37,-0.18 L0.37,-0.1'), ctx.iw * 0.8, '#2a2024');
    } else {
      const ex = reptil ? 0.3 : 0.31, ey = reptil ? -0.6 : -0.44;
      const eL = { ...e, olhar: [Math.max(0, e.olhar[0]), e.olhar[1]] };
      rosto += `<g id="${ctx.id('olhos')}">${olho(ctx, ex, ey, eL, eyeC, h, 1)}${C.rosto?.cilios && !['fechado', 'feliz', 'apertado'].includes(e.olhos) ? ctx.stroke(S(`M${ex - 0.03},${ey - 0.045} L${ex - 0.07},${ey - 0.08}`), ctx.iw * 0.8, '#1c1512') : ''}</g>`;
      const b = e.sobrancelhas;
      if (!reptil) rosto += `<g id="${ctx.id('sobrancelhas')}">${ctx.stroke(S(`M${0.24},${-0.585 - b.altura * 0.05 + b.interna * 0.01} Q0.31,${-0.61 - b.altura * 0.05} 0.39,${-0.565 - b.altura * 0.05 - b.interna * 0.06}`), (C.rosto?.sobrancelhaEspessura ?? 0.05) * h, browC)}</g>`;
      const nariz = C.rosto?.nariz ?? (esp.cabecas < 3.5 && !reptil ? 'grande' : 'pequeno');
      if (nariz === 'grande') rosto += ctx.part('nariz-forma', ell(0.5 * h, -0.33 * h, 0.08 * h, 0.065 * h), mix(pele, '#d06a5a', 0.12), peleS, { lw: ctx.iw * 1.2, noRim: true });
      if (reptil) rosto += `<ellipse cx="${n(0.74 * h)}" cy="${n(-0.38 * h)}" rx="${n(0.02 * h)}" ry="${n(0.012 * h)}" fill="${ctx.line}"/>` + ctx.stroke(S(e.boca.forma.startsWith('sorriso') ? 'M0.2,-0.2 Q0.5,-0.16 0.74,-0.22' : 'M0.2,-0.18 Q0.5,-0.16 0.74,-0.2'), ctx.iw * 1.1, COR_BOCA);
      else {
        const f = e.boca.forma, y = -0.195;
        let m;
        if (f === 'sorriso' || f === 'sorriso-aberto') m = `M0.33,${y - 0.03} Q0.38,${y + 0.02} 0.45,${y - 0.005}`;
        else if (f === 'triste') m = `M0.34,${y + 0.02} Q0.39,${y - 0.02} 0.45,${y}`;
        else m = `M0.35,${y} L0.455,${y}`;
        rosto += `<g id="${ctx.id('boca')}">`;
        if (f === 'aberta' || f === 'o' || f === 'sorriso-aberto' || f === 'dentes') rosto += ctx.flat(S(e.boca.fala ? `M0.3,${y - 0.022} L0.478,${y - 0.022} Q0.48,${y + 0.15 * e.boca.abertura} 0.405,${y + 0.15 * e.boca.abertura} Q0.33,${y + 0.12 * e.boca.abertura} 0.3,${y - 0.022} Z` : `M0.36,${y - 0.02} L0.47,${y - 0.02} L0.46,${y + 0.05} L0.38,${y + 0.04} Z`), COR_BOCA, e.boca.fala ? `stroke="${ctx.line}" stroke-width="${n(0.012 * h)}" stroke-linejoin="round"` : '');
        rosto += ctx.stroke(S(m), 0.026 * h, COR_BOCA) + '</g>';
      }
      if (esp.presas) rosto += ctx.flat(S('M0.38,-0.17 L0.4,-0.26 L0.43,-0.17 Z'), '#f1e8d2', `stroke="${ctx.line}" stroke-width="${n(ctx.iw * 0.7)}"`);
      rosto += marcas(ctx, C, h, 'lado');
      rosto += extras(ctx, e, h, true);
    }
    rosto += '</g>';
    out.push(rosto);
    const o = C._capuzLevantado ? null : ORELHA[orelhaTipo]; // capuz levantado esconde as orelhas
    const longo = !!hair?.tras;
    const orelha = () => (o ? ctx.part('orelha', S(o.lado()), pele, peleS, { lw: ctx.lw * 0.8 }) : '') + acessoriosCabeca(ctx, C, h, 'lado', 'orelha');
    if (!longo) out.push(orelha());
    if (hair && hairStyle !== 'careca' && !(C._capuzLevantado && !hair.tras)) {
      out.push(ctx.part('cabelo', S(hair.lado), hairC, hairS, { tex: 'cabelo',
        inner: hair.linhas?.lado && ctx.det >= 1 ? ctx.stroke(S(hair.linhas.lado), ctx.iw * 0.8, hairS) : '' }));
      for (const [i, x] of (hair.extras?.lado ?? []).entries()) out.push(ctx.part(`cabelo-extra-${i}`, S(x), hairC, hairS, { tex: 'cabelo', lw: ctx.lw * 0.85 }));
    }
    if (longo && orelhaTipo !== 'humana') out.push(orelha());
    out.push(acessoriosCabeca(ctx, C, h, 'lado', 'cabelo'));
    if (esp.chifres) out.push(chifres(ctx, h, pal, 'lado'));
  }
  return { svg: out.join('\n'), tras, inclinacao: e.cabeca.inclinacao };
}

function chifres(ctx, h, pal, modo) {
  const c = pal.chifres ?? '#e6dccb', cs = mix(c, '#5b4a3a', 0.35);
  const S = (d) => tpath(d, { sx: h, sy: h });
  if (modo === 'frente') {
    // chifres que sobem e curvam para fora (base larga, ponta fina)
    return ctx.part('chifres', S('M-0.16,-0.88 C-0.18,-1.1 -0.3,-1.2 -0.4,-1.38 C-0.46,-1.24 -0.48,-1.06 -0.36,-0.84 Z M0.16,-0.88 C0.18,-1.1 0.3,-1.2 0.4,-1.38 C0.46,-1.24 0.48,-1.06 0.36,-0.84 Z'), c, cs, { lw: ctx.lw * 0.85,
      inner: ctx.stroke(S('M-0.2,-0.96 L-0.38,-0.94 M-0.24,-1.06 L-0.4,-1.06 M0.2,-0.96 L0.38,-0.94 M0.24,-1.06 L0.4,-1.06'), ctx.iw * 0.5, cs) });
  }
  if (modo === 'lado-tras') return ctx.part('chifre-tras', S('M-0.04,-0.9 C-0.06,-1.12 -0.1,-1.26 -0.2,-1.4 C-0.26,-1.24 -0.24,-1.04 -0.2,-0.86 Z'), mix(c, '#000000', 0.15), cs, { lw: ctx.lw * 0.85 });
  return ctx.part('chifre', S('M0.12,-0.9 C0.1,-1.12 0.04,-1.26 -0.06,-1.42 C-0.12,-1.26 -0.1,-1.06 -0.04,-0.86 Z'), c, cs, { lw: ctx.lw * 0.85 });
}
