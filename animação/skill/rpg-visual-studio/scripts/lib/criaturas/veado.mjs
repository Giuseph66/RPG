// Ajustes visuais de: veado. Ganchos documentados em LEIA-ME.md.
// Cabeça fina de cervo, orelhas em folha, focinho escuro, queixo claro e galhada
// de duas hastes (uma de cada lado do crânio) com pontas, em perspectiva lateral.

export default {
  cabeca(api) {
    const { ctx, pal, geo, u } = api;
    const { S, SOMBRA, mix } = u;
    const { hx, hy, hr } = geo;
    const pel = pal.pelagem, pelS = pal.sombra ?? SOMBRA(pel);
    const T = (d, dx = 0, dy = 0) => S(d, hr, hx + dx * hr, hy + dy * hr);
    const osso = pal.chifres ?? '#d8cbb0';
    const ossoLonge = mix(osso, '#3a2a20', 0.28);
    const lw = hr * 0.1;

    // haste: ramo principal + pontas (coordenadas em hr, origem no centro do crânio)
    const haste = (cor, dx, dy, esc, ordem) => {
      const g = (d) => T(d, dx, dy).replace(/(-?\d+\.?\d*),(-?\d+\.?\d*)/g, (m, a, b) => `${(+a - hx) * esc + hx},${(+b - hy) * esc + hy}`);
      // ramo curva para trás e depois para a frente; pontas sobem para a frente
      const ramo = 'M0.05,-0.68 C-0.12,-1.2 -0.3,-1.75 -0.18,-2.3 C-0.12,-2.6 0.12,-2.85 0.3,-2.95';
      const pontas = [
        'M-0.02,-0.95 C0.3,-1.0 0.7,-1.2 0.9,-1.6',      // ponta de brinco (frente)
        'M-0.22,-1.6 C0.14,-1.7 0.5,-1.95 0.66,-2.4',       // 2ª
        'M-0.2,-2.2 C-0.6,-2.3 -0.8,-2.6 -0.82,-3.0',     // 3ª para trás
        'M-0.12,-2.5 C0.1,-2.75 0.12,-3.0 0.04,-3.3',      // 4ª alta
      ];
      const d = [ramo, ...pontas].join(' ');
      const dd = g(d);
      return ctx.stroke(dd, lw + ctx.lw * 1.7, ctx.line) + ctx.stroke(dd, lw, cor);
    };
    const hastePerto = haste(osso, 0.1, 0.2, 0.8, 1);
    const hasteLonge = haste(ossoLonge, 1.15, 0.22, 0.74, 0);

    const orelha = 'M-0.32,-0.56 C-0.46,-1.1 -0.76,-1.55 -1.12,-1.72 C-1.3,-1.25 -1.02,-0.72 -0.14,-0.36 Z';
    const orelhaDentro = 'M-0.34,-0.62 C-0.5,-1.0 -0.72,-1.3 -0.98,-1.44 C-1.04,-1.1 -0.84,-0.78 -0.26,-0.5 Z';
    const forma = 'M-0.62,-0.04 C-0.62,-0.6 -0.08,-0.82 0.42,-0.62 C0.9,-0.5 1.5,-0.3 1.9,-0.2 C2.1,-0.14 2.1,0.14 1.92,0.24 C1.4,0.36 0.9,0.5 0.5,0.6 C-0.2,0.68 -0.62,0.42 -0.62,-0.04 Z';
    const focinhoEscuro = 'M1.5,-0.27 C1.8,-0.22 2.02,-0.16 2.08,-0.02 C2.1,0.14 2.0,0.22 1.9,0.24 C1.72,0.28 1.58,0.3 1.5,0.3 Z';
    const queixo = 'M0.5,0.52 C1.2,0.34 1.7,0.28 1.92,0.22 C1.8,0.4 1.4,0.5 0.9,0.62 Z';

    let H = '';
    H += hasteLonge;
    H += ctx.part('orelha-longe', T(orelha, 0.5, 0.0), mix(pel, '#000000', 0.22), pelS, { lw: ctx.lw * 0.85, noRim: true });
    H += ctx.part('cabeca-forma', T(forma), pel, pelS, { tex: 'cabelo',
      inner: ctx.flat(T(queixo), pal.focinho ?? '#e8dcc8', 'opacity=".95"') + ctx.flat(T(focinhoEscuro), '#4a3a34', 'opacity=".95"') });
    H += hastePerto;
    H += ctx.part('orelha', T(orelha), pel, pelS, { lw: ctx.lw * 0.9,
      inner: ctx.flat(T(orelhaDentro), pal.orelhaDentro ?? mix(pel, '#d8a090', 0.45)) });
    // olho, sobrancelha, narina, boca
    const eye = pal.olhos ?? '#1c1512';
    H += `<ellipse cx="${(hx + 0.42 * hr).toFixed(1)}" cy="${(hy - 0.28 * hr).toFixed(1)}" rx="${(hr * 0.1).toFixed(1)}" ry="${(hr * 0.13).toFixed(1)}" fill="${eye}" stroke="${ctx.line}" stroke-width="${(ctx.iw * 0.6).toFixed(1)}"/>`
      + `<ellipse cx="${(hx + 0.44 * hr).toFixed(1)}" cy="${(hy - 0.3 * hr).toFixed(1)}" rx="${(hr * 0.035).toFixed(1)}" ry="${(hr * 0.05).toFixed(1)}" fill="#f4eee4"/>`;
    H += ctx.stroke(T('M0.22,-0.5 L0.6,-0.44'), ctx.iw * 1.2, SOMBRA(pelS));
    H += `<ellipse cx="${(hx + 2.0 * hr).toFixed(1)}" cy="${(hy - 0.04 * hr).toFixed(1)}" rx="${(hr * 0.09).toFixed(1)}" ry="${(hr * 0.08).toFixed(1)}" fill="#1e1a1c" stroke="${ctx.line}" stroke-width="${(ctx.iw * 0.7).toFixed(1)}"/>`;
    H += ctx.stroke(T('M1.3,0.3 Q1.6,0.3 1.88,0.2'), ctx.iw, '#2a1a16');
    return H;
  },
};
