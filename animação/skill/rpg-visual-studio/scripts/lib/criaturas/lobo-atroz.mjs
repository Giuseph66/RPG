// Ajustes visuais de: lobo-atroz. Ganchos documentados em LEIA-ME.md.
// Ideia: fera mais pesada que o lobo comum: ombros em corcova, peito fundo,
// cabeça larga com mandíbula pesada, juba escura eriçada e cicatrizes.

// zigue-zague de tufos ao longo de uma linha-base; cada tufo é uma "chama" curva
function tufos(u, pts, altFn, dir, base = 0) {
  const { n } = u;
  let d = `M${n(pts[0][0])},${n(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    const h = altFn(i / (pts.length - 1), i);
    const mx = (ax + bx) / 2, my = (ay + by) / 2;
    const tx = mx + dir[0] * h, ty = my + dir[1] * h;
    d += ` Q${n(ax + (tx - ax) * 0.45)},${n(ay + (ty - ay) * 0.75)} ${n(tx)},${n(ty)}`;
    d += ` Q${n(bx + (tx - bx) * 0.12 + dir[0] * h * 0.1)},${n(by + (ty - by) * 0.3)} ${n(bx)},${n(by)}`;
  }
  return d;
}

export default {
  corpo({ geo, u }) {
    const { n } = u;
    const { Hc, Lc, D, topY, bellyY, chest, rump } = geo;
    const hump = Hc * 0.07;
    return `M${n(rump + Lc * 0.05)},${n(topY + D * 0.2)}`
      + ` C${n(rump + Lc * 0.1)},${n(topY + D * 0.02)} ${n(-Lc * 0.28)},${n(topY + D * 0.05)} ${n(-Lc * 0.08)},${n(topY + D * 0.03)}`
      + ` C${n(Lc * 0.1)},${n(topY - hump * 0.2)} ${n(Lc * 0.2)},${n(topY - hump)} ${n(Lc * 0.33)},${n(topY - hump * 0.9)}`
      + ` C${n(Lc * 0.43)},${n(topY - hump * 0.7)} ${n(chest + Lc * 0.03)},${n(topY + D * 0.15)} ${n(chest + Lc * 0.04)},${n(topY + D * 0.45)}`
      + ` C${n(chest + Lc * 0.04)},${n(topY + D * 0.78)} ${n(Lc * 0.44)},${n(bellyY + D * 0.1)} ${n(Lc * 0.3)},${n(bellyY + D * 0.1)}`
      + ` C${n(Lc * 0.1)},${n(bellyY + D * 0.1)} ${n(-Lc * 0.02)},${n(bellyY - D * 0.12)} ${n(-Lc * 0.2)},${n(bellyY - D * 0.16)}`
      + ` C${n(rump + Lc * 0.04)},${n(bellyY - D * 0.2)} ${n(rump - Lc * 0.04)},${n(topY + D * 0.55)} ${n(rump + Lc * 0.05)},${n(topY + D * 0.2)} Z`;
  },

  // juba dorsal, atrás do corpo (só as pontas aparecem acima do dorso)
  antesCorpo({ ctx, geo, u, pal }) {
    const { n, mix, SOMBRA, rng } = u;
    const { Hc, Lc, D, topY } = geo;
    const cj = pal.juba;
    const R = rng(23);
    const hump = Hc * 0.07;
    const x0 = Lc * 0.47, x1 = -Lc * 0.3, N = 12;
    const yb = (x) => {
      const t = (x - x1) / (x0 - x1); // 0 garupa .. 1 pescoço
      return topY + D * 0.12 - hump * Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.2) / 0.75))) * 0.9;
    };
    const pts = [];
    for (let i = 0; i <= N; i++) { const x = x0 + (x1 - x0) * (i / N); pts.push([x, yb(x) + D * 0.04]); }
    const alt = (t, i) => Hc * (0.1 + 0.08 * Math.sin(Math.PI * Math.min(1, t * 1.05)) + 0.06 * R() * (i % 2 ? 1 : 0.4));
    let d = tufos(u, pts, alt, [-0.55, -0.85]);
    d += ` L${n(x1)},${n(topY + D * 0.5)} L${n(x0)},${n(topY + D * 0.5)} Z`;
    let out = ctx.part('juba-dorso', d, cj, SOMBRA(cj), { tex: 'cabelo', lw: ctx.lw * 0.85 });
    // segunda fileira mais clara/curta (profundidade)
    const pts2 = pts.filter((_, i) => i % 1 === 0).map(([x, y]) => [x - Hc * 0.02, y + D * 0.03]);
    const d2 = tufos(u, pts2, (t) => Hc * (0.06 + 0.04 * Math.sin(Math.PI * t)), [-0.3, -0.95]) + ` L${n(x1)},${n(topY + D * 0.5)} L${n(x0)},${n(topY + D * 0.5)} Z`;
    return ctx.part('juba-dorso-fundo', d2, mix(cj, pal.pelagem, 0.35), SOMBRA(cj), { tex: 'cabelo', lw: ctx.lw * 0.7, noRim: true }) + out;
  },

  // gola/manto de pelos no pescoço e ombro (por cima do corpo, sob a cabeça)
  depoisCorpo({ ctx, geo, u, pal }) {
    const { n, mix, SOMBRA, rng } = u;
    const { Hc, Lc, D, topY, hx, hy, hr, chest } = geo;
    const cj = pal.juba;
    const R = rng(5);
    const alt = (k) => (t, i) => Hc * k * (0.7 + 0.6 * R() * (i % 2 ? 1 : 0.5));
    const lin = (a, b, N, bump = 0) => Array.from({ length: N + 1 }, (_, i) => { const t = i / N; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(Math.PI * t) * bump]; });
    // topo: do ombro até a nuca
    const topo = lin([Lc * 0.2, topY + D * 0.0], [hx - hr * 1.3, hy - hr * 0.3], 6, Hc * 0.02);
    // garganta/peito: franja pendente
    const gar = lin([hx - hr * 0.6, hy + hr * 0.95], [chest - Lc * 0.01, topY + D * 0.8], 6, -Hc * 0.04);
    // borda traseira do manto: sobre a escápula, pontas para trás
    const tras = lin([Lc * 0.2, topY + D * 0.0], [Lc * 0.24, topY + D * 0.72], 5);
    const dTopo = tufos(u, topo, alt(0.15), [-0.55, -0.8]);
    const dGar = tufos(u, gar.slice().reverse(), alt(0.15), [-0.3, 0.95]);
    const dTras = tufos(u, tras, alt(0.12), [-0.95, 0.35]);
    const cut = (d) => d.replace(/^M[^ ]+ /, '');
    const d = `${dTopo} L${n(hx - hr * 0.9)},${n(hy + hr * 0.6)} L${n(gar[0][0])},${n(gar[0][1])} ${cut(dGar).replace(/^/, '')}`
      + ` L${n(tras[5][0])},${n(tras[5][1])} ${cut(tufos(u, tras.slice().reverse(), alt(0.12), [-0.95, -0.35]))} Z`;
    return ctx.part('juba-manto', d, cj, SOMBRA(cj), { tex: 'cabelo', lw: ctx.lw * 0.85 });
  },

  cabeca({ ctx, geo, u, pal }) {
    const { n, S, mix, SOMBRA } = u;
    const { hx, hy, hr } = geo;
    const pel = pal.pelagem, pelS = SOMBRA(pel);
    const T = (d) => S(d, hr, hx, hy);
    let H = '';
    // orelha de trás (menor, larga e arredondada na ponta, com tufo)
    const orelha = 'M-0.5,-0.74 L-0.34,-1.36 C-0.2,-1.34 0.1,-1.0 0.26,-0.76 Z';
    H += ctx.part('orelha-longe', S(orelha, hr, hx + hr * 0.2, hy - hr * 0.04), mix(pel, '#000000', 0.25), pelS, { lw: ctx.lw * 0.85, noRim: true });
    // crânio largo + focinho curto e fundo + mandíbula pesada
    const forma = 'M-1.0,0.12 C-1.08,-0.72 -0.3,-1.02 0.34,-0.84 C0.7,-0.72 1.1,-0.52 1.5,-0.44 C1.9,-0.4 2.18,-0.32 2.24,-0.1 C2.28,0.1 2.2,0.26 2.0,0.34 C1.8,0.56 1.4,0.8 0.9,0.94 C0.3,1.08 -0.5,1.02 -0.8,0.78 C-0.98,0.6 -1.0,0.36 -1.0,0.12 Z';
    // pelos da bochecha (franja eriçada atrás da mandíbula)
    const bochecha = 'M-0.8,0.5 L-1.12,0.46 L-0.96,0.64 L-1.24,0.76 L-0.9,0.82 L-1.08,1.04 L-0.7,0.98 L-0.6,1.16 L-0.4,1.0 Z';
    H += ctx.part('bochecha', T(bochecha), pal.juba, SOMBRA(pal.juba), { tex: 'cabelo', lw: ctx.lw * 0.8, noRim: true });
    const focinho = 'M0.7,0.1 C1.2,0.0 1.8,-0.02 2.22,0.04 C2.14,0.3 1.8,0.52 1.1,0.78 C0.7,0.72 0.5,0.4 0.7,0.1 Z';
    // cicatriz sobre o focinho e queixo
    const cic = ctx.stroke(T('M1.2,-0.4 L1.62,0.1 M1.34,-0.44 L1.7,-0.08'), ctx.iw * 0.9, '#c9a89a', 'opacity=".75"');
    H += ctx.part('cabeca-forma', T(forma), pel, pelS, { tex: 'cabelo', inner: ctx.flat(T(focinho), pal.focinho, 'opacity=".95"') + cic });
    // testa/sobrancelha pesada
    H += ctx.stroke(T('M0.1,-0.6 C0.4,-0.58 0.72,-0.5 0.96,-0.34'), ctx.iw * 1.6, mix(pelS, '#000000', 0.3));
    // presas: superiores curvas, inferior aparecendo
    const dente = pal.presas ?? '#efe6d2';
    H += ctx.part('presa', T('M1.7,0.16 C1.72,0.32 1.78,0.5 1.84,0.6 C1.88,0.44 1.9,0.28 1.92,0.14 Z'), dente, SOMBRA(dente), { lw: ctx.iw * 1.1, noRim: true });
    H += ctx.part('presa-baixa', T('M1.98,0.36 C2.04,0.22 2.1,0.14 2.14,0.1 C2.16,0.26 2.12,0.4 2.06,0.46 Z'), dente, SOMBRA(dente), { lw: ctx.iw * 1.0, noRim: true });
    // orelha da frente: arredondada, larga, com borda rasgada (cicatriz)
    H += ctx.part('orelha', T('M-0.6,-0.8 L-0.42,-1.5 L-0.34,-1.38 L-0.22,-1.46 C0.0,-1.2 0.26,-0.98 0.36,-0.78 Z'), pel, pelS, { lw: ctx.lw * 0.9,
      inner: ctx.flat(T('M-0.42,-0.86 L-0.36,-1.26 C-0.2,-1.16 -0.04,-1.0 0.12,-0.86 Z'), mix(pel, '#c8907f', 0.4)) });
    // olho âmbar fundo sob a sobrancelha
    const ox = 0.72, oy = -0.3;
    const eye = pal.olhos ?? '#e0b040';
    H += `<ellipse id="${ctx.id('olho')}" cx="${n(hx + ox * hr)}" cy="${n(hy + oy * hr)}" rx="${n(hr * 0.13)}" ry="${n(hr * 0.12)}" fill="${eye}" stroke="${ctx.line}" stroke-width="${n(ctx.iw * 0.7)}"/>`
      + `<ellipse cx="${n(hx + ox * hr + hr * 0.03)}" cy="${n(hy + oy * hr)}" rx="${n(hr * 0.04)}" ry="${n(hr * 0.1)}" fill="#120e10"/>`;
    H += ctx.stroke(T(`M${ox - 0.24},${oy - 0.16} L${ox + 0.22},${oy - 0.04}`), ctx.iw * 1.8, '#1c1d20');
    // nariz grande
    H += `<ellipse cx="${n(hx + 2.2 * hr)}" cy="${n(hy - 0.1 * hr)}" rx="${n(hr * 0.17)}" ry="${n(hr * 0.14)}" fill="#1e1a1c" stroke="${ctx.line}" stroke-width="${n(ctx.iw * 0.8)}"/>`;
    // boca: linha longa e caída com leve rosnado
    H += ctx.stroke(T('M0.6,0.5 C1.1,0.5 1.6,0.38 2.1,0.24'), ctx.iw * 1.1, '#2a1a16');
    return H;
  },
};
