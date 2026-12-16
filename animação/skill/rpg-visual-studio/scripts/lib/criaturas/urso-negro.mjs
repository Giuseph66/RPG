// Ajustes visuais de: urso-negro. Ganchos documentados em LEIA-ME.md.
// Sem corcova; focinho longo e reto, orelhas grandes e redondas, brilho na pelagem preta.
export default {
  cabeca({ ctx, pal, geo, u }) {
    const { S, ell, mix, n, SOMBRA } = u;
    const { hx, hy, hr } = geo;
    const pel = pal.pelagem, pelS = pal.sombra ?? SOMBRA(pel);
    const brilho = mix(pel, '#b8b0c8', 0.38);
    const forma = 'M-0.9,0.05 C-0.95,-0.8 -0.2,-1.0 0.4,-0.8 C0.8,-0.66 1.3,-0.4 1.72,-0.24 C1.9,-0.16 1.9,0.14 1.72,0.24 C1.3,0.42 0.8,0.62 0.2,0.72 C-0.5,0.78 -0.88,0.5 -0.9,0.05 Z';
    const focinho = 'M0.62,-0.32 C1.0,-0.4 1.5,-0.32 1.78,-0.18 C1.92,-0.06 1.9,0.14 1.72,0.24 C1.3,0.42 0.9,0.52 0.58,0.46 C0.44,0.2 0.44,-0.1 0.62,-0.32 Z';
    let H = '';
    // orelha de trás e da frente: grandes, redondas
    H += ctx.part('orelha-longe', ell(hx - hr * 0.12, hy - hr * 0.86, hr * 0.36, hr * 0.38), mix(pel, '#000000', 0.2), pelS, { lw: ctx.lw * 0.85, noRim: true });
    H += ctx.part('cabeca-forma', S(forma, hr, hx, hy), pel, pelS, { tex: 'cabelo',
      inner: ctx.flat(S(focinho, hr, hx, hy), pal.focinho, 'opacity=".97"')
        + ctx.stroke(S('M-0.35,-0.78 C0.1,-0.92 0.6,-0.74 1.0,-0.52', hr, hx, hy), ctx.iw * 1.6, brilho, 'opacity=".7"')
        + ctx.stroke(S('M0.7,-0.2 C1.1,-0.3 1.5,-0.24 1.72,-0.14', hr, hx, hy), ctx.iw * 0.8, mix(pal.focinho, '#ffffff', 0.35), 'opacity=".7"')
        + ctx.stroke(S('M0.5,0.46 C0.9,0.5 1.4,0.4 1.7,0.22', hr, hx, hy), ctx.iw * 0.9, mix(pal.focinho, '#000000', 0.3), 'opacity=".6"') });
    H += ctx.part('orelha', ell(hx - hr * 0.42, hy - hr * 0.8, hr * 0.4, hr * 0.42), pel, pelS, { lw: ctx.lw * 0.9,
      inner: ctx.flat(ell(hx - hr * 0.4, hy - hr * 0.78, hr * 0.24, hr * 0.26), mix(pel, '#c8907a', 0.5))
        + ctx.stroke(`M${n(hx - hr * 0.7)},${n(hy - hr * 0.95)} Q${n(hx - hr * 0.5)},${n(hy - hr * 1.2)} ${n(hx - hr * 0.2)},${n(hy - hr * 1.08)}`, ctx.iw * 1.2, brilho, 'opacity=".7"') });
    const ex = hx + 0.5 * hr, ey = hy - 0.36 * hr;
    H += `<ellipse id="${ctx.id('olho')}" cx="${n(ex)}" cy="${n(ey)}" rx="${n(hr * 0.09)}" ry="${n(hr * 0.115)}" fill="${pal.olhos}" stroke="${ctx.line}" stroke-width="${n(ctx.iw * 0.6)}"/>`
      + `<ellipse cx="${n(ex + hr * 0.02)}" cy="${n(ey)}" rx="${n(hr * 0.04)}" ry="${n(hr * 0.08)}" fill="#120e10"/>`
      + `<circle cx="${n(ex - hr * 0.02)}" cy="${n(ey - hr * 0.04)}" r="${n(hr * 0.022)}" fill="#fff" opacity=".85"/>`;
    H += ctx.stroke(S('M0.36,-0.6 L0.7,-0.54', hr, hx, hy), ctx.iw * 1.1, pelS);
    H += `<ellipse cx="${n(hx + 1.82 * hr)}" cy="${n(hy - 0.1 * hr)}" rx="${n(hr * 0.17)}" ry="${n(hr * 0.13)}" fill="#1a1618" stroke="${ctx.line}" stroke-width="${n(ctx.iw * 0.8)}"/>`
      + `<ellipse cx="${n(hx + 1.78 * hr)}" cy="${n(hy - 0.15 * hr)}" rx="${n(hr * 0.06)}" ry="${n(hr * 0.03)}" fill="#fff" opacity=".5"/>`;
    H += ctx.stroke(S('M0.9,0.3 Q1.35,0.34 1.68,0.2', hr, hx, hy), ctx.iw, '#2a1a16');
    return H;
  },

  depoisCorpo({ ctx, pal, geo, u }) {
    const { ell, mix, n } = u;
    const { topY, Lc, D, shX, hipX, legW } = geo;
    const br = mix(pal.pelagem, '#b8b0c8', 0.4);
    let s = '';
    // brilho dorsal em faixa e reflexos suaves nos ombros/quadril para separar os volumes
    s += ctx.stroke(`M${n(-Lc * 0.28)},${n(topY + D * 0.1)} C${n(-Lc * 0.1)},${n(topY + D * 0.06)} ${n(Lc * 0.15)},${n(topY + D * 0.06)} ${n(Lc * 0.38)},${n(topY + D * 0.1)}`, ctx.iw * 2.2, br, 'opacity=".5"');
    s += ctx.flat(ell(shX - legW * 0.25, topY + D * 0.3, legW * 0.6, D * 0.2), mix(pal.pelagem, '#c0b8d0', 0.3), 'opacity=".4"');
    s += ctx.flat(ell(hipX + legW * 0.2, topY + D * 0.3, legW * 0.75, D * 0.22), mix(pal.pelagem, '#c0b8d0', 0.3), 'opacity=".4"');
    return s;
  },

  pata({ ctx, pal, x, jy, pe, legW, u }) {
    const { mix, n } = u;
    const br = mix(pal.pelagem, '#b8b0c8', 0.4);
    const gc = pal.garras;
    const pw = legW * 1.5;
    let s = ctx.stroke(`M${n(x - legW * 0.25)},${n(jy + legW * 0.5)} L${n(x - legW * 0.28)},${n(pe - legW * 0.9)}`, ctx.iw * 1.4, br, 'opacity=".55"');
    // garras curtas e curvas
    for (const [fx, fy] of [[0.82, 0.3], [0.95, 0.16], [1.02, 0.04]]) {
      const d = `M${n(x + pw * fx)},${n(pe - legW * fy)} q${n(legW * 0.26)},${n(legW * 0.0)} ${n(legW * 0.34)},${n(legW * 0.2)}`;
      s += ctx.stroke(d, ctx.iw * 2.4, '#1a1214') + ctx.stroke(d, ctx.iw * 1.4, gc);
    }
    return s;
  },
};
