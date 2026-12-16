// Ajustes visuais de: pantera. Ganchos documentados em LEIA-ME.md.
// Foco: leitura da silhueta preta (realce azul-violeta frio), costas flexíveis, cauda longa e grossa.
const RIM = '#7a80b8';
const RIM2 = '#5a5f94';

export default {
  // corpo longo e baixo: garupa alta, dorso que cede no meio, ombros musculosos, cintura recolhida
  corpo({ geo: g, u }) {
    const { Lc: L, D, topY, bellyY } = g; const n = u.n;
    const p = (x, y) => `${n(x * L)},${n(y)}`;
    return `M${p(-0.46, topY + 0.2 * D)}`
      + ` C${p(-0.37, topY - 0.05 * D)} ${p(-0.2, topY + 0.12 * D)} ${p(-0.04, topY + 0.13 * D)}`
      + ` C${p(0.1, topY + 0.13 * D)} ${p(0.2, topY - 0.05 * D)} ${p(0.34, topY - 0.02 * D)}`
      + ` C${p(0.44, topY + 0.02 * D)} ${p(0.51, topY + 0.3 * D)} ${p(0.5, topY + 0.62 * D)}`
      + ` C${p(0.49, bellyY)} ${p(0.4, bellyY + 0.06 * D)} ${p(0.3, bellyY + 0.03 * D)}`
      + ` C${p(0.12, bellyY - 0.02 * D)} ${p(-0.05, bellyY - 0.3 * D)} ${p(-0.22, bellyY - 0.3 * D)}`
      + ` C${p(-0.4, bellyY - 0.3 * D)} ${p(-0.54, bellyY - 0.2 * D)} ${p(-0.53, topY + 0.62 * D)}`
      + ` C${p(-0.55, topY + 0.42 * D)} ${p(-0.52, topY + 0.26 * D)} ${p(-0.46, topY + 0.2 * D)} Z`;
  },

  // cauda longa, grossa, em S elegante com a ponta subindo (gira com a pose)
  antesCorpo({ ctx, geo: g, u, ang, pal }) {
    const { Hc: c, Lc: L, topY, D } = g; const n = u.n;
    const cx = -L * 0.5, cy = topY + D * 0.2;
    const P = (a, b) => `${n(cx + a * c)},${n(cy + b * c)}`;
    const d = `M${P(0.05, 0.05)} C${P(-0.3, 0.02)} ${P(-0.5, 0.42)} ${P(-0.8, 0.47)} C${P(-1.0, 0.5)} ${P(-1.06, 0.3)} ${P(-1.0, 0.1)}`;
    const w = c * 0.14, lw = ctx.lw;
    const pel = pal.pelagem;
    return `<g transform="rotate(${n(ang.cauda)},${n(cx)},${n(cy)})">`
      + ctx.stroke(d, w + lw * 2, ctx.line)
      + ctx.stroke(d, w, pal.sombra ?? pel)
      + ctx.stroke(d, w * 0.62, pel, 'transform="translate(0,' + n(-w * 0.1) + ')"')
      + ctx.stroke(d, w * 0.12, RIM, `transform="translate(0,${n(-w * 0.34)})" opacity=".7"`)
      + '</g>';
  },

  // realce frio no dorso, ombro e coxa (separa do fundo escuro)
  depoisCorpo({ ctx, geo: g, u }) {
    const { Lc: L, D, topY, bellyY } = g; const n = u.n;
    const p = (x, y) => `${n(x * L)},${n(y)}`;
    const dorso = `M${p(-0.43, topY + 0.18 * D)} C${p(-0.35, topY - 0.02 * D)} ${p(-0.2, topY + 0.15 * D)} ${p(-0.04, topY + 0.16 * D)} C${p(0.1, topY + 0.16 * D)} ${p(0.2, topY - 0.02 * D)} ${p(0.33, topY + 0.01 * D)}`;
    const barriga = `M${p(0.34, bellyY + 0.0 * D)} C${p(0.14, bellyY - 0.04 * D)} ${p(-0.04, bellyY - 0.3 * D)} ${p(-0.2, bellyY - 0.28 * D)}`;
    return ctx.stroke(dorso, ctx.iw * 1.3, RIM, 'opacity=".75"')
      + ctx.stroke(barriga, ctx.iw * 1.0, RIM2, 'opacity=".6"');
  },

  // realce na frente da canela e almofadas arredondadas
  pata({ ctx, x, jy, pe, legW, u }) {
    const n = u.n;
    return ctx.stroke(`M${n(x + legW * 0.3)},${n(jy + legW * 0.5)} L${n(x + legW * 0.32)},${n(pe - legW * 0.9)}`, ctx.iw * 1.1, RIM, 'opacity=".6"');
  },

  // olhos brilhantes + realce de testa/focinho
  cabecaExtra({ ctx, geo: g, u }) {
    const { hx, hy, hr } = g; const n = u.n;
    const ex = hx + hr * 0.42, ey = hy - hr * 0.3;
    return `<ellipse cx="${n(ex)}" cy="${n(ey)}" rx="${n(hr * 0.2)}" ry="${n(hr * 0.2)}" fill="#b6e84a" opacity=".22"/>`
      + `<ellipse cx="${n(ex - hr * 0.015)}" cy="${n(ey - hr * 0.04)}" rx="${n(hr * 0.045)}" ry="${n(hr * 0.045)}" fill="#f4ffd0" opacity=".95"/>`
      + ctx.stroke(`M${n(hx - hr * 0.4)},${n(hy - hr * 0.72)} C${n(hx + hr * 0.1)},${n(hy - hr * 0.8)} ${n(hx + hr * 0.6)},${n(hy - hr * 0.6)} ${n(hx + hr * 0.82)},${n(hy - hr * 0.3)}`, ctx.iw * 1.1, RIM, 'opacity=".7"');
  },
};
