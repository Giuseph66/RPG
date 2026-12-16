// Ajustes visuais de: lobo. Ganchos documentados em LEIA-ME.md.
// Ombro/escápula, quadril, gola de pelo no pescoço, bochecha com tufo, máscara facial e ponta da cauda.
export default {
  // sombra-ombro (escápula) sobre a junção da pata dianteira e coxa traseira, mascarando o encaixe
  final(api) {
    const { ctx, pal, ang, geo, u } = api;
    const { n, mix, SOMBRA } = u;
    const { Hc, Lc, D, topY, legTop, legW, shX, hipX, nx, ny, chest } = geo;
    const pel = pal.pelagem, pelS = SOMBRA(pel), line = ctx.line;
    const lw = ctx.lw * 0.9;
    let g = '';
    const pelDark = mix(pel, '#000000', 0.06);

    // ---- escápula (pata dianteira próxima): massa do ombro, contorno só na borda de trás e em cima
    const sx = shX, sy = legTop - legW * 0.55;
    const sh = `M${n(sx - legW * 1.15)},${n(sy - legW * 0.6)} C${n(sx - legW * 0.6)},${n(sy - legW * 1.35)} ${n(sx + legW * 0.9)},${n(sy - legW * 1.2)} ${n(sx + legW * 1.3)},${n(sy - legW * 0.1)} C${n(sx + legW * 1.5)},${n(sy + legW * 0.9)} ${n(sx + legW * 1.05)},${n(sy + legW * 1.7)} ${n(sx + legW * 0.55)},${n(sy + legW * 1.95)} L${n(sx - legW * 0.7)},${n(sy + legW * 1.95)} C${n(sx - legW * 1.4)},${n(sy + legW * 1.2)} ${n(sx - legW * 1.5)},${n(sy + legW * 0.1)} ${n(sx - legW * 1.15)},${n(sy - legW * 0.6)} Z`;
    g += ctx.flat(sh, pel);
    g += ctx.flat(sh, pelS, 'opacity=".18"');
    // lâmina da escápula (linha interna) e sombra do úmero
    g += ctx.stroke(`M${n(sx - legW * 0.95)},${n(sy - legW * 0.75)} C${n(sx - legW * 0.5)},${n(sy + legW * 0.1)} ${n(sx - legW * 0.5)},${n(sy + legW * 0.9)} ${n(sx - legW * 0.75)},${n(sy + legW * 1.5)}`, ctx.iw * 0.9, pelS, 'opacity=".75"');
    g += ctx.stroke(`M${n(sx - legW * 1.15)},${n(sy - legW * 0.6)} C${n(sx - legW * 0.6)},${n(sy - legW * 1.35)} ${n(sx + legW * 0.9)},${n(sy - legW * 1.2)} ${n(sx + legW * 1.3)},${n(sy - legW * 0.1)}`, lw, line);
    g += ctx.stroke(`M${n(sx + legW * 1.3)},${n(sy - legW * 0.1)} C${n(sx + legW * 1.5)},${n(sy + legW * 0.9)} ${n(sx + legW * 1.05)},${n(sy + legW * 1.7)} ${n(sx + legW * 0.55)},${n(sy + legW * 1.95)}`, lw, line);
    g += ctx.stroke(`M${n(sx - legW * 1.15)},${n(sy - legW * 0.6)} C${n(sx - legW * 1.5)},${n(sy + legW * 0.1)} ${n(sx - legW * 1.4)},${n(sy + legW * 1.2)} ${n(sx - legW * 0.7)},${n(sy + legW * 1.95)}`, lw, line);

    // ---- coxa traseira: linha do fêmur
    g += ctx.stroke(`M${n(hipX + legW * 0.5)},${n(legTop - legW * 1.0)} C${n(hipX + legW * 1.1)},${n(legTop - legW * 0.2)} ${n(hipX + legW * 1.2)},${n(legTop + legW * 0.8)} ${n(hipX + legW * 0.7)},${n(legTop + legW * 1.5)}`, ctx.iw * 0.8, pelS, 'opacity=".45"');

    // ---- gola de pelo: franja clara e irregular ao longo da garganta/peito (gira com o pescoço)
    const ruffC = mix(pal.ventre ?? pel, pel, 0.2);
    const hx = geo.hx, hy = geo.hy, hr = geo.hr;
    const A = [hx - hr * 0.35, hy + hr * 0.75], B = [chest - Lc * 0.07, topY + D * 0.86], C = [chest + Lc * 0.02, topY + D * 0.5];
    const bez = (t) => { const m = 1 - t; return [m * m * A[0] + 2 * m * t * C[0] + t * t * B[0], m * m * A[1] + 2 * m * t * C[1] + t * t * B[1]]; };
    let outer = [], inner = [];
    const N = 6;
    for (let i = 0; i <= N; i++) {
      const [px, py] = bez(i / N), [qx, qy] = bez(Math.min(1, (i + 0.5) / N));
      outer.push([px + Hc * 0.0, py]); // pontos de base
      inner.push([qx, qy]);
    }
    let r = `M${n(A[0] - hr * 0.1)},${n(A[1] - hr * 0.1)}`;
    for (let i = 0; i < N; i++) {
      const [px, py] = outer[i], [qx, qy] = inner[i];
      const dx = Hc * 0.025, dy = Hc * 0.08;
      r += ` L${n(px + dx)},${n(py + dy * 0.3)} L${n(qx + dx * 0.5)},${n(qy + dy)}`;
    }
    r += ` L${n(B[0] + Hc * 0.01)},${n(B[1] + Hc * 0.05)}`;
    for (let i = N; i >= 0; i--) { const [px, py] = bez(i / N); r += ` L${n(px - Hc * 0.07)},${n(py)}`; }
    r += ' Z';
    g += `<g transform="rotate(${n(ang.pescoco)},${n(nx)},${n(ny)})">`
      + ctx.part('lobo-gola', r, ruffC, mix(ruffC, '#1e1830', 0.2), { lw: ctx.lw * 0.8, noRim: true }) + '</g>';

    // ---- cauda: ponta escura e franja (gira junto com a cauda)
    const cx0 = -Lc * 0.5, cy0 = Hc * -1 + D * 0.2, c = Hc;
    const tip = mix(pel, '#2a2a2e', 0.55);
    const tx = cx0 - c * 0.56, ty = cy0 + c * 0.5;
    g += `<g transform="rotate(${n(ang.cauda)},${n(cx0)},${n(cy0)})">`
      + ctx.part('lobo-cauda-ponta', `M${n(tx + c * 0.1)},${n(ty - c * 0.16)} C${n(tx - c * 0.02)},${n(ty - c * 0.12)} ${n(tx - c * 0.08)},${n(ty - c * 0.02)} ${n(tx - c * 0.1)},${n(ty + c * 0.08)} L${n(tx - c * 0.03)},${n(ty + c * 0.02)} L${n(tx - c * 0.03)},${n(ty + c * 0.1)} L${n(tx + c * 0.03)},${n(ty + c * 0.03)} L${n(tx + c * 0.06)},${n(ty + c * 0.08)} L${n(tx + c * 0.09)},${n(ty - c * 0.02)} L${n(tx + c * 0.14)},${n(ty - c * 0.04)} Z`, tip, mix(tip, '#000', 0.2), { lw: ctx.lw * 0.8, noRim: true })
      + '</g>';
    return g;
  },

  cabecaExtra(api) {
    const { ctx, pal, geo, u } = api;
    const { n, mix, S, SOMBRA } = u;
    const { hx, hy, hr } = geo;
    const pel = pal.pelagem, pelS = SOMBRA(pel);
    const claro = pal.focinho ?? pal.ventre;
    let g = '';
    // máscara: sobrancelha clara e bochecha clara
    g += ctx.flat(S('M0.4,-0.54 C0.62,-0.6 0.86,-0.52 0.98,-0.42 C0.8,-0.46 0.58,-0.48 0.4,-0.46 Z', hr, hx, hy), claro, 'opacity=".9"');
    // tufo da bochecha (pelos para trás e para baixo)
    g += ctx.part('lobo-bochecha', S('M-0.55,0.2 L-0.95,0.5 L-0.62,0.5 L-0.8,0.86 L-0.4,0.68 L-0.42,1.02 L-0.05,0.74 L0.2,0.72 C0.1,0.5 -0.2,0.2 -0.55,0.2 Z', hr, hx, hy), mix(claro, pel, 0.25), mix(pelS, claro, 0.2), { lw: ctx.lw * 0.8, noRim: true });
    // tufo atrás da orelha
    g += ctx.part('lobo-nuca', S('M-0.9,-0.1 L-1.25,0.05 L-1.0,0.12 L-1.2,0.34 L-0.8,0.28 Z', hr, hx, hy), pel, pelS, { lw: ctx.lw * 0.7, noRim: true });
    // marca escura na ponte do focinho
    g += ctx.stroke(S('M0.62,-0.2 C0.95,-0.26 1.3,-0.2 1.55,-0.12', hr, hx, hy), ctx.iw * 0.9, pelS, 'opacity=".55"');
    return g;
  },
};
