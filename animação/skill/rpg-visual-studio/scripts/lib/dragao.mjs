// Plano corporal "dragao": vista lateral olhando para +x, chão em y = 0.
// A silhueta (cauda, tronco e pescoço) é uma fita única ao longo da coluna, então
// não há emenda entre segmentos. Pernas usam cinemática inversa: os pés ficam
// plantados enquanto o corpo se move. Toda a pose é numérica (interpolável).
import { ell, tpath, mix, n, PX_POR_CM } from './util.mjs';

const SOMBRA = (c) => mix(c, '#1e1830', 0.3);
const TINT = { cor: '#2a1230', forca: 0.34 };
const G = Math.PI / 180;
const dir = (a) => [Math.cos(a * G), Math.sin(a * G)];
const lerp = (a, b, t) => a + (b - a) * t;

/** Pose de repouso. Comprimentos em alturas de cernelha (H); ângulos em graus de tela. */
export const REPOUSO_DRAGAO = {
  dx: 0, dy: 0, corpo: -5,
  pescocoA: -74, pescocoB: -34, pescocoS: -30, pescocoL: 1,
  cabeca: 12, mandibula: 3, olho: 1, brilho: 0,
  caudaA: 172, caudaB: 188, caudaS: -26, caudaFase: 0, caudaOnda: 0,
  asa: 0, asaAbre: 0.12, asaLonge: 0,
  dpX: 0.52, dpY: 0, dpR: 0, dlX: 0.22, dlY: 0, dlR: 0,
  tpX: -0.52, tpY: 0, tpR: 0, tlX: -0.84, tlY: 0, tlR: 0,
};

// caminho suave por pontos (quadráticas pelos pontos médios)
function suave(pts, fechado = false) {
  const m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  if (fechado) {
    const N = pts.length, p0 = m(pts[N - 1], pts[0]);
    let d = `M${n(p0[0])},${n(p0[1])}`;
    for (let i = 0; i < N; i++) { const q = m(pts[i], pts[(i + 1) % N]); d += ` Q${n(pts[i][0])},${n(pts[i][1])} ${n(q[0])},${n(q[1])}`; }
    return d + ' Z';
  }
  let d = `M${n(pts[0][0])},${n(pts[0][1])}`;
  for (let i = 1; i < pts.length - 1; i++) { const q = m(pts[i], pts[i + 1]); d += ` Q${n(pts[i][0])},${n(pts[i][1])} ${n(q[0])},${n(q[1])}`; }
  const u = pts.at(-1);
  return d + ` L${n(u[0])},${n(u[1])}`;
}
const poli = (pts) => 'M' + pts.map(([x, y]) => `${n(x)},${n(y)}`).join(' L') + ' Z';
function normais(P) {
  return P.map((_, i) => {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; // aponta para cima quando a fita anda para +x
  });
}
const curva = (tab, s) => { // interpola tabela [[s, v], ...]
  for (let i = 1; i < tab.length; i++) if (s <= tab[i][0]) { const [a, va] = tab[i - 1], [b, vb] = tab[i]; const t = (s - a) / (b - a || 1); return lerp(va, vb, t * t * (3 - 2 * t)); }
  return tab.at(-1)[1];
};
// joelho de uma perna de 2 ossos; lado = +1 dobra para a frente, -1 para trás
function joelho(a, b, l1, l2, lado) {
  let dx = b[0] - a[0], dy = b[1] - a[1], D = Math.hypot(dx, dy) || 1e-3;
  const M = (l1 + l2) * 0.999, Dc = Math.min(M, Math.max(Math.abs(l1 - l2) * 1.02, D));
  const c = (l1 * l1 + Dc * Dc - l2 * l2) / (2 * l1 * Dc), s = Math.sqrt(Math.max(0, 1 - c * c));
  dx /= D; dy /= D;
  return [a[0] + l1 * (dx * c + dy * s * lado), a[1] + l1 * (dy * c - dx * s * lado)];
}
function membro(p, w) { // fita afunilada por pontos com meias-larguras
  const N = 8, P = [], W = [];
  for (let i = 0; i < p.length - 1; i++) for (let k = 0; k < N; k++) { const t = k / N; P.push([lerp(p[i][0], p[i + 1][0], t), lerp(p[i][1], p[i + 1][1], t)]); W.push(lerp(w[i], w[i + 1], t)); }
  P.push(p.at(-1)); W.push(w.at(-1));
  for (let k = 0; k < 3; k++) for (let i = 1; i < P.length - 1; i++) P[i] = [(P[i - 1][0] + P[i][0] * 2 + P[i + 1][0]) / 4, (P[i - 1][1] + P[i][1] * 2 + P[i + 1][1]) / 4];
  const nn = normais(P);
  const L = P.map((q, i) => [q[0] + nn[i][0] * W[i], q[1] + nn[i][1] * W[i]]), R = P.map((q, i) => [q[0] - nn[i][0] * W[i], q[1] - nn[i][1] * W[i]]);
  // pontas arredondadas
  const tampa = (q, m, w, sinal) => [-60, -20, 20, 60].map((g) => { const c = Math.cos(g * G), e = Math.sin(g * G); const tx = -m[1] * sinal, ty = m[0] * sinal; return [q[0] + (tx * c) * w + m[0] * w * -e * sinal, q[1] + (ty * c) * w + m[1] * w * -e * sinal]; });
  return suave([...L, ...tampa(P.at(-1), nn.at(-1), W.at(-1), 1), ...R.reverse(), ...tampa(P[0], nn[0], W[0], -1)], true);
}

export function dragao(ctx, Cr, opts = {}) {
  const H = (Cr.dimensoes?.alturaCm ?? 300) * PX_POR_CM * ctx.escala * (opts.ampliacao ?? 1);
  const p = { ...REPOUSO_DRAGAO, ...(opts.pose?.vistas?.lado?.angulos ?? {}) };
  const pal = { escama: '#c4202b', ventre: '#e7a45c', membrana: '#8c1c34', chifre: '#2b2027', garra: '#241a20', olho: '#ffd23c', espinho: '#4a1020', brasa: '#ff8a2a', ...Cr.paleta };
  const cor = pal.escama, corS = pal.sombra ?? SOMBRA(cor);
  const lw = ctx.lw * 1.5, iw = ctx.iw * 1.5;
  const luz = 3.2;
  const pat = `${ctx.prefix}pd-escama`, u = 0.05 * H;
  ctx.def(`<pattern id="${pat}" width="${n(u)}" height="${n(u * 0.8)}" patternUnits="userSpaceOnUse"><path d="M0,0 Q${n(u / 2)},${n(u * 0.62)} ${n(u)},0 M${n(-u / 2)},${n(u * 0.4)} Q0,${n(u * 1.02)} ${n(u / 2)},${n(u * 0.4)} M${n(u / 2)},${n(u * 0.4)} Q${n(u)},${n(u * 1.02)} ${n(u * 1.5)},${n(u * 0.4)}" fill="none" stroke="#2a0612" stroke-width="${n(u * 0.05)}" opacity=".32"/></pattern>`);

  // ---------------------------------------------------------------- coluna (unidades H)
  const eixo = p.corpo, [ex, ey] = dir(eixo);
  const centro = [-0.1 + p.dx, -0.97 + p.dy];
  const bacia = [centro[0] - ex * 0.52, centro[1] - ey * 0.52], peito = [centro[0] + ex * 0.52, centro[1] + ey * 0.52];
  const LC = 2.15, LP = 1.42 * p.pescocoL, NC = 30, NT = 9, NP = 22;
  const cauda = [bacia];
  for (let i = 1; i <= NC; i++) {
    const s = i / NC;
    const a = lerp(eixo + 180, lerp(p.caudaA, p.caudaB, s), Math.min(1, s * 3)) + p.caudaS * Math.sin(Math.PI * s) + p.caudaOnda * s * Math.sin(s * 5.2 - p.caudaFase);
    const d = dir(a), q = cauda.at(-1); cauda.push([q[0] + d[0] * LC / NC, p.dy < -0.12 ? q[1] + d[1] * LC / NC : Math.min(-0.05 - 0.2 * (1 - s) ** 2, q[1] + d[1] * LC / NC)]);
  }
  const pesc = [peito];
  for (let i = 1; i <= NP; i++) {
    const s = i / NP;
    const a = lerp(eixo, lerp(p.pescocoA, p.pescocoB, s), Math.min(1, s * 4)) + p.pescocoS * Math.sin(Math.PI * 2 * s) * 0.9;
    const d = dir(a), q = pesc.at(-1); pesc.push([q[0] + d[0] * LP / NP, q[1] + d[1] * LP / NP]);
  }
  const tronco = [];
  for (let i = 1; i < NT; i++) { const t = i / NT, arco = Math.sin(Math.PI * t) * 0.035; tronco.push([lerp(bacia[0], peito[0], t) + ey * arco, lerp(bacia[1], peito[1], t) - ex * arco]); }
  let S = [...cauda.slice().reverse(), ...tronco, ...pesc];
  for (let k = 0; k < 4; k++) S = S.map((q, i) => (i === 0 || i === S.length - 1 ? q : [(S[i - 1][0] + 2 * q[0] + S[i + 1][0]) / 4, (S[i - 1][1] + 2 * q[1] + S[i + 1][1]) / 4]));
  const nn = normais(S), NS = S.length - 1, iB = NC, iP = NC + NT;
  const s01 = (i) => (i <= iB ? i / iB : i <= iP ? 1 + (i - iB) / NT : 2 + (i - iP) / NP);
  const cima = (i) => curva([[0, 0.008], [0.35, 0.05], [0.8, 0.13], [1, 0.19], [1.5, 0.2], [2, 0.23], [2.2, 0.18], [2.6, 0.125], [3, 0.12]], s01(i));
  const baixo = (i) => curva([[0, 0.008], [0.35, 0.05], [0.8, 0.13], [1, 0.22], [1.4, 0.27], [1.8, 0.33], [2, 0.31], [2.25, 0.19], [2.6, 0.12], [3, 0.12]], s01(i));
  const E = (q) => [q[0] * H, q[1] * H];
  const lado = (i, k) => [S[i][0] + nn[i][0] * k, S[i][1] + nn[i][1] * k];
  const sup = S.map((_, i) => E(lado(i, cima(i)))), inf = S.map((_, i) => E(lado(i, -baixo(i))));

  // ---------------------------------------------------------------- asas
  const ombroAsa = E(lado(iP - 1, cima(iP - 1) * 0.55)), fimAsa = E(lado(iB - 1, cima(iB) * 0.2));
  const asa = (nome, flap, perto) => {
    const ab = Math.max(0, Math.min(1, p.asaAbre)), k = H * (perto ? 1 : 0.94);
    const A = (f, a) => lerp(f, a, ab) + flap * (0.35 + 0.65 * ab);
    const O = perto ? ombroAsa : [ombroAsa[0] + 0.1 * H, ombroAsa[1] + 0.01 * H];
    const passo = (q, a, l) => { const d = dir(a); return [q[0] + d[0] * l * k, q[1] + d[1] * l * k]; };
    const C = passo(O, A(-168, -122), 0.62), W = passo(C, A(-12, -62), lerp(0.62, 0.95, ab));
    const angs = [[-184, -88], [-186, -118], [-188, -148], [-190, -178]], comp = [1.75, 1.72, 1.5, 1.2];
    const T = angs.map(([f, a], i) => passo(W, A(f, a), comp[i] * lerp(0.72, 1, ab)));
    const B = perto ? fimAsa : [fimAsa[0] + 0.12 * H, fimAsa[1]];
    const puxa = (a, b, f) => { const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; return [lerp(m[0], W[0], f), lerp(m[1], W[1], f)]; };
    const q = (c, t) => ` Q${n(c[0])},${n(c[1])} ${n(t[0])},${n(t[1])}`;
    const mem = `M${n(O[0])},${n(O[1])} L${n(C[0])},${n(C[1])} L${n(W[0])},${n(W[1])} L${n(T[0][0])},${n(T[0][1])}` + q(puxa(T[0], T[1], 0.3), T[1]) + q(puxa(T[1], T[2], 0.3), T[2]) + q(puxa(T[2], T[3], 0.28), T[3]) + q([lerp((T[3][0] + B[0]) / 2, C[0], 0.35), lerp((T[3][1] + B[1]) / 2, C[1], 0.35)], B) + ' Z';
    // gomos mais claros entre os dedos e veias
    let dentro = '';
    for (let i = 0; i < 3; i++) dentro += ctx.flat(`M${n(W[0])},${n(W[1])} L${n(lerp(W[0], T[i][0], 0.96))},${n(lerp(W[1], T[i][1], 0.96))}` + q(puxa(T[i], T[i + 1], 0.42), [lerp(T[i][0], T[i + 1][0], 0.55), lerp(T[i][1], T[i + 1][1], 0.55)]) + ' Z', mix(pal.membrana, pal.brasa, 0.42), 'opacity=".38"');
    dentro += ctx.flat(`M${n(C[0])},${n(C[1])} L${n(W[0])},${n(W[1])} L${n(T[3][0])},${n(T[3][1])} Z`, mix(pal.membrana, '#1e0a1c', 0.4), 'opacity=".35"');
    let veias = '';
    for (let i = 0; i < 3; i++) for (const f of [0.38, 0.66]) { const a = [lerp(W[0], T[i][0], f), lerp(W[1], T[i][1], f)], b = [lerp(W[0], T[i + 1][0], f + 0.16), lerp(W[1], T[i + 1][1], f + 0.16)]; veias += `M${n(a[0])},${n(a[1])} Q${n(lerp((a[0] + b[0]) / 2, W[0], 0.12))},${n(lerp((a[1] + b[1]) / 2, W[1], 0.12))} ${n(b[0])},${n(b[1])} `; }
    dentro += ctx.stroke(veias, iw * 0.6, mix(pal.membrana, '#1e0a1c', 0.45), 'opacity=".55"');
    let g = `<g id="${ctx.id(nome)}" data-pivot="${n(O[0])},${n(O[1])}">`;
    g += ctx.part(`${nome}-membrana`, mem, pal.membrana, SOMBRA(pal.membrana), { lw, inner: dentro, escalaLuz: luz });
    for (let i = 3; i >= 0; i--) g += ctx.part(`${nome}-dedo-${i}`, membro([W, [lerp(W[0], T[i][0], 0.5) + (T[i][1] - W[1]) * 0.03, lerp(W[1], T[i][1], 0.5) - (T[i][0] - W[0]) * 0.03], T[i]], [0.03 * H, 0.02 * H, 0.005 * H]), cor, corS, { lw: iw * 1.5, noRim: true });
    g += ctx.part(`${nome}-braco`, membro([O, C], [0.1 * H, 0.06 * H]), cor, corS, { lw, escalaLuz: 2, padrao: pat });
    g += ctx.part(`${nome}-antebraco`, membro([C, W], [0.065 * H, 0.04 * H]), cor, corS, { lw, escalaLuz: 2, padrao: pat });
    const gd = dir(A(-30, -40));
    g += ctx.part(`${nome}-polegar`, poli([[W[0] - 0.03 * H, W[1] - 0.02 * H], [W[0] + gd[0] * 0.17 * H, W[1] + gd[1] * 0.17 * H - 0.03 * H], [W[0] + 0.04 * H, W[1] + 0.03 * H]]), pal.garra, SOMBRA(pal.garra), { lw: iw * 1.4, noRim: true });
    return g + '</g>';
  };

  // ---------------------------------------------------------------- pernas
  const pe = (nome, x, y, rot, tam) => {
    const k = tam * H;
    let g = `<g id="${ctx.id(nome)}" data-pivot="${n(x)},${n(y)}" transform="translate(${n(x)},${n(y)}) rotate(${n(rot)})">`;
    const garra = (gx, gy, i) => ctx.part(`${nome}-garra-${i}`, tpath(`M${gx},${gy - 0.13} C${gx + 0.22},${gy - 0.2} ${gx + 0.4},${gy - 0.06} ${gx + 0.44},${gy + 0.1} C${gx + 0.28},${gy + 0.02} ${gx + 0.12},${gy + 0.06} ${gx},${gy + 0.06} Z`, { sx: k }), pal.garra, mix(pal.garra, '#000000', 0.3), { lw: iw * 1.2, noRim: true, inner: ctx.stroke(tpath(`M${gx + 0.08},${gy - 0.1} C${gx + 0.2},${gy - 0.14} ${gx + 0.3},${gy - 0.08} ${gx + 0.36},${gy}`, { sx: k }), iw * 0.7, '#8a7480') });
    g += garra(-0.52, -0.1, 3).replace('<g ', '<g transform="scale(-0.62,0.8) translate(' + n(0.62 * k) + ',0)" ');
    [[0.1, -0.36, 0.42, 0.3], [0.2, -0.26, 0.46, 0.28], [0.02, -0.16, 0.48, 0.28]].forEach(([dx, , w, h], i) => {
      const y0 = [-0.2, -0.13, -0.06][i];
      g += garra(dx + w * 0.92, y0, i) + ctx.part(`${nome}-dedo-${i}`, tpath(`M${dx - 0.42},${y0 - h * 0.7} C${dx},${y0 - h * 1.35} ${dx + w * 0.7},${y0 - h * 1.1} ${dx + w},${y0 - h * 0.35} C${dx + w * 1.12},${y0 + 0.05} ${dx + w * 0.8},${y0 + 0.07} ${dx + w * 0.5},${y0 + 0.07} L${dx - 0.4},${y0 + 0.07} Z`, { sx: k }), cor, corS, { lw: lw * 0.85, noRim: true });
    });
    return g + '</g>';
  };
  const base = (i) => E(lado(i, -baixo(i) * 0.3));
  const perna = (nome, tras, fx, fy, fr, longe) => {
    const a0 = tras ? base(iB) : base(iP - 1), a = [a0[0] + (longe ? 0.12 : 0) * H, a0[1]];
    const F = [fx * H, fy * H], rad = fr * G;
    const alt = tras ? 0.27 : 0.14, rec = tras ? 0.13 : 0.02;
    const T = [F[0] - (rec * Math.cos(rad) - alt * Math.sin(rad)) * H, F[1] - (alt * Math.cos(rad) + rec * Math.sin(rad)) * H];
    const l1 = (tras ? 0.46 : 0.42) * H, l2 = (tras ? 0.44 : 0.46) * H;
    let J = joelho(a, T, l1, l2, tras ? 1 : -1);
    if (J[1] > -0.1 * H && a[1] < 0) J = joelho(a, T, l1, l2, tras ? -1 : 1); // deitado: dobra para cima
    let g = `<g id="${ctx.id(nome)}">`;
    g += pe(`${nome}-pe`, F[0], F[1], fr, tras ? 0.25 : 0.23);
    const fim = [F[0] - 0.02 * H, F[1] - 0.07 * H];
    g += ctx.part(`${nome}-inf`, membro(tras ? [J, T, fim] : [J, fim], tras ? [0.1 * H, 0.062 * H, 0.066 * H] : [0.095 * H, 0.066 * H]), cor, corS, { lw, escalaLuz: 2, padrao: pat });
    const w = tras ? [0.225 * H, 0.2 * H, 0.1 * H] : [0.17 * H, 0.15 * H, 0.095 * H];
    const m = [lerp(a[0], J[0], 0.45), lerp(a[1], J[1], 0.45)];
    g += ctx.part(`${nome}-sup`, membro([a, m, J], w), cor, corS, { lw, escalaLuz: luz, padrao: pat,
      inner: ctx.stroke(suave([[m[0] - w[1] * 0.3, m[1] - w[1] * 0.4], [m[0] + w[1] * 0.35, m[1] + w[1] * 0.2], [J[0] - w[2] * 0.1, J[1] - w[2] * 0.6]]), iw, corS) });
    // espinho no cotovelo/jarrete
    const e = tras ? T : J, s = 0.13 * H;
    g = g.replace(`<g id="`, `<g data-ordem="perna" id="`) + '';
    const esp = ctx.part(`${nome}-espora`, poli([[e[0] - 0.02 * H, e[1] - 0.05 * H], [e[0] - s, e[1] - 0.05 * H], [e[0] - 0.02 * H, e[1] + 0.05 * H]]), pal.espinho, SOMBRA(pal.espinho), { lw: iw * 1.4, noRim: true });
    return esp + g + '</g>';
  };

  // ---------------------------------------------------------------- cabeça
  const pescocoFim = E(S[NS]), k = 0.36 * H;
  const cabeca = () => {
    const P = (d) => tpath(d, { sx: k });
    const m = p.mandibula;
    const chifre = (nome, dx, dy, c, tm = 1) => ctx.part(nome, tpath('M0.12,0.1 C-0.1,-0.1 -0.5,-0.3 -0.9,-0.32 C-1.3,-0.34 -1.66,-0.2 -1.95,0.1 C-1.72,-0.5 -1.3,-0.78 -0.82,-0.74 C-0.36,-0.7 0.1,-0.46 0.34,-0.12 Z', { sx: k * tm, dx: dx * k, dy: dy * k }), c, SOMBRA(c), { lw, escalaLuz: 1.6,
      inner: ctx.stroke([0.2, 0.36, 0.52, 0.68].map((f) => { const x = lerp(0.1, -1.7, f), y = -0.36 - 0.18 * Math.sin(f * 3); return tpath(`M${x},${y - 0.34} Q${x - 0.14},${y} ${x + 0.02},${y + 0.4}`, { sx: k * tm, dx: dx * k, dy: dy * k }); }).join(' '), iw * 0.8, mix(c, '#ffffff', 0.22)) });
    let g = `<g id="${ctx.id('cabeca')}" data-pivot="${n(pescocoFim[0])},${n(pescocoFim[1])}" transform="translate(${n(pescocoFim[0])},${n(pescocoFim[1])}) rotate(${n(p.cabeca)})">`;
    g += `<g transform="rotate(20,${n(0.2 * k)},${n(-0.5 * k)})">${chifre('chifre-longe', 0.2, -0.54, mix(pal.chifre, '#584a66', 0.35), 0.86)}</g>`;
    // leque de espinhos atrás da mandíbula
    g += [[-0.42, 0.36, -1.22, 0.5], [-0.5, 0.16, -1.36, 0.08], [-0.5, -0.08, -1.24, -0.26]].map(([x, y, tx, ty], i) => ctx.part(`leque-${i}`, P(`M${x + 0.2},${y - 0.16} L${tx},${ty} L${x + 0.24},${y + 0.18} Z`), pal.espinho, SOMBRA(pal.espinho), { lw: iw * 1.5, noRim: true })).join('');
    // interior da boca
    const jr = (x, y) => { const a = m * G, X = x - 0.0, Y = y - 0.2; return [X * Math.cos(a) - Y * Math.sin(a), 0.2 + X * Math.sin(a) + Y * Math.cos(a)]; };
    const b1 = jr(1.62, 0.36), b2 = jr(0.7, 0.42);
    g += `<path d="${P(`M-0.1,0.1 L1.72,0.12 Q${(0.9).toFixed(2)},${((0.12 + b1[1]) / 2).toFixed(3)} ${b1[0].toFixed(3)},${b1[1].toFixed(3)} L${b2[0].toFixed(3)},${b2[1].toFixed(3)} L-0.1,0.44 Z`)}" fill="${mix('#3b0810', '#ff7a1c', p.brilho * 0.8)}"/>`;
    // mandíbula
    let j = `<g id="${ctx.id('mandibula')}" data-pivot="0,${n(0.2 * k)}" transform="rotate(${n(m)},0,${n(0.2 * k)})">`;
    if (m > 8) j += ctx.part('lingua', P('M0.3,0.3 C0.7,0.12 1.1,0.14 1.42,0.2 C1.3,0.3 1.0,0.36 0.6,0.42 Z'), '#c8566a', '#8e2f48', { lw: iw, noRim: true });
    for (const [i, x] of [0.8, 1.04, 1.28, 1.5].entries()) j += ctx.part(`dente-inf-${i}`, P(`M${x},0.36 L${x + 0.07},${i === 3 ? 0.06 : 0.14} L${x + 0.15},0.35 Z`), '#f2e6cc', '#c9b58e', { lw: iw * 0.9, noRim: true });
    j += ctx.part('mandibula-forma', P('M-0.42,0.02 C-0.1,0.26 0.5,0.36 1.0,0.34 C1.3,0.33 1.56,0.3 1.72,0.26 C1.84,0.36 1.72,0.5 1.5,0.56 L1.34,0.72 L1.18,0.6 L0.98,0.8 L0.82,0.65 C0.4,0.76 -0.06,0.72 -0.32,0.52 C-0.5,0.38 -0.54,0.16 -0.42,0.02 Z'), cor, corS, { lw, escalaLuz: 1.8, padrao: pat,
      inner: ctx.flat(P('M-0.3,0.5 C0.3,0.5 0.9,0.52 1.7,0.42 L1.6,0.9 L-0.3,0.9 Z'), pal.ventre, 'opacity=".85"') });
    g += j + '</g>';
    // dentes superiores
    for (const [i, [x, h]] of [[0.72, 0.16], [0.94, 0.2], [1.16, 0.17], [1.38, 0.2], [1.6, 0.34]].entries()) g += ctx.part(`dente-sup-${i}`, P(`M${x},0.1 L${x + 0.08},${0.14 + h} L${x + 0.17},0.1 Z`), '#f7eed8', '#cdbb95', { lw: iw * 0.9, noRim: true });
    // crânio
    g += ctx.part('cranio', P('M-0.62,0.1 C-0.76,-0.34 -0.42,-0.7 0.02,-0.72 C0.3,-0.76 0.52,-0.7 0.68,-0.52 C0.8,-0.38 1.0,-0.34 1.2,-0.34 C1.38,-0.34 1.5,-0.4 1.62,-0.46 C1.78,-0.52 1.94,-0.38 1.98,-0.2 C2.02,-0.04 1.98,0.12 1.84,0.22 C1.76,0.14 1.62,0.12 1.46,0.15 C1.1,0.22 0.8,0.14 0.52,0.2 C0.24,0.28 0.0,0.4 -0.24,0.38 C-0.46,0.36 -0.58,0.26 -0.62,0.1 Z'), cor, corS, { lw, escalaLuz: 2, padrao: pat,
      inner: ctx.flat(P('M0.66,-0.34 C1.0,-0.24 1.4,-0.26 1.9,-0.14 L1.9,0.0 C1.4,-0.1 1.0,-0.08 0.7,-0.02 Z'), mix(cor, '#ff9a5a', 0.4), 'opacity=".45"')
        + ctx.stroke(P('M-0.3,0.2 C-0.1,0.24 0.1,0.12 0.2,-0.02 M-0.42,0.02 C-0.28,0.06 -0.12,0.0 -0.04,-0.1'), iw, corS) });
    // sobrancelha óssea, narina e olho
    const ab = Math.max(0.04, p.olho);
    g += `<path d="${P('M1.68,-0.3 C1.74,-0.38 1.86,-0.36 1.86,-0.26 C1.82,-0.2 1.72,-0.22 1.68,-0.3 Z')}" fill="#2a0810"/>`;
    g += `<g id="${ctx.id('olho')}" transform="translate(${n(0.5 * k)},${n(-0.28 * k)}) scale(1,${n(ab)})"><path d="${P('M-0.24,0.0 C-0.12,-0.18 0.12,-0.18 0.24,0.06 C0.1,0.14 -0.12,0.14 -0.24,0.0 Z')}" fill="${pal.olho}" stroke="${ctx.line}" stroke-width="${n(iw * 1.2)}"/><ellipse cx="${n(0.03 * k)}" cy="${n(-0.01 * k)}" rx="${n(0.032 * k)}" ry="${n(0.115 * k)}" fill="#1a0a0c"/><circle cx="${n(-0.05 * k)}" cy="${n(-0.06 * k)}" r="${n(0.022 * k)}" fill="#fff" opacity=".9"/></g>`;
    g += ctx.part('sobrancelha', P('M0.08,-0.5 C0.3,-0.56 0.56,-0.5 0.86,-0.26 C0.6,-0.34 0.36,-0.36 0.14,-0.34 L-0.12,-0.62 Z'), mix(cor, '#2a0612', 0.35), corS, { lw: iw * 1.6, noRim: true });
    g += [[1.1, -0.36, 0.13], [0.9, -0.38, 0.15]].map(([x, y, h], i) => ctx.part(`crista-${i}`, P(`M${x - 0.1},${y + 0.04} L${x - 0.08},${y - h} L${x + 0.1},${y + 0.03} Z`), pal.espinho, SOMBRA(pal.espinho), { lw: iw * 1.2, noRim: true })).join('');
    g += chifre('chifre-perto', 0.02, -0.52, pal.chifre);
    return g + '</g>';
  };

  // ---------------------------------------------------------------- montagem (trás -> frente)
  const out = [];
  ctx.junta('corpo', null, E(centro));
  ctx.junta('asa-perto', 'corpo', ombroAsa); ctx.junta('asa-longe', 'corpo', ombroAsa);
  ctx.junta('cabeca', 'corpo', pescocoFim); ctx.junta('mandibula', 'cabeca', [0, 0.2 * k]);
  ctx.tint = TINT;
  out.push(asa('asa-longe', p.asa * 0.92 + 8 + p.asaLonge, false));
  out.push(perna('perna-traseira-longe', true, p.tlX, p.tlY, p.tlR, true), perna('perna-dianteira-longe', false, p.dlX, p.dlY, p.dlR, true));
  ctx.tint = null;
  // espinhos dorsais (base escondida pelo corpo)
  let esp = '';
  for (let i = 3; i < NS - 1; i += i < iB ? 3 : 2) {
    const s = s01(i), h = curva([[0, 0.05], [0.5, 0.09], [1, 0.13], [1.9, 0.15], [2.2, 0.2], [2.7, 0.17], [3, 0.1]], s) * H, w = h * 0.42;
    const b = sup[i], [nx, ny] = nn[i], tx = -ny, ty = nx; // tangente p/ frente
    esp += ctx.part(`espinho-${i}`, `M${n(b[0] + tx * w - nx * 12)},${n(b[1] + ty * w - ny * 12)} Q${n(b[0] + nx * h * 0.5 + tx * w * 0.1)},${n(b[1] + ny * h * 0.5 + ty * w * 0.1)} ${n(b[0] + nx * h - tx * h * 0.55)},${n(b[1] + ny * h - ty * h * 0.55)} L${n(b[0] - tx * w - nx * 12)},${n(b[1] - ty * w - ny * 12)} Z`, pal.espinho, SOMBRA(pal.espinho), { lw: iw * 1.6, noRim: true });
  }
  // ponta da cauda em lança
  const t0 = E(S[1]), td = [S[0][0] - S[3][0], S[0][1] - S[3][1]], tl = Math.hypot(...td) || 1, a = [td[0] / tl, td[1] / tl];
  const LQ = (f, g) => [t0[0] + (a[0] * f - a[1] * g) * H, t0[1] + (a[1] * f + a[0] * g) * H];
  esp += ctx.part('cauda-ponta', poli([LQ(-0.05, 0), LQ(0.02, 0.11), LQ(0.3, 0), LQ(0.02, -0.11)]), pal.espinho, SOMBRA(pal.espinho), { lw: iw * 1.8, noRim: true });
  out.push(esp);
  // corpo: ventre em placas recortado pela própria silhueta
  const dentroV = S.map((_, i) => E(lado(i, -baixo(i) * curva([[0, 0.2], [1, 0.45], [2, 0.3], [2.3, 0.12], [3, 0.2]], s01(i)))));
  const foraV = S.map((_, i) => E(lado(i, -baixo(i) * 1.3)));
  let placas = '';
  for (let i = 4; i < NS; i += 2) { const q = dentroV[i], r = foraV[Math.max(0, i - 1)]; placas += `M${n(q[0])},${n(q[1])} L${n(r[0])},${n(r[1])} `; }
  let dentro = ctx.flat(poli([...dentroV, ...foraV.slice().reverse()]), pal.ventre) + ctx.stroke(placas, iw, mix(pal.ventre, '#5a1e1e', 0.5)) + ctx.stroke(suave(dentroV), iw * 1.1, corS);
  if (p.brilho > 0.01) {
    // fogo subindo do peito para a garganta
    const seg = []; for (let i = iP - 5; i <= NS; i++) seg.push(i);
    dentro += `<g opacity="${n(Math.min(1, p.brilho))}">` + ctx.flat(poli([...seg.map((i) => E(lado(i, cima(i) * 0.1))), ...seg.map((i) => foraV[i]).reverse()]), pal.brasa, 'opacity=".55"') + ctx.flat(poli([...seg.map((i) => E(lado(i, -baixo(i) * 0.35))), ...seg.map((i) => foraV[i]).reverse()]), '#ffe08a', 'opacity=".6"') + '</g>';
  }
  out.push(ctx.part('corpo', suave([...sup, ...inf.slice().reverse()], true), cor, corS, { lw, inner: dentro, padrao: pat, escalaLuz: luz * 1.4 }));
  out.push(perna('perna-traseira', true, p.tpX, p.tpY, p.tpR, false));
  out.push(cabeca());
  out.push(perna('perna-dianteira', false, p.dpX, p.dpY, p.dpR, false));
  out.push(asa('asa-perto', p.asa, true));

  const [cx, cy] = pescocoFim, rot = (x, y, a2 = p.cabeca) => { const c = Math.cos(a2 * G), s = Math.sin(a2 * G); return [cx + (x * c - y * s) * k, cy + (x * s + y * c) * k]; };
  const pontos = { boca: rot(1.75, 0.3, p.cabeca + p.mandibula * 0.4), olho: rot(0.5, -0.28), testa: rot(0.4, -0.6), focinho: rot(1.8, -0.2), peito: E(lado(iP, -0.12)), ombro: E(lado(iP - 1, 0)), ventre: E(lado(iB + 4, -0.1)), dorso: sup[iB + 4], garupa: E(S[iB]), pePerto: [p.dpX * H, p.dpY * H], peTras: [p.tpX * H, p.tpY * H], pontaCauda: E(S[0]), pescoco: E(S[iP + 11]) };
  return { svg: out.join('\n'), anat: { h: H * 0.3, total: H * 2.6, comprimento: H * 2.75, ombrosW: H, pontos, H, contorno: [...sup, ...inf.slice().reverse()] } };
}
