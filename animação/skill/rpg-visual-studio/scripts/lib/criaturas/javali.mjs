// Ajustes visuais de: javali. Ganchos documentados em LEIA-ME.md.
// Silhueta em cunha: ombros altos, garupa baixa, cabeça grande com focinho longo e disco nasal,
// presas curvas para cima, crina de cerdas eriçadas.

const yTopo = (g, x) => {
  // altura do dorso (y) no x dado: cernelha alta em ~0.28Lc, garupa mais baixa
  const t = Math.max(0, Math.min(1, (0.28 * g.Lc - x) / (0.6 * g.Lc)));
  return g.topY + g.Hc * 0.2 * Math.pow(t, 0.9) + (x < -0.3 * g.Lc ? g.Hc * 0.06 * ((-0.3 * g.Lc - x) / (0.2 * g.Lc)) : 0);
};

export default {
  // raiz do rabo no topo da garupa (a garupa do javali é mais baixa que a do molde)
  caudaRaiz({ geo: g }) { return [-0.47 * g.Lc, g.topY + 0.28 * g.Hc]; },

  corpo({ geo: g, u: { n } }) {
    const { Lc, Hc, D, topY, bellyY } = g;
    const p = (a, b) => `${n(a)},${n(b)}`;
    return `M${p(-0.5 * Lc, topY + 0.4 * Hc)}`
      + ` C${p(-0.5 * Lc, topY + 0.18 * Hc)} ${p(-0.42 * Lc, topY + 0.15 * Hc)} ${p(-0.3 * Lc, topY + 0.2 * Hc)}`
      + ` C${p(-0.1 * Lc, topY + 0.1 * Hc)} ${p(0.1 * Lc, topY + 0.03 * Hc)} ${p(0.28 * Lc, topY)}`
      + ` C${p(0.38 * Lc, topY - 0.01 * Hc)} ${p(0.47 * Lc, topY + 0.1 * Hc)} ${p(0.52 * Lc, topY + D * 0.4)}`
      + ` C${p(0.55 * Lc, topY + D * 0.7)} ${p(0.48 * Lc, bellyY + D * 0.02)} ${p(0.36 * Lc, bellyY + D * 0.03)}`
      + ` C${p(0.15 * Lc, bellyY + D * 0.05)} ${p(-0.1 * Lc, bellyY - D * 0.08)} ${p(-0.3 * Lc, bellyY - D * 0.2)}`
      + ` C${p(-0.5 * Lc, bellyY - D * 0.1)} ${p(-0.54 * Lc, topY + D * 0.62)} ${p(-0.5 * Lc, topY + 0.4 * Hc)} Z`;
  },

  // crina eriçada: cerdas finas varridas para trás, mais altas nos ombros
  antesCorpo({ ctx, geo: g, pal, u: { n, mix, SOMBRA, rng } }) {
    const cj = pal.juba ?? '#3a2c22';
    const R = rng(23);
    const x0 = -0.4 * g.Lc, x1 = 0.33 * g.Lc, N = 22;
    let d = `M${n(x0)},${n(yTopo(g, x0) + g.D * 0.12)} L${n(x0)},${n(yTopo(g, x0) + 0.01 * g.Hc)}`;
    for (let i = 1; i <= N; i++) {
      const t = i / N, x = x0 + (x1 - x0) * t;
      const xp = x0 + (x1 - x0) * ((i - 0.5) / N);
      const alt = g.Hc * (0.02 + 0.05 * Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.05)) + 0.03 * R() * (0.4 + t));
      const sweep = g.Hc * (0.035 + 0.025 * R());
      // base entre cerdas dentro do corpo (y do dorso), ponta fina varrida para trás
      d += ` L${n(xp - sweep)},${n(yTopo(g, xp) - alt)} L${n(x)},${n(yTopo(g, x) + g.Hc * 0.01)}`;
    }
    d += ` L${n(x1)},${n(yTopo(g, x1) + g.D * 0.12)} Z`;
    return ctx.part('juba-javali', d, cj, SOMBRA(cj), { tex: 'cabelo', lw: ctx.lw * 0.8, noRim: true });
  },

  cabeca({ ctx, geo: g, pal, f, u: { n, S, mix, SOMBRA, rng } }) {
    const { hx, hy, hr } = g;
    const pel = pal.pelagem, pelS = pal.sombra ?? SOMBRA(pel);
    const cj = pal.juba ?? '#3a2c22';
    const eye = pal.olhos ?? '#1c1512';
    const marfim = pal.presas ?? '#efe6d2';
    const focinhoC = mix(pel, '#d8a090', 0.45);
    let H = '';
    // orelha longe (atrás da cabeça)
    H += ctx.part('orelha-longe', S('M-0.1,-0.62 L-0.26,-1.12 L0.3,-0.74 Z', hr, hx + hr * 0.14, hy - hr * 0.02), mix(pel, '#000000', 0.2), pelS, { lw: ctx.lw * 0.85, noRim: true });
    // crânio + focinho em cunha, termina em disco achatado
    const forma = 'M-0.85,0.12 C-0.92,-0.55 -0.3,-0.9 0.35,-0.78 C0.9,-0.66 1.5,-0.36 2.0,-0.26 L2.14,-0.2 L2.16,0.24 L2.0,0.3 C1.6,0.34 1.25,0.52 0.9,0.7 C0.4,0.86 -0.55,0.7 -0.85,0.12 Z';
    H += ctx.part('cabeca-forma', S(forma, hr, hx, hy), pel, pelS, { tex: 'cabelo',
      inner: ctx.flat(S('M0.6,0.4 C1.1,0.38 1.7,0.34 2.04,0.3 L2.1,0.24 C1.6,0.5 1.2,0.62 0.8,0.74 Z', hr, hx, hy), pal.ventre ?? '#6a5444', 'opacity=".9"')
        + ctx.stroke(S('M0.8,-0.5 C1.2,-0.4 1.6,-0.3 1.95,-0.26', hr, hx, hy), ctx.iw * 0.7, pelS, 'opacity=".7"') });
    // disco nasal e narinas
    H += `<ellipse cx="${n(hx + 2.08 * hr)}" cy="${n(hy + 0.0 * hr)}" rx="${n(0.12 * hr)}" ry="${n(0.27 * hr)}" fill="${focinhoC}" stroke="${ctx.line}" stroke-width="${n(ctx.iw * 0.9)}"/>`;
    H += `<ellipse cx="${n(hx + 2.1 * hr)}" cy="${n(hy - 0.08 * hr)}" rx="${n(0.04 * hr)}" ry="${n(0.06 * hr)}" fill="#1e1214"/>`;
    H += `<ellipse cx="${n(hx + 2.1 * hr)}" cy="${n(hy + 0.1 * hr)}" rx="${n(0.04 * hr)}" ry="${n(0.06 * hr)}" fill="#1e1214"/>`;
    // boca
    H += ctx.stroke(S('M0.7,0.46 Q1.3,0.38 1.98,0.3', hr, hx, hy), ctx.iw, '#2a1a16');
    // presa curva: sai da mandíbula e sobe ao lado do focinho
    if (f.presas !== false) {
      H += ctx.part('presa', S('M1.3,0.46 C1.62,0.46 1.92,0.22 2.02,-0.12 C2.06,-0.3 2.04,-0.46 2.0,-0.56 C1.96,-0.34 1.84,-0.12 1.66,0.02 C1.5,0.14 1.36,0.2 1.22,0.24 Z', hr, hx, hy), marfim, SOMBRA(marfim), { lw: ctx.iw * 1.3, noRim: true });
    }
    // cerdas da testa/nuca (cunha eriçada)
    let d = `M${n(hx - 0.85 * hr)},${n(hy - 0.1 * hr)}`;
    const R = rng(5);
    const pts = [[-0.75, -0.6], [-0.5, -0.8], [-0.25, -0.88], [0.05, -0.9], [0.3, -0.84]];
    pts.forEach(([x, y], i) => { d += ` L${n(hx + (x - 0.18) * hr)},${n(hy + (y - 0.12 - 0.05 * R()) * hr)} L${n(hx + (x + 0.14) * hr)},${n(hy + (y + 0.1) * hr)}`; });
    d += ` L${n(hx + 0.4 * hr)},${n(hy - 0.65 * hr)} L${n(hx - 0.5 * hr)},${n(hy - 0.2 * hr)} Z`;
    H += ctx.part('cerdas-nuca', d, cj, SOMBRA(cj), { tex: 'cabelo', lw: ctx.lw * 0.75, noRim: true });
    // orelha pequena ereta
    H += ctx.part('orelha', S('M-0.1,-0.64 L-0.24,-1.14 L0.3,-0.76 Z', hr, hx, hy), pel, pelS, { lw: ctx.lw * 0.9,
      inner: ctx.flat(S('M-0.06,-0.7 L-0.16,-0.98 L0.14,-0.76 Z', hr, hx, hy), mix(pel, '#d8a090', 0.45)) });
    // olho pequeno e sobrancelha pesada
    H += `<ellipse id="${ctx.id('olho')}" cx="${n(hx + 0.62 * hr)}" cy="${n(hy - 0.2 * hr)}" rx="${n(hr * 0.075)}" ry="${n(hr * 0.095)}" fill="${eye}" stroke="${ctx.line}" stroke-width="${n(ctx.iw * 0.6)}"/>`;
    H += ctx.stroke(S('M0.46,-0.34 L0.82,-0.28', hr, hx, hy), ctx.iw * 1.4, SOMBRA(pelS));
    return H;
  },

  // rabo fino com tufo ficou a cargo do motor; garanto cascos separados (pata não alterada)
};
