// Ajustes visuais de: alce. Ganchos documentados em LEIA-ME.md.
// Cabeça própria: focinho longo e bulboso caído, papada, galhada palmada grande presa ao crânio.
export default {
  cabeca(api) {
    const { ctx, pal, geo, u } = api;
    const { S, mix, SOMBRA } = u;
    const hr = geo.hr, hx = geo.hx, hy = geo.hy;
    const pel = pal.pelagem, pelS = pal.sombra ?? SOMBRA(pel);
    const osso = pal.chifres ?? '#e2d6bc';
    const T = (d) => S(d, hr, hx, hy);
    let H = '';
    // galhada de trás (lado oposto), mais escura e deslocada
    const palma = 'M-0.3,-0.8 C-0.5,-1.2 -0.9,-1.5 -1.3,-1.9 L-1.9,-2.0 L-1.5,-2.35 L-1.95,-2.65 L-1.4,-2.8 L-1.7,-3.2 L-1.05,-3.1 L-0.95,-3.55 L-0.5,-3.15 L-0.2,-3.6 L0.1,-3.1 L0.6,-3.4 L0.6,-2.85 L1.15,-2.9 L0.95,-2.4 L1.5,-2.25 L1.0,-1.9 C0.95,-1.5 0.75,-1.1 0.55,-0.8 Z';
    const corLonge = mix(osso, '#5a4a3a', 0.32);
    H += ctx.part('galhada-longe', S(palma, hr * 0.95, hx - hr * 0.15, hy - hr * 0.12), corLonge, SOMBRA(corLonge), { lw: ctx.lw * 0.85, noRim: true });
    // papada
    H += ctx.part('papada', T('M0.25,0.5 C0.5,0.9 0.5,1.6 0.3,2.1 C0.08,1.7 -0.15,1.0 -0.25,0.5 Z'), pel, pelS, { tex: 'cabelo' });
    // orelha de trás
    H += ctx.part('orelha-longe', T('M-0.4,-0.45 C-0.9,-0.75 -1.5,-0.7 -1.65,-0.5 C-1.3,-0.3 -0.8,-0.2 -0.35,-0.15 Z'), mix(pel, '#000000', 0.22), pelS, { lw: ctx.lw * 0.8, noRim: true });
    // crânio + focinho bulboso
    const forma = 'M-0.75,-0.1 C-0.8,-0.72 -0.1,-0.92 0.5,-0.74 C1.1,-0.66 1.6,-0.52 2.0,-0.36 C2.5,-0.26 2.75,0.06 2.68,0.42 C2.6,0.76 2.2,0.8 1.85,0.66 C1.35,0.68 0.9,0.74 0.4,0.66 C-0.3,0.64 -0.75,0.4 -0.75,-0.1 Z';
    const foc = 'M1.75,-0.34 C2.45,-0.38 2.78,0.0 2.7,0.42 C2.6,0.78 2.2,0.8 1.8,0.66 C1.7,0.3 1.65,0.0 1.75,-0.34 Z';
    H += ctx.part('cabeca-forma', T(forma), pel, pelS, { tex: 'cabelo', inner: ctx.flat(T(foc), pal.focinho ?? '#7a5a40', 'opacity=".95"') });
    // galhada de perto: base (rosa) presa no crânio + haste + palma
    H += ctx.part('galhada-rosa', T('M-0.25,-0.62 C-0.2,-0.95 0.3,-0.98 0.4,-0.68 C0.3,-0.55 0,-0.52 -0.25,-0.62 Z'), osso, SOMBRA(osso), { lw: ctx.lw * 0.8, noRim: true });
    H += ctx.part('galhada', S(palma, hr, hx + hr * 0.2, hy), osso, SOMBRA(osso), { lw: ctx.lw * 0.9, noRim: true });
    // sulcos da palma
    H += ctx.stroke(T('M-0.05,-1.1 C-0.2,-1.8 -0.5,-2.5 -0.5,-3.0 M0.2,-1.1 C0.25,-1.8 0.2,-2.4 0.1,-3.0 M0.15,-1.0 C0.5,-1.5 0.9,-2.0 0.95,-2.4'), ctx.iw * 0.7, SOMBRA(osso), 'opacity=".7"');
    // orelha de perto
    H += ctx.part('orelha', T('M-0.3,-0.55 C-0.9,-0.9 -1.6,-0.85 -1.75,-0.62 C-1.4,-0.32 -0.8,-0.2 -0.25,-0.25 Z'), pel, pelS, { lw: ctx.lw * 0.9,
      inner: ctx.flat(T('M-0.4,-0.5 C-0.85,-0.75 -1.3,-0.74 -1.42,-0.62 C-1.1,-0.42 -0.75,-0.34 -0.32,-0.34 Z'), pal.orelhaDentro ?? mix(pel, '#d8a090', 0.45)) });
    // olho, sobrancelha, narina, boca
    const eye = pal.olhos ?? '#1c1512';
    H += `<ellipse cx="${(hx + 0.45 * hr).toFixed(2)}" cy="${(hy - 0.28 * hr).toFixed(2)}" rx="${(hr * 0.09).toFixed(2)}" ry="${(hr * 0.11).toFixed(2)}" fill="${eye}" stroke="${ctx.line}" stroke-width="${(ctx.iw * 0.6).toFixed(2)}"/>`;
    H += ctx.stroke(T('M0.26,-0.45 L0.7,-0.42'), ctx.iw * 1.3, SOMBRA(pelS));
    H += ctx.stroke(T('M1.2,-0.4 C1.6,-0.3 1.8,-0.2 2.0,-0.15'), ctx.iw * 0.6, SOMBRA(pelS), 'opacity=".6"');
    H += `<ellipse cx="${(hx + 2.52 * hr).toFixed(2)}" cy="${(hy + 0.08 * hr).toFixed(2)}" rx="${(hr * 0.09).toFixed(2)}" ry="${(hr * 0.14).toFixed(2)}" transform="rotate(-20,${(hx + 2.52 * hr).toFixed(2)},${(hy + 0.08 * hr).toFixed(2)})" fill="#1e1a1c"/>`;
    H += ctx.stroke(T('M1.5,0.6 Q2.1,0.62 2.5,0.56'), ctx.iw, '#2a1a16');
    return H;
  },
};
