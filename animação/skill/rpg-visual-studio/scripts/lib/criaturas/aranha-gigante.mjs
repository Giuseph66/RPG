// Ajustes visuais de: aranha-gigante. Ganchos documentados em LEIA-ME.md.
const R2D = 180 / Math.PI;

export default {
  // abdômen bulboso com listra dorsal, marcas vermelhas e fio de teia
  abdomen({ ctx, Cr, pal, u, geo }) {
    const { n, SOMBRA, mix } = u;
    const { L, cyBody, abdX, abdW, abdH } = geo;
    const cor = pal.corpo, corS = pal.sombra ?? SOMBRA(cor);
    const x0 = abdX, y0 = cyBody;
    const P = (fx, fy) => `${n(x0 + fx * abdW)},${n(y0 + fy * abdH)}`;
    const d = `M${P(0.95, -0.1)} C${P(0.9, -0.8)} ${P(0.4, -1.15)} ${P(-0.15, -1.15)} C${P(-0.8, -1.15)} ${P(-1.2, -0.7)} ${P(-1.2, -0.1)} C${P(-1.2, 0.6)} ${P(-0.6, 0.95)} ${P(0.1, 0.9)} C${P(0.7, 0.85)} ${P(0.95, 0.5)} ${P(0.95, -0.1)} Z`;
    let inner = '';
    // listra dorsal (folha) com losangos vermelhos
    const marca = pal.marca ?? '#9a2c2c';
    const dorsal = `M${P(0.7, -0.7)} C${P(0.3, -1.0)} ${P(-0.5, -1.0)} ${P(-0.95, -0.5)}`;
    inner += ctx.stroke(dorsal, L * 0.05, mix(cor, '#000000', 0.25));
    for (let i = 0; i < 4; i++) {
      const t = i / 3;
      const cx = 0.55 - t * 1.3, cy = -0.8 - 0.1 * Math.sin(t * Math.PI) + t * 0.3;
      const s = 0.13 - t * 0.03;
      inner += `<path d="M${P(cx, cy - s * 0.9)} L${P(cx + s * 0.9, cy)} L${P(cx, cy + s * 0.9)} L${P(cx - s * 0.9, cy)} Z" fill="${marca}" stroke="${ctx.line}" stroke-width="${n(ctx.iw * 0.6)}" stroke-linejoin="round"/>`;
    }
    // segmentos do ventre (arcos)
    for (let i = 0; i < 3; i++) inner += ctx.stroke(`M${P(-1.15 + i * 0.4, 0.5 - i * 0.1)} Q${P(-0.85 + i * 0.4, 0.15)} ${P(-0.7 + i * 0.4, -0.35)}`, ctx.iw * 0.8, corS);
    // pelos curtos no dorso
    for (let i = 0; i < 9; i++) {
      const t = i / 8, hx = 0.85 - t * 1.9, hy = -0.95 - 0.1 * Math.sin(t * Math.PI) + t * 0.2;
      inner += ctx.stroke(`M${P(hx, hy + 0.1)} l${n(-L * 0.006)},${n(-L * 0.025)}`, ctx.iw * 0.6, mix(cor, '#ffffff', 0.12));
    }
    // fio de teia saindo das fiandeiras
    const fx = x0 - abdW * 1.2, fy = y0 + abdH * 0.1;
    const fio = `<path d="M${n(fx)},${n(fy)} C${n(fx - L * 0.06)},${n(fy + L * 0.08)} ${n(fx - L * 0.01)},${n(fy + L * 0.16)} ${n(fx - L * 0.07)},${n(fy + L * 0.26)}" fill="none" stroke="#e9e4da" stroke-opacity=".85" stroke-width="${n(ctx.iw * 0.7)}" stroke-linecap="round"/>`;
    return fio + ctx.part('abdomen', d, cor, corS, { tex: 'cabelo', inner });
  },

  // cefalotórax com placas de carapaça e sulco central
  cefalotorax({ ctx, pal, u, geo }) {
    const { n, SOMBRA, mix } = u;
    const { L, cyBody, cefX, cw, ch } = geo;
    const cor = pal.cefalotorax ?? pal.corpo, corS = pal.sombra ?? SOMBRA(cor);
    const P = (fx, fy) => `${n(cefX + fx * cw)},${n(cyBody + fy * ch)}`;
    const d = `M${P(-1, 0.1)} C${P(-1.05, -0.9)} ${P(-0.5, -1.5)} ${P(0.2, -1.5)} C${P(0.8, -1.5)} ${P(1.15, -0.9)} ${P(1.1, -0.2)} C${P(1.1, 0.6)} ${P(0.7, 1.0)} ${P(0, 1.0)} C${P(-0.6, 1.0)} ${P(-1.0, 0.7)} ${P(-1, 0.1)} Z`;
    const claro = mix(cor, '#ffffff', 0.1);
    let inner = '';
    // placas
    inner += `<path d="M${P(-0.15, -1.35)} C${P(0.35, -1.45)} ${P(0.8, -1.1)} ${P(0.8, -0.6)} C${P(0.5, -0.7)} ${P(0.1, -0.75)} ${P(-0.25, -0.8)} Z" fill="${claro}" stroke="${ctx.line}" stroke-width="${n(ctx.iw * 0.6)}" stroke-linejoin="round" opacity=".9"/>`;
    inner += ctx.stroke(`M${P(-0.9, -0.1)} Q${P(-0.3, -0.45)} ${P(0.6, -0.4)}`, ctx.iw * 0.8, corS);
    inner += ctx.stroke(`M${P(-0.6, 0.55)} Q${P(0, 0.3)} ${P(0.7, 0.4)}`, ctx.iw * 0.8, corS);
    // sulco central e rebites das placas
    inner += ctx.stroke(`M${P(-0.1, -0.75)} L${P(-0.05, 0.2)}`, ctx.iw * 0.9, corS);
    for (const [px, py] of [[-0.55, -0.3], [0.15, -0.25], [0.5, 0.05], [-0.4, 0.3]]) inner += `<circle cx="${n(cefX + px * cw)}" cy="${n(cyBody + py * ch)}" r="${n(L * 0.008)}" fill="${corS}" opacity=".8"/>`;
    // espinhos curtos de pelo na crista
    for (let i = 0; i < 6; i++) { const t = i / 5; inner += ctx.stroke(`M${P(-0.6 + t * 1.2, -1.2 - 0.1 * Math.sin(t * Math.PI))} l${n(L * 0.004)},${n(-L * 0.022)}`, ctx.iw * 0.6, claro); }
    return ctx.part('cefalotorax', d, cor, corS, { tex: 'cabelo', inner });
  },

  // espinhos no fêmur e na tíbia, joelho com patela e garra no pé
  pata({ ctx, pal, u, geo, ax, ay, kx, ky, fx, fy }) {
    const { n, SOMBRA, mix } = u;
    const { l1, l2, w, L } = geo;
    const cor = pal.pernas ?? pal.corpo, claro = mix(cor, '#ffffff', 0.12), esc = SOMBRA(cor);
    const th1 = Math.atan2(ky - ay, kx - ax), th2 = Math.atan2(fy - ky, fx - kx);
    const r2 = (th2 - th1) * R2D;
    const sw = ctx.iw * 0.85;
    let g = '';
    // fêmur: espinhos curtos no lado da frente
    for (let i = 1; i <= 4; i++) { const y = ay + l1 * (0.15 + i * 0.17); g += ctx.stroke(`M${n(ax - w * 0.7)},${n(y)} l${n(-w * 0.3)},${n(w * 0.3)}`, sw, claro); }
    // faixa de patela (anel claro no joelho)
    g += ctx.stroke(`M${n(ax - w * 0.7)},${n(ay + l1 - w * 0.55)} L${n(ax + w * 0.7)},${n(ay + l1 - w * 0.55)}`, w * 0.22, esc);
    // tíbia: espinhos em pares e pelos
    let t = `<g transform="rotate(${n(r2)},${n(ax)},${n(ay + l1)})">`;
    for (let i = 1; i <= 4; i++) {
      const y = ay + l1 + l2 * (0.12 + i * 0.15), wd = w * (1 - 0.55 * (i * 0.15));
      t += ctx.stroke(`M${n(ax + wd * 0.8)},${n(y)} l${n(w * 0.3)},${n(w * 0.28)}`, sw, claro);
      t += ctx.stroke(`M${n(ax - wd * 0.8)},${n(y + l2 * 0.03)} l${n(-w * 0.3)},${n(w * 0.28)}`, sw, claro);
    }
    // tarso: ponta afinada com garra
    const ey = ay + l1 + l2;
    t += `<path d="M${n(ax - w * 0.2)},${n(ey - w * 0.2)} C${n(ax - w * 0.15)},${n(ey + w * 0.1)} ${n(ax + w * 0.05)},${n(ey + w * 0.35)} ${n(ax + w * 0.3)},${n(ey + w * 0.4)} C${n(ax + w * 0.2)},${n(ey + w * 0.15)} ${n(ax + w * 0.2)},${n(ey)} ${n(ax + w * 0.2)},${n(ey - w * 0.2)} Z" fill="${mix(cor, '#000000', 0.35)}" stroke="${ctx.line}" stroke-width="${n(ctx.iw * 0.7)}" stroke-linejoin="round"/>`;
    return g + t + '</g>';
  },

  // quelíceras robustas com presas e gota de veneno
  final({ ctx, pal, u, geo, pose }) {
    const { n, SOMBRA, mix } = u;
    const { L, qx, qy } = geo;
    const ab = pose?.angulos?.queliceras ?? 0;
    const cor = pal.cefalotorax ?? pal.corpo;
    let g = `<g transform="rotate(${n(ab)},${n(qx)},${n(qy)})">`;
    // base da quelícera (por cima do pedipalpo) com pelos
    g += ctx.part('quelicera-base', `M${n(qx - L * 0.03)},${n(qy - L * 0.03)} C${n(qx + L * 0.07)},${n(qy - L * 0.045)} ${n(qx + L * 0.09)},${n(qy + L * 0.04)} ${n(qx + L * 0.065)},${n(qy + L * 0.085)} L${n(qx - L * 0.0)},${n(qy + L * 0.09)} C${n(qx - L * 0.035)},${n(qy + L * 0.06)} ${n(qx - L * 0.04)},${n(qy)} ${n(qx - L * 0.03)},${n(qy - L * 0.03)} Z`, mix(cor, '#ffffff', 0.04), SOMBRA(cor), { lw: ctx.lw * 0.8, noRim: true });
    g += ctx.stroke(`M${n(qx + L * 0.01)},${n(qy + L * 0.0)} l${n(L * 0.025)},${n(L * 0.005)} M${n(qx + L * 0.015)},${n(qy + L * 0.03)} l${n(L * 0.03)},${n(L * 0.005)}`, ctx.iw * 0.7, SOMBRA(cor));
    // presa curva
    const pc = pal.presas ?? '#e8dccb';
    g += ctx.part('presa-grande', `M${n(qx + L * 0.035)},${n(qy + L * 0.08)} C${n(qx + L * 0.095)},${n(qy + L * 0.13)} ${n(qx + L * 0.08)},${n(qy + L * 0.21)} ${n(qx + L * 0.02)},${n(qy + L * 0.26)} C${n(qx + L * 0.03)},${n(qy + L * 0.19)} ${n(qx + L * 0.025)},${n(qy + L * 0.13)} ${n(qx - L * 0.01)},${n(qy + L * 0.09)} Z`, pc, SOMBRA(pc), { lw: ctx.iw * 1.1, noRim: true });
    // gota de veneno
    const gx = qx + L * 0.02, gy = qy + L * 0.265;
    g += `<path d="M${n(gx)},${n(gy)} C${n(gx - L * 0.012)},${n(gy + L * 0.02)} ${n(gx - L * 0.012)},${n(gy + L * 0.04)} ${n(gx)},${n(gy + L * 0.042)} C${n(gx + L * 0.012)},${n(gy + L * 0.04)} ${n(gx + L * 0.012)},${n(gy + L * 0.02)} ${n(gx)},${n(gy)} Z" fill="#8ad24a" stroke="${ctx.line}" stroke-width="${n(ctx.iw * 0.6)}" opacity=".95"/>`;
    return g + '</g>';
  },
};
