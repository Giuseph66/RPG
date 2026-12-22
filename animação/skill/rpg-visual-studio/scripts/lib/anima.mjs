// Camada de animação do rig: poses numéricas interpoláveis, cinemática direta
// (âncoras de mão, pé, cabeça e item), contato com o chão e pano ao vento.
// Só vista lateral. Roda no navegador (sem Node). Ângulos iguais aos das poses JSON.
import { anatomia } from './species.mjs';
import { ESTILO_PADRAO, Ctx } from './draw.mjs';
import { renderEntidade, resolverEstilo } from './document.mjs';
import { desenharSvg } from './canvas.mjs';
import { PX_POR_CM } from './util.mjs';

const G = Math.PI / 180;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const entre = (t, a, b) => clamp((t - a) / (b - a || 1e-6));
export const E = {
  lin: (t) => t,
  io: (t) => t * t * (3 - 2 * t),
  in: (t) => t * t * t,
  out: (t) => 1 - (1 - t) ** 3,
  forte: (t) => 1 - (1 - t) ** 5,
  volta: (t) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2, // passa do ponto e volta
  antes: (t) => 2.2 * t * t * t - 1.2 * t * t, // recua antes de ir
  mola: (t) => (t === 0 ? 0 : t === 1 ? 1 : 1 + 2 ** (-9 * t) * Math.sin((t * 9 - 0.75) * (2 * Math.PI / 3))),
};

/** Mistura duas poses/objetos numéricos. Chave ausente assume o valor da base. */
export function mist(a, b, t, base = {}) {
  const o = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const va = a[k] ?? base[k] ?? 0, vb = b[k] ?? base[k] ?? 0;
    o[k] = typeof va === 'number' && typeof vb === 'number' ? va + (vb - va) * t : t < 0.5 ? va : vb;
  }
  return o;
}
/** Trilha de quadros-chave: [[tempo, valor, curva], ...]. A curva vale para CHEGAR ao quadro. */
export function trilha(t, ks, base) {
  if (t <= ks[0][0]) return ks[0][1];
  for (let i = 1; i < ks.length; i++) if (t < ks[i][0]) {
    const [t0, a] = ks[i - 1], [t1, b, e] = ks[i], u = (E[e] ?? E.io)((t - t0) / (t1 - t0));
    return typeof a === 'number' ? lerp(a, b, u) : mist(a, b, u, base);
  }
  return ks.at(-1)[1];
}
export const soma = (a, b, k = 1) => { const o = { ...a }; for (const q in b) o[q] = (o[q] ?? 0) + b[q] * k; return o; };

export const REP = { tronco: 0, cabeca: 0, ombroR: 2, cotoveloR: -10, punhoR: 0, ombroL: -2, cotoveloL: -10, punhoL: 0, quadrilR: 0, joelhoR: 0, tornozeloR: 0, quadrilL: 0, joelhoL: 0, tornozeloL: 0, rot: 0,
  pR: 0.05, pL: -0.05, eR: 0, eL: 0, aR: 0, aL: 0, ag: 0.02 };

const gira = ([x, y], [px, py], g) => { const c = Math.cos(g * G), s = Math.sin(g * G); x -= px; y -= py; return [px + x * c - y * s, py + x * s + y * c]; };

/**
 * Pernas por cinemática inversa: pX = pé à frente/atrás do quadril, eX = altura do pé,
 * aX = inclinação do pé (graus), ag = agachamento. Tudo em comprimentos de perna.
 * Interpolar estes números mantém os dois pés no chão. `livre: 1` usa os ângulos crus.
 */
export function resolverPernas(A, pose) {
  const p = { ...REP, ...pose };
  if (p.livre) return p;
  const a = A.coxa, b = A.canela, LL = a + b, alt = LL * 0.997 * (1 - p.ag), c = Math.cos(-p.rot * G), s = Math.sin(-p.rot * G);
  for (const L of ['R', 'L']) {
    const wx = p['p' + L] * LL, wy = alt - p['e' + L] * LL, x = wx * c - wy * s, y = wx * s + wy * c;
    const d = clamp(Math.hypot(x, y), LL * 0.2, LL * 0.998), fi = Math.atan2(-x, y);
    const be = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)), ga = Math.acos(clamp((b * b + d * d - a * a) / (2 * b * d), -1, 1));
    p['quadril' + L] = (fi - be) / G; p['joelho' + L] = (be + ga) / G; p['tornozelo' + L] = p['a' + L] - p['quadril' + L] - p['joelho' + L] - p.rot;
  }
  return p;
}

/** Ciclo de marcha ligado à distância percorrida (px): o pé de apoio não desliza. */
export function marcha(A, dist, { passo = 0.34, apoio = 0.6, alto = 0.1, corrida = 0, f = 1 } = {}) {
  const LL = A.coxa + A.canela, ciclo = 2 * passo * LL / apoio, o = {};
  const fi = dist / ciclo;
  for (const [L, d] of [['R', 0], ['L', 0.5]]) {
    const q = (((fi + d) % 1) + 1) % 1;
    if (q < apoio) { o['p' + L] = passo * (1 - 2 * q / apoio) * f; o['e' + L] = 0; o['a' + L] = f * (q > apoio * 0.7 ? 34 * (q / apoio - 0.7) / 0.3 : -14 * Math.max(0, 1 - q / apoio * 5)); } else { const u = (q - apoio) / (1 - apoio); o['p' + L] = passo * (-1 + 2 * E.io(u)) * f; o['e' + L] = alto * Math.sin(Math.PI * u) ** 0.8 * (corrida ? 1.2 - 0.5 * u : 1) * f; o['a' + L] = f * lerp(corrida ? 62 : 34, -14, u); }
  }
  const b = Math.sin(fi * Math.PI * 2);
  o.ag = (corrida ? 0.12 : 0.03) + (corrida ? 0.05 : 0.015) * Math.cos(fi * Math.PI * 4) * f;
  o.osc = b; o.fase = fi;
  return o;
}

/** Cinemática direta de perfil, em coordenadas do personagem (olhando para +x). */
export function cinematica(A, pose) {
  const p = resolverPernas(A, pose);
  const h = A.h, hy = A.quadrilY, quad = [0, hy], sy = A.ombroY + 0.08 * h;
  const R = (q) => gira(q, quad, p.rot), T = (q) => R(gira(q, quad, p.tronco));
  const o = {};
  for (const L of ['R', 'L']) {
    const om = [0, sy], co = [0, sy + A.braco], pu = [0, co[1] + A.antebraco];
    const g3 = (q) => gira(q, pu, p['punho' + L]), g2 = (q) => gira(q, co, p['cotovelo' + L]), g1 = (q) => T(gira(q, om, p['ombro' + L]));
    o['ombro' + L] = g1(om); o['cotovelo' + L] = g1(co); o['punho' + L] = g1(g2(pu));
    o['mao' + L] = g1(g2(g3([0, pu[1] + A.maoR * 0.78])));
    const jo = [0, hy + A.coxa], to = [0, jo[1] + A.canela], f = A.pe / (0.44 * h), yb = to[1] + A.tornozelo;
    const p3 = (q) => gira(q, to, p['tornozelo' + L]), p2 = (q) => gira(q, jo, p['joelho' + L]), p1 = (q) => R(gira(q, quad, p['quadril' + L]));
    o['joelho' + L] = p1(jo); o['tornozelo' + L] = p1(p2(to));
    o['calc' + L] = p1(p2(p3([-0.13 * h * f, yb]))); o['ponta' + L] = p1(p2(p3([0.35 * h * f, yb])));
  }
  const pesc = [0.04 * h, A.chinY + 0.04 * h];
  const C = (q) => T(gira(q, pesc, p.cabeca));
  o.queixo = C([0.12 * h, A.chinY]); o.cabeca = C([0, A.chinY - 0.5 * h]); o.boca = C([0.42 * h, A.chinY - 0.18 * h]); o.topo = C([0, A.chinY - h]);
  o.peito = T([0.1 * h, A.ombroY + 0.5 * h]); o.quadril = R(quad); o.costas = T([-0.3 * h, A.ombroY + 0.4 * h]);
  o.chao = Math.max(o.calcR[1], o.pontaR[1], o.calcL[1], o.pontaL[1], o.joelhoR[1] + A.canelaW * 0.45, o.joelhoL[1] + A.canelaW * 0.45, o.maoR[1] + A.maoR * 0.6 > 0 && p.rot > 50 ? 0 : -1e9);
  if (Math.abs(p.rot) > 55) o.chao = Math.max(o.chao, o.costas[1] + 0.22 * h, o.quadril[1] + 0.3 * h);
  return o;
}

/** Curva um pano preso em (x0,y0): graus de desvio crescem com a profundidade. */
function pano(x0, y0, L, { vento = 0, onda = 0, freq = 1, t = 0, fase = 0, ini = 0 }) {
  const N = 28, px = [0], py = [0], an = [0], ds = L * 1.5 / N;
  for (let i = 1; i <= N; i++) {
    const s = i / N * 1.5, k = clamp((s - ini) / (1 - ini + 1e-6), 0, 1.2);
    const a = (vento * Math.min(1, k * 1.7) + onda * k * Math.sin(s * 6.2 - t * freq * 6.283 + fase)) * G;
    an.push(a); px.push(px[i - 1] - Math.sin(a) * ds); py.push(py[i - 1] + Math.cos(a) * ds);
  }
  return (x, y) => {
    const s = (y - y0) / ds;
    if (s <= 0) return [x, y];
    const i = Math.min(N - 1, Math.floor(s)), f = Math.min(1, s - i), a = lerp(an[i], an[i + 1], f), dx = x - x0;
    return [x0 + lerp(px[i], px[i + 1], f) + dx * Math.cos(a), y0 + lerp(py[i], py[i + 1], f) + dx * Math.sin(a) * 0.8];
  };
}

/** Monta ctx.deforma para um humanoide. vento em graus (positivo = pano vai para trás). */
export function tecido(A, { vento = 6, onda = 7, freq = 1, t = 0, fase = 0 } = {}) {
  const h = A.h, capa = pano(-0.1 * h, A.ombroY, -A.ombroY, { vento, onda, freq, t, fase });
  const saia = pano(0, A.quadrilY - 0.1 * h, -A.quadrilY, { vento: vento * 0.55, onda: onda * 0.8, freq, t, fase: fase + 0.6, ini: 0.15 });
  const cab = pano(-0.1 * h, -0.55 * h, 1.7 * h, { vento: vento * 0.6, onda: onda * 0.8, freq: freq * 1.1, t, fase: fase + 1.1, ini: 0.12 });
  const longo = pano(-0.2 * h, A.ombroY, 2.2 * h, { vento: vento * 1.1, onda: onda * 1.5, freq: freq * 1.2, t, fase: fase + 0.3 });
  return (nome) => {
    if (nome === 'capa') return capa;
    if (nome === 'torso' || nome.startsWith('saia') || nome.startsWith('casaco') || nome.startsWith('faixa-ponta')) return saia;
    if (nome.startsWith('cabelo')) return cab;
    if (nome.startsWith('cachecol') && nome !== 'cachecol') return longo;
    return null;
  };
}

/** Elenco: guarda dados e desenha entidades no canvas já transformado pela câmera. */
export class Elenco {
  constructor({ entidades, equipamentos, expressoes, estilo }) {
    this.ent = entidades; this.eq = equipamentos; this.expr = expressoes;
    this.estilo = resolverEstilo(estilo); this.k = 0;
    this.anat = {};
    for (const [id, e] of Object.entries(entidades)) if (e.tipo !== 'criatura') this.anat[id] = anatomia(e, 1);
  }

  /** Calcula âncoras no mundo sem desenhar. o: { x, y, voo, esc, vista, pose } */
  ancoras(id, o) {
    const A = this.anat[id], k = o.esc ?? 1, m = o.vista === 'lado-esq' ? -1 : 1;
    const c = cinematica(A, o.pose ?? {}), dy = -c.chao - (o.voo ?? 0);
    const w = (q) => [o.x + q[0] * m * k, (o.y ?? 0) + (q[1] + dy) * k];
    const r = { dy, k, m, h: A.h * k, A };
    for (const [n, q] of Object.entries(c)) if (Array.isArray(q)) r[n] = w(q);
    // ponta do item: ângulo de mundo do item na mão
    r.ponta = (L, comp) => { const g = (o.pose?.['it' + L] ?? 0) * G, b = r['mao' + L]; return [b[0] + Math.sin(g) * comp * PX_POR_CM * k * m, b[1] - Math.cos(g) * comp * PX_POR_CM * k]; };
    return r;
  }

  svg(id, o) {
    const ent = this.ent[id], ctx = new Ctx(`a${this.k++ % 64}-`, this.estilo);
    const vista = o.vista ?? 'lado-dir', p = o.pose ?? {};
    if (ent.tipo === 'criatura') {
      const r = renderEntidade(ent, { ctx, vista, pose: { id: 'anim', corpo: ent.corpo, vistas: { lado: { angulos: p } } }, estilo: this.estilo });
      return { svg: r.svg, defs: ctx.defsSvg(), anat: r.anat };
    }
    const A = this.anat[id];
    ctx.deforma = tecido(A, { t: o.t ?? 0, fase: id.length * 1.7 + id.charCodeAt(0), ...(o.pano ?? {}) });
    ctx.batida = o.batida ?? 0;
    const c = cinematica(A, p), { rot = 0, itR, itL, puxada, ...angulos } = resolverPernas(A, p);
    const itens = {};
    if (itR !== undefined) itens['mao-R'] = { angulo: itR, mundo: true };
    if (itL !== undefined || puxada) itens['mao-L'] = { angulo: itL ?? 0, mundo: true, puxadaCm: puxada ?? 0 };
    const expressao = typeof o.expr === 'string' ? this.expr[o.expr] : o.expr;
    const r = renderEntidade(ent, { ctx, vista, expressao, biblioteca: this.eq, estilo: this.estilo, ocultarItens: o.ocultar,
      pose: { id: 'anim', vistas: { lado: { angulos, raiz: { rot, dy: (-c.chao - (o.voo ?? 0)) / A.h }, itens, magia: o.magia ?? null } } } });
    return { svg: r.svg, defs: ctx.defsSvg(), anat: A };
  }

  static pintarSvg(c, r) { desenharSvg(c, r.svg, r.defs); }

  desenhar(c, id, o) {
    const r = this.svg(id, o), k = o.esc ?? 1;
    c.save();
    c.translate(o.x, o.y ?? 0);
    c.scale(k * (o.ex ?? 1), k * (o.ey ?? 1));
    desenharSvg(c, r.svg, r.defs);
    c.restore();
    return r;
  }
}
export { ESTILO_PADRAO };
