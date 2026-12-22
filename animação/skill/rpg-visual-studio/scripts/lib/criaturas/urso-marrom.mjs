// Ajustes visuais de: urso-marrom. Ganchos documentados em LEIA-ME.md.
export default {
  // corpo com corcova muscular nos ombros bem marcada; garupa mais baixa
  corpo({ u, geo }) {
    const { n } = u; const { Lc, Hc, D, topY, bellyY } = geo; const rump = -Lc * 0.5;
    return `M${n(rump + Lc * 0.05)},${n(topY + D * 0.24)} C${n(-Lc * 0.3)},${n(topY + D * 0.1)} ${n(-Lc * 0.12)},${n(topY + D * 0.16)} ${n(Lc * 0.0)},${n(topY + D * 0.06)}`
      + ` C${n(Lc * 0.1)},${n(topY - Hc * 0.0)} ${n(Lc * 0.15)},${n(topY - Hc * 0.1)} ${n(Lc * 0.25)},${n(topY - Hc * 0.11)}`
      + ` C${n(Lc * 0.34)},${n(topY - Hc * 0.11)} ${n(Lc * 0.4)},${n(topY - Hc * 0.0)} ${n(Lc * 0.45)},${n(topY + D * 0.16)}`
      + ` C${n(Lc * 0.54)},${n(topY + D * 0.36)} ${n(Lc * 0.53)},${n(topY + D * 0.8)} ${n(Lc * 0.36)},${n(bellyY + D * 0.05)}`
      + ` C${n(Lc * 0.15)},${n(bellyY + D * 0.08)} ${n(-Lc * 0.05)},${n(bellyY - D * 0.1)} ${n(-Lc * 0.28)},${n(bellyY - D * 0.16)}`
      + ` C${n(rump - Lc * 0.03)},${n(bellyY - D * 0.2)} ${n(rump - Lc * 0.05)},${n(topY + D * 0.55)} ${n(rump + Lc * 0.05)},${n(topY + D * 0.24)} Z`;
  },
  // pelagem grisalha nas pontas (dorso/corcova) + linha do músculo do ombro
  depoisCorpo({ ctx, u, geo, pal }) {
    const { n, mix } = u; const { Lc, Hc, D, topY } = geo;
    const rump = -Lc * 0.5; const cl = mix(pal.pelagem, '#d8c7a3', 0.55);
    const y = (dy) => topY + dy;
    let d = `M${n(rump + Lc * 0.1)},${n(y(D * 0.3))} C${n(-Lc * 0.3)},${n(y(D * 0.17))} ${n(-Lc * 0.12)},${n(y(D * 0.22))} ${n(Lc * 0.0)},${n(y(D * 0.12))}`
      + ` C${n(Lc * 0.1)},${n(y(Hc * 0.04))} ${n(Lc * 0.15)},${n(y(-Hc * 0.06))} ${n(Lc * 0.25)},${n(y(-Hc * 0.07))}`
      + ` C${n(Lc * 0.34)},${n(y(-Hc * 0.07))} ${n(Lc * 0.4)},${n(y(Hc * 0.03))} ${n(Lc * 0.44)},${n(y(D * 0.2))}`;
    const N = 11; const x0 = Lc * 0.44, x1 = rump + Lc * 0.1;
    for (let i = 0; i <= N; i++) {
      const t = i / N; const x = x0 + (x1 - x0) * t;
      const base = y(D * (0.2 + 0.1 * t) + Hc * 0.1 * Math.sin(Math.PI * Math.min(1, t * 1.4)) * 0.6);
      d += ` L${n(x)},${n(base + (i % 2 ? Hc * 0.028 : 0))}`;
    }
    d += ' Z';
    let s = ctx.flat(d, cl, 'opacity=".3"');
    s += ctx.stroke(`M${n(Lc * 0.2)},${n(y(Hc * 0.1))} C${n(Lc * 0.18)},${n(y(D * 0.5))} ${n(Lc * 0.24)},${n(y(D * 0.75))} ${n(Lc * 0.3)},${n(y(D * 0.85))}`, ctx.iw * 0.7, '#4a3222', 'opacity=".45"');
    return s;
  },
  // cabeça larga, testa alta, perfil côncavo, focinho curto, orelhas pequenas e redondas
  cabeca({ ctx, u, geo, pal, ang }) {
    const { n, mix, S } = u; const { hx, hy, hr } = geo; const pel = pal.pelagem;
    const pelS = pal.sombra ?? u.SOMBRA(pel);
    const forma = 'M-0.95,0.1 C-1.02,-0.8 -0.25,-1.12 0.38,-0.98 C0.62,-0.9 0.7,-0.64 0.95,-0.52 C1.2,-0.42 1.42,-0.42 1.52,-0.26 C1.62,-0.08 1.56,0.2 1.36,0.32 C1.0,0.5 0.55,0.78 0.0,0.82 C-0.6,0.82 -0.92,0.58 -0.95,0.1 Z';
    const focinho = 'M0.72,-0.16 C0.98,-0.42 1.42,-0.4 1.52,-0.2 C1.56,0.14 1.3,0.34 0.92,0.5 C0.6,0.46 0.56,0.1 0.72,-0.16 Z';
    const orelha = 'M-0.55,-0.88 C-0.62,-1.22 -0.12,-1.28 -0.08,-0.92 Z';
    const orelhaD = 'M-0.46,-0.92 C-0.5,-1.1 -0.24,-1.14 -0.2,-0.95 Z';
    let H = ctx.part('orelha-longe', S(orelha, hr, hx + hr * 0.2, hy - hr * 0.02), mix(pel, '#000000', 0.2), pelS, { lw: ctx.lw * 0.85, noRim: true });
    // bochecha/papo peludo atrás
    H += ctx.part('cabeca-forma', S(forma, hr, hx, hy), pel, pelS, { tex: 'cabelo', inner: ctx.flat(S(focinho, hr, hx, hy), pal.focinho, 'opacity=".95"') });
    H += ctx.part('orelha', S(orelha, hr, hx, hy), pel, pelS, { lw: ctx.lw * 0.9, inner: ctx.flat(S(orelhaD, hr, hx, hy), mix(pel, '#d8a090', 0.45)) });
    const ex = hx + 0.36 * hr, ey = hy - 0.5 * hr;
    H += `<ellipse id="${ctx.id('olho')}" cx="${n(ex)}" cy="${n(ey)}" rx="${n(hr * 0.075)}" ry="${n(hr * 0.095)}" fill="${pal.olhos}" stroke="${ctx.line}" stroke-width="${n(ctx.iw * 0.6)}"/>`
      + `<ellipse cx="${n(ex + hr * 0.02)}" cy="${n(ey - hr * 0.02)}" rx="${n(hr * 0.025)}" ry="${n(hr * 0.035)}" fill="#f3ede0" opacity=".85"/>`;
    H += ctx.stroke(`M${n(ex - hr * 0.16)},${n(ey - hr * 0.2)} L${n(ex + hr * 0.2)},${n(ey - hr * 0.13)}`, ctx.iw * 1.3, u.SOMBRA(pelS));
    H += `<ellipse cx="${n(hx + 1.5 * hr)}" cy="${n(hy - 0.2 * hr)}" rx="${n(0.14 * hr)}" ry="${n(0.11 * hr)}" fill="#1e1a1c" stroke="${ctx.line}" stroke-width="${n(ctx.iw * 0.8)}"/>`;
    const boca = ang.boca ?? 0; // graus de abertura (rugido/mordida); 0 = fechada
    if (boca > 1) {
      const r = (x, y) => { const c = Math.cos(boca * Math.PI / 180), e = Math.sin(boca * Math.PI / 180), X = x - 0.62, Y = y - 0.34; return [hx + (0.62 + X * c - Y * e) * hr, hy + (0.34 + X * e + Y * c) * hr].map(n).join(','); };
      const dente = (x, y, h) => `M${n(hx + x * hr)},${n(hy + y * hr)} L${n(hx + (x + 0.06) * hr)},${n(hy + (y + h) * hr)} L${n(hx + (x + 0.13) * hr)},${n(hy + (y - 0.02) * hr)} Z`;
      let B = `<path d="M${n(hx + 0.6 * hr)},${n(hy + 0.3 * hr)} L${n(hx + 1.44 * hr)},${n(hy + 0.12 * hr)} L${r(1.36, 0.34)} L${r(0.6, 0.5)} Z" fill="#4a0f16"/>`;
      B += ctx.part('mandibula', `M${r(0.4, 0.42)} L${r(0.9, 0.38)} L${r(1.34, 0.3)} Q${r(1.5, 0.44)} ${r(1.3, 0.54)} L${r(0.8, 0.72)} L${r(0.3, 0.76)} Z`, pal.focinho, u.SOMBRA(pal.focinho), { lw: ctx.lw * 0.9 });
      B += `<path d="${dente(1.24, 0.17, 0.2)} ${dente(1.0, 0.24, 0.12)}" fill="#f4ead2" stroke="${ctx.line}" stroke-width="${n(ctx.iw * 0.6)}"/>`;
      return H + B;
    }
    H += ctx.stroke(S('M0.85,0.32 Q1.15,0.34 1.4,0.18', hr, hx, hy), ctx.iw, '#2a1a16');
    return H;
  },
  // detalhe discreto do druida: florzinha lilás presa no pelo do pescoço
  cabecaExtra({ ctx, u, geo }) {
    const { n } = u; const { hx, hy, hr } = geo;
    const cx = hx - hr * 1.0, cy = hy + hr * 0.1; let s = '';
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      s += ctx.part(`flor-petala-${i}`, u.ell(cx + Math.cos(a) * hr * 0.12, cy + Math.sin(a) * hr * 0.12, hr * 0.09, hr * 0.09), '#b79adf', '#9a7cc4', { lw: ctx.iw * 0.7, noRim: true });
    }
    return s + `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(hr * 0.06)}" fill="#f2d98a" stroke="${ctx.line}" stroke-width="${n(ctx.iw * 0.4)}"/>`;
  },
  // garras longas e claras, curvando para o chão
  pata({ ctx, u, pe, x, frontal, legW, nome }) {
    const { n } = u; const L = legW * (frontal ? 0.7 : 0.42); const pw = legW * 1.5;
    let s = '';
    for (let i = 0; i < 3; i++) {
      const y = pe - legW * (0.4 - i * 0.14), x0 = x + pw * (0.98 - i * 0.03), t = legW * 0.055;
      const d = `M${n(x0)},${n(y - t)} C${n(x0 + L * 0.6)},${n(y - t * 1.4)} ${n(x0 + L * 1.0)},${n(y - t * 0.2)} ${n(x0 + L * 1.1)},${n(y + legW * 0.14)} C${n(x0 + L * 0.8)},${n(y + t * 0.4)} ${n(x0 + L * 0.4)},${n(y + t)} ${n(x0)},${n(y + t)} Z`;
      s += ctx.part(`${nome}-garra-${i}`, d, '#e8dfcc', '#b8ad96', { lw: ctx.iw * 0.7, noRim: true });
    }
    return s;
  },
};
