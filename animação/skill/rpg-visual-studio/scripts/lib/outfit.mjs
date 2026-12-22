// Camadas de vestuário e anatomia especial, compartilhadas pelas vistas.
// Todas as funções recebem G (geometria do tronco em px, coordenadas do personagem).
import { rr, ell, tpath, zigzag, mix, n } from './util.mjs';

const SOMBRA = (c) => mix(c, '#1e1830', 0.26);

// ------------------------------------------------------------------ comprimentos
export function barraY(comprimento, A) {
  const hy = A.quadrilY;
  switch (comprimento) {
    case 'quadril': return hy + 0.25 * A.coxa;
    case 'joelho': return hy + 1.08 * A.coxa;
    case 'canela': return hy + A.coxa + 0.6 * A.canela;
    case 'tornozelo': return -A.tornozelo * 0.9;
    default: return hy + 0.7 * A.coxa; // coxa
  }
}
export const larguraBarra = (comprimento) => ({ quadril: 1.2, coxa: 1.26, joelho: 1.4, canela: 1.55, tornozelo: 1.7 }[comprimento ?? 'coxa'] ?? 1.26);

/** Barra: de x1 até x0 (sentido do contorno), reta, rasgada ou com fendas. */
export function barra(x0, x1, y, { rasgada, prim, seed = 3, fendas = [], fendaTopo }) {
  if (fendas.length) {
    const w = Math.abs(x1 - x0) * 0.06;
    const xs = [...fendas].sort((a, b) => (x1 > x0 ? b - a : a - b));
    let d = '';
    for (const xn of xs) {
      const s = x1 > x0 ? 1 : -1;
      d += ` L${n(xn + s * w)},${n(y)} L${n(xn)},${n(fendaTopo)} L${n(xn - s * w)},${n(y)}`;
    }
    return d + ` L${n(x0)},${n(y)}`;
  }
  if (!rasgada) return `L${n(x1)},${n(y)} L${n(x0)},${n(y)}`;
  const dentes = prim ? 3 : 6;
  return 'L' + zigzag(x1, x0, y - 6, dentes, prim ? 12 : 11, prim ? 0 : 0.6, seed);
}

// ------------------------------------------------------------------ padrões de tecido
export function padrao(ctx, tipo, cor) {
  if (!tipo) return null;
  const id = `${ctx.prefix}pd-${tipo}-${cor.replace('#', '')}`;
  if (ctx.defs.some((d) => d.includes(`id="${id}"`))) return id;
  const k = ctx.escala;
  const t = 34 * k;
  const estrela = (x, y, r) => `<path d="M${n(x)},${n(y - r)} L${n(x + r * 0.25)},${n(y - r * 0.25)} L${n(x + r)},${n(y)} L${n(x + r * 0.25)},${n(y + r * 0.25)} L${n(x)},${n(y + r)} L${n(x - r * 0.25)},${n(y + r * 0.25)} L${n(x - r)},${n(y)} L${n(x - r * 0.25)},${n(y - r * 0.25)} Z" fill="${cor}"/>`;
  let c = '';
  if (tipo === 'estrelas') c = estrela(t * 0.25, t * 0.3, 4 * k) + estrela(t * 0.75, t * 0.75, 3 * k) + `<circle cx="${n(t * 0.7)}" cy="${n(t * 0.2)}" r="${n(1.1 * k)}" fill="${cor}"/><circle cx="${n(t * 0.2)}" cy="${n(t * 0.8)}" r="${n(1 * k)}" fill="${cor}"/>`;
  else if (tipo === 'luas') c = `<path d="M${n(t * 0.3)},${n(t * 0.15)} A${n(6 * k)},${n(6 * k)} 0 1 0 ${n(t * 0.3)},${n(t * 0.45)} A${n(4.5 * k)},${n(4.5 * k)} 0 1 1 ${n(t * 0.3)},${n(t * 0.15)} Z" fill="${cor}"/>` + estrela(t * 0.75, t * 0.72, 3.4 * k) + `<circle cx="${n(t * 0.8)}" cy="${n(t * 0.2)}" r="${n(1.1 * k)}" fill="${cor}"/>`;
  else if (tipo === 'acolchoado') c = `<path d="M${n(t / 2)},0 L${n(t / 2)},${n(t)}" stroke="${cor}" stroke-width="${n(1.4 * k)}"/><path d="M0,${n(t / 2)} L${n(t)},${n(t / 2)}" stroke="${cor}" stroke-width="${n(0.8 * k)}" opacity=".6"/>`;
  else if (tipo === 'trelica') c = `<path d="M0,0 L${n(t / 2)},${n(t / 2)} L0,${n(t)} M${n(t)},0 L${n(t / 2)},${n(t / 2)} L${n(t)},${n(t)}" stroke="${cor}" stroke-width="${n(1.6 * k)}" fill="none"/>`;
  else if (tipo === 'folhas') c = `<path d="M${n(t * 0.3)},${n(t * 0.2)} q${n(5 * k)},${n(4 * k)} 0,${n(10 * k)} q${n(-5 * k)},${n(-4 * k)} 0,${n(-10 * k)} Z" fill="${cor}"/>`;
  else throw new Error(`padrão de tecido não implementado: ${tipo}`);
  const sz = tipo === 'trelica' ? t * 0.5 : t;
  ctx.def(`<pattern id="${id}" width="${n(sz)}" height="${n(sz)}" patternUnits="userSpaceOnUse"><g transform="scale(${n(sz / t)})">${c}</g></pattern>`);
  return id;
}

// ------------------------------------------------------------------ asas de fada
export function asas(ctx, C, A, G, vista) {
  const a = C.asas;
  if (!a) return '';
  const h = A.h, oy = G.oy;
  const cor = a.cor ?? '#b9c8f0', borda = a.borda ?? mix(cor, '#2b211c', 0.55);
  const op = a.opacidade ?? 0.55;
  const sup = (s) => `M${n(s * 0.1 * h)},${n(oy + 0.32 * h)} C${n(s * 0.6 * h)},${n(oy - 0.55 * h)} ${n(s * 1.35 * h)},${n(oy - 1.35 * h)} ${n(s * 1.72 * h)},${n(oy - 1.12 * h)} C${n(s * 1.95 * h)},${n(oy - 0.62 * h)} ${n(s * 1.35 * h)},${n(oy + 0.18 * h)} ${n(s * 0.12 * h)},${n(oy + 0.42 * h)} Z`;
  const inf = (s) => `M${n(s * 0.1 * h)},${n(oy + 0.46 * h)} C${n(s * 0.8 * h)},${n(oy + 0.38 * h)} ${n(s * 1.42 * h)},${n(oy + 0.9 * h)} ${n(s * 1.28 * h)},${n(oy + 1.32 * h)} C${n(s * 0.9 * h)},${n(oy + 1.34 * h)} ${n(s * 0.42 * h)},${n(oy + 0.92 * h)} ${n(s * 0.1 * h)},${n(oy + 0.56 * h)} Z`;
  const veios = (s) => `M${n(s * 0.14 * h)},${n(oy + 0.36 * h)} C${n(s * 0.7 * h)},${n(oy - 0.3 * h)} ${n(s * 1.2 * h)},${n(oy - 0.9 * h)} ${n(s * 1.6 * h)},${n(oy - 1.0 * h)} M${n(s * 0.5 * h)},${n(oy - 0.1 * h)} C${n(s * 0.9 * h)},${n(oy - 0.2 * h)} ${n(s * 1.3 * h)},${n(oy - 0.4 * h)} ${n(s * 1.75 * h)},${n(oy - 0.6 * h)} M${n(s * 0.14 * h)},${n(oy + 0.5 * h)} C${n(s * 0.6 * h)},${n(oy + 0.6 * h)} ${n(s * 1.0 * h)},${n(oy + 0.9 * h)} ${n(s * 1.2 * h)},${n(oy + 1.22 * h)}`;
  const asa = (s, nome, tint = 0) => {
    const c = tint ? mix(cor, '#2a2340', tint) : cor;
    return `<g id="${ctx.id(nome)}" data-parte="${nome}" data-pivot="${n(s * 0.1 * h)},${n(oy + 0.4 * h)}">`
      + `<path d="${sup(s)}" fill="${c}" fill-opacity="${op}" stroke="${borda}" stroke-width="${n(ctx.lw * 0.7)}" stroke-linejoin="round"/>`
      + `<path d="${inf(s)}" fill="${mix(c, '#ffffff', 0.15)}" fill-opacity="${op}" stroke="${borda}" stroke-width="${n(ctx.lw * 0.7)}" stroke-linejoin="round"/>`
      + `<path d="${veios(s)}" fill="none" stroke="${borda}" stroke-width="${n(ctx.iw * 0.6)}" opacity=".6"/>`
      + (ctx.det >= 1 ? `<path d="M${n(s * 1.2 * h)},${n(oy - 0.95 * h)} q${n(s * 0.12 * h)},${n(0.04 * h)} ${n(s * 0.2 * h)},${n(0.18 * h)}" fill="none" stroke="#ffffff" stroke-width="${n(ctx.iw)}" opacity=".7"/>` : '')
      + '</g>';
  };
  if (vista === 'lado') {
    // de perfil as duas asas abrem para trás, a distante mais escura
    const bt = (f) => (ctx.batida ? ` rotate(${n(ctx.batida * f)},${n(-0.1 * h)},${n(oy + 0.4 * h)})` : '');
    return `<g transform="translate(${n(-0.25 * h)},0) scale(0.8,1)${bt(0.8)}">${asa(-1, 'asa-longe', 0.25)}</g><g transform="translate(${n(-0.1 * h)},${n(-0.05 * h)})${bt(1)}">${asa(-1, 'asa-perto')}</g>`;
  }
  return asa(-1, 'asa-a') + asa(1, 'asa-b');
}

// ------------------------------------------------------------------ saias em camadas
export function camadas(ctx, C, A, G) {
  let g = '';
  (C.roupa?.tunica?.camadas ?? []).forEach((c, i) => {
    const y = barraY(c.comprimento ?? 'tornozelo', A);
    const top = G.hy - 0.15 * A.h;
    if (G.lado) {
      const f = G.front * 1.15, b = G.back * 1.3;
      const tun = C.roupa.tunica, arr = (tun.cauda ?? 0) * A.h * 1.12;
      if (arr || tun.fenda) {
        // forro: aparece por trás da saia, um pouco mais comprido na cauda
        const dv = `M${n(b * 0.85)},${n(top)} L${n(f * 0.86)},${n(top)} C${n(f * 1.0)},${n(G.hy + 0.4 * A.h)} ${n(f * 0.75)},${n(G.hy + A.coxa)} ${n(tun.fenda ? f * 0.42 : f * 1.3)},${n(y)} L${n(b * 1.2 - arr)},${n(y + 0.04 * A.h)} C${n(b * 1.2 - arr * 0.4)},${n(y - 0.3 * A.h)} ${n(b * 1.2 - arr * 0.1)},${n(G.hy + A.coxa)} ${n(b * 0.9)},${n(G.hy)} Z`;
        g += ctx.part(`saia-camada-${i}`, dv, c.cor, SOMBRA(c.cor), { tex: 'tecido' });
        return;
      }
      const d = `M${n(b * 0.85)},${n(top)} L${n(f * 0.9)},${n(top)} L${n(f * 1.3)},${n(y)} ${barra(b * 1.25, f * 1.3, y, { rasgada: c.barra === 'rasgada', prim: ctx.prim, seed: 21 + i })} Z`;
      g += ctx.part(`saia-camada-${i}`, d, c.cor, SOMBRA(c.cor), { tex: 'tecido' });
    } else {
      const w0 = G.hw * 1.02, w1 = G.hw * (larguraBarra(c.comprimento ?? 'tornozelo') + 0.08 + (C.roupa.tunica.cauda ?? 0) * 0.75);
      const d = `M${n(-w0)},${n(top)} L${n(w0)},${n(top)} L${n(w1)},${n(y)} ${barra(-w1, w1, y, { rasgada: c.barra === 'rasgada', prim: ctx.prim, seed: 21 + i })} Z`;
      g += ctx.part(`saia-camada-${i}`, d, c.cor, SOMBRA(c.cor), { tex: 'tecido',
        inner: ctx.det >= 1 ? ctx.stroke(`M${n(-w1 * 0.4)},${n(G.hy + 0.2 * A.h)} L${n(-w1 * 0.55)},${n(y - 0.1 * A.h)} M${n(w1 * 0.4)},${n(G.hy + 0.2 * A.h)} L${n(w1 * 0.55)},${n(y - 0.1 * A.h)}`, ctx.iw * 0.8, SOMBRA(c.cor)) : '' });
    }
  });
  return g;
}

// ------------------------------------------------------------------ casaco / túnica externa
export function casaco(ctx, C, A, G) {
  const c = C.roupa?.casaco;
  if (!c) return '';
  const h = A.h;
  const y = barraY(c.comprimento ?? 'joelho', A);
  const { oy, hy, sw, ww, hw, waistY, y0 } = G;
  const pad = c.padrao ? padrao(ctx, c.padrao, c.corPadrao ?? mix(c.cor, '#000000', 0.25)) : null;
  const rasg = c.barra === 'rasgada';
  if (G.lado) {
    const f = G.front, b = G.back;
    const d = `M${n(b * 1.02)},${n(y0)} C${n(b * 0.3)},${n(y0 - 0.08 * h)} ${n(f * 0.4)},${n(y0 - 0.04 * h)} ${n(f * 0.6)},${n(y0 + 0.08 * h)} L${n(f * 0.62)},${n(waistY)} L${n(f * 1.05)},${n(y)} ${barra(b * 1.3, f * 1.05, y, { rasgada: rasg, prim: ctx.prim, seed: 31 })} L${n(b * 1.06)},${n(hy)} C${n(b * 1.1)},${n(waistY)} ${n(b * 1.12)},${n(oy + 0.2 * h)} ${n(b * 1.02)},${n(y0)} Z`;
    return ctx.part('casaco', d, c.cor, SOMBRA(c.cor), { tex: 'tecido', padrao: pad,
      inner: ctx.stroke(`M${n(f * 0.6)},${n(y0 + 0.1 * h)} L${n(f * 0.62)},${n(waistY)} L${n(f * 1.0)},${n(y - 0.04 * h)}`, ctx.iw, SOMBRA(c.cor)) });
  }
  const hcw = hw * larguraBarra(c.comprimento ?? 'joelho');
  const lateral = (s) => `${n(s * sw * 0.9)},${n(y0)} C${n(s * sw * 1.03)},${n(y0 + 0.14 * h)} ${n(s * sw * 1.01)},${n(y0 + 0.42 * h)} ${n(s * ww * 1.05)},${n(waistY)} C${n(s * ww * 1.08)},${n(waistY + 0.18 * h)} ${n(s * hw * 1.06)},${n(hy - 0.12 * h)} ${n(s * hw * 1.08)},${n(hy)}`;
  if (G.costas || c.fecho === 'transpassado') {
    const d = `M${n(-sw * 0.9)},${n(y0)} C${n(-sw * 0.5)},${n(y0 - 0.05 * h)} ${n(sw * 0.5)},${n(y0 - 0.05 * h)} ${n(sw * 0.9)},${n(y0)} C${lateral(1).replace(/^[^ ]+ C/, '')} L${n(hcw)},${n(y)} ${barra(-hcw, hcw, y, { rasgada: rasg, prim: ctx.prim, seed: 33 })} L${n(-hw * 1.08)},${n(hy)} C${n(-hw * 1.06)},${n(hy - 0.12 * h)} ${n(-ww * 1.08)},${n(waistY + 0.18 * h)} ${n(-ww * 1.05)},${n(waistY)} C${n(-sw * 1.01)},${n(y0 + 0.42 * h)} ${n(-sw * 1.03)},${n(y0 + 0.14 * h)} ${n(-sw * 0.9)},${n(y0)} Z`;
    const sobre = !G.costas ? ctx.stroke(`M${n(G.sR * -0.16 * h)},${n(y0 - 0.02 * h)} L${n(G.sR * 0.55 * ww)},${n(waistY)} L${n(G.sR * 0.5 * hcw)},${n(y - 0.02 * h)}`, ctx.iw * 1.2, SOMBRA(c.cor))
      + `<path d="M${n(G.sR * -0.16 * h)},${n(y0 - 0.02 * h)} L${n(G.sR * 0.55 * ww)},${n(waistY)} L${n(G.sR * 0.5 * hcw)},${n(y)} L${n(G.sR * 0.62 * hcw)},${n(y)} L${n(G.sR * 0.7 * ww)},${n(waistY)} L${n(G.sR * -0.04 * h)},${n(y0 - 0.04 * h)} Z" fill="#000" opacity=".12"/>` : '';
    return ctx.part('casaco', d, c.cor, SOMBRA(c.cor), { tex: 'tecido', padrao: pad, inner: sobre });
  }
  // aberto: dois painéis
  let g = '';
  for (const s of [-1, 1]) {
    const ix = 0.16 * h, ix2 = hcw * 0.42;
    const d = `M${n(s * 0.12 * h)},${n(y0 - 0.02 * h)} L${lateral(s)} L${n(s * hcw)},${n(y)} ${barra(s * ix2, s * hcw, y, { rasgada: rasg, prim: ctx.prim, seed: 35 + s })} L${n(s * ix)},${n(waistY)} Z`;
    g += ctx.part(`casaco-${s < 0 ? 'a' : 'b'}`, d, c.cor, SOMBRA(c.cor), { tex: 'tecido', padrao: pad });
  }
  return g;
}

// ------------------------------------------------------------------ corpete
export function corpete(ctx, C, A, G) {
  const c = C.roupa?.corpete;
  if (!c) return '';
  const h = A.h, { oy, ww, waistY, sw } = G;
  if (G.lado) {
    const f = G.front, b = G.back;
    return ctx.part('corpete', `M${n(b * 0.96)},${n(oy + 0.42 * h)} L${n(f * 1.02)},${n(oy + 0.36 * h)} L${n(f * 0.86)},${n(waistY + 0.12 * h)} L${n(b * 0.9)},${n(waistY + 0.12 * h)} Z`, c.cor, SOMBRA(c.cor), { tex: 'couro' });
  }
  const top = oy + 0.38 * h, bot = waistY + 0.14 * h;
  const d = `M${n(-sw * 0.8)},${n(top)} Q0,${n(top - 0.1 * h)} ${n(sw * 0.8)},${n(top)} L${n(ww * 1.05)},${n(bot - 0.08 * h)} L0,${n(bot + 0.06 * h)} L${n(-ww * 1.05)},${n(bot - 0.08 * h)} Z`;
  let laco = '';
  for (let i = 0; i < 5; i++) {
    const y = top + 0.04 * h + i * (bot - top - 0.06 * h) / 5;
    laco += `M${n(-0.05 * h)},${n(y)} L${n(0.05 * h)},${n(y + 0.06 * h)} M${n(0.05 * h)},${n(y)} L${n(-0.05 * h)},${n(y + 0.06 * h)} `;
  }
  return ctx.part('corpete', d, c.cor, SOMBRA(c.cor), { tex: 'couro', inner: G.costas ? '' : ctx.stroke(laco, ctx.iw * 0.7, c.laco ?? '#c9a24a') });
}

// ------------------------------------------------------------------ faixa (cinto de tecido)
export function faixa(ctx, C, A, G) {
  const c = C.roupa?.cinto;
  const h = A.h, { beltY, ww, waistY } = G;
  const bh = 0.3 * h;
  const bw = ww * 1.08 + (beltY - waistY) * 0.3;
  if (G.lado) return ctx.part('faixa', `M${n(G.back * 0.98)},${n(beltY - bh / 2)} L${n(G.front * 0.96)},${n(beltY - bh / 2 - 0.02 * h)} L${n(G.front * 0.98)},${n(beltY + bh / 2)} L${n(G.back * 1.0)},${n(beltY + bh / 2)} Z`, c.cor, SOMBRA(c.cor), { tex: 'tecido' });
  const s = G.costas ? 1 : -G.sR; // nó do lado esquerdo do personagem
  let g = ctx.part('faixa', `M${n(-bw)},${n(beltY - bh / 2)} Q0,${n(beltY - bh / 2 + 0.06 * h)} ${n(bw)},${n(beltY - bh / 2)} L${n(bw + 1)},${n(beltY + bh / 2)} Q0,${n(beltY + bh / 2 + 0.06 * h)} ${n(-bw - 1)},${n(beltY + bh / 2)} Z`, c.cor, SOMBRA(c.cor), { tex: 'tecido',
    inner: ctx.stroke(`M${n(-bw)},${n(beltY)} Q0,${n(beltY + 0.06 * h)} ${n(bw)},${n(beltY)}`, ctx.iw * 0.8, SOMBRA(c.cor)) });
  if (!G.costas) {
    const x = s * bw * 0.55;
    g += ctx.part('faixa-ponta', `M${n(x - 0.06 * h)},${n(beltY)} L${n(x + 0.08 * h)},${n(beltY)} L${n(x + 0.14 * h)},${n(beltY + 0.62 * h)} L${n(x + 0.02 * h)},${n(beltY + 0.56 * h)} Z`, c.cor, SOMBRA(c.cor), { tex: 'tecido' });
    g += ctx.part('faixa-no', ell(x, beltY, 0.09 * h, 0.1 * h), mix(c.cor, '#ffffff', 0.06), SOMBRA(c.cor), { tex: 'tecido' });
  }
  return g;
}

// ------------------------------------------------------------------ bandoleira (tira diagonal)
export function bandoleira(ctx, C, A, G) {
  const b = C.roupa?.bandoleira;
  if (!b) return '';
  const h = A.h, { oy, beltY, sw, ww } = G;
  if (G.lado) return ctx.part('bandoleira', rr(G.back * 0.9, oy + 0.04 * h, (G.front - G.back) * 0.92, 0.1 * h, 0.03 * h), b.cor, SOMBRA(b.cor), { tex: 'couro' });
  const s = G.costas ? -G.sR : G.sR; // do ombro direito ao quadril esquerdo
  const w = 0.11 * h;
  const d = `M${n(s * sw * 0.72)},${n(oy - 0.04 * h)} L${n(s * sw * 0.72 + s * w)},${n(oy + 0.04 * h)} L${n(-s * ww * 0.9 + s * w * 0.3)},${n(beltY)} L${n(-s * ww * 0.9 - s * w * 0.6)},${n(beltY - 0.08 * h)} Z`;
  return ctx.part('bandoleira', d, b.cor, SOMBRA(b.cor), { tex: 'couro',
    over: b.fivela ? ctx.part('bandoleira-fivela', rr(s * sw * 0.2 - 0.05 * h, oy + 0.3 * h, 0.1 * h, 0.12 * h, 2), b.fivela, SOMBRA(b.fivela), { lw: ctx.iw * 1.2 }) : '' });
}

// ------------------------------------------------------------------ cachecol
export function cachecol(ctx, C, A, G) {
  const c = C.roupa?.cachecol;
  if (!c) return '';
  const h = A.h, oy = G.oy;
  const anel = G.lado
    ? `M${n(-0.24 * h)},${n(oy - 0.2 * h)} C${n(-0.1 * h)},${n(oy - 0.3 * h)} ${n(0.24 * h)},${n(oy - 0.26 * h)} ${n(0.3 * h)},${n(oy - 0.12 * h)} C${n(0.32 * h)},${n(oy + 0.04 * h)} ${n(0.1 * h)},${n(oy + 0.12 * h)} ${n(-0.1 * h)},${n(oy + 0.08 * h)} C${n(-0.3 * h)},${n(oy + 0.02 * h)} ${n(-0.34 * h)},${n(oy - 0.12 * h)} ${n(-0.24 * h)},${n(oy - 0.2 * h)} Z`
    : `M${n(-0.36 * h)},${n(oy - 0.06 * h)} C${n(-0.32 * h)},${n(oy - 0.24 * h)} ${n(0.32 * h)},${n(oy - 0.24 * h)} ${n(0.36 * h)},${n(oy - 0.06 * h)} C${n(0.38 * h)},${n(oy + 0.12 * h)} ${n(0.2 * h)},${n(oy + 0.18 * h)} 0,${n(oy + 0.16 * h)} C${n(-0.2 * h)},${n(oy + 0.18 * h)} ${n(-0.38 * h)},${n(oy + 0.12 * h)} ${n(-0.36 * h)},${n(oy - 0.06 * h)} Z`;
  const s = G.lado ? 1 : G.costas ? G.sR : -G.sR;
  const x = G.lado ? -0.2 * h : s * 0.12 * h;
  const pontaY = oy + (c.ponta ?? 0.9) * h;
  const ponta = `M${n(x - 0.1 * h)},${n(oy + 0.06 * h)} L${n(x + 0.1 * h)},${n(oy + 0.06 * h)} L${n(x + 0.16 * h)},${n(pontaY)} ${barra(x - 0.06 * h, x + 0.16 * h, pontaY, { rasgada: c.barra === 'rasgada', prim: ctx.prim, seed: 41 })} Z`;
  return ctx.part('cachecol-ponta', ponta, c.cor, SOMBRA(c.cor), { tex: 'tecido' })
    + ctx.part('cachecol', anel, c.cor, SOMBRA(c.cor), { tex: 'tecido', inner: ctx.stroke(G.lado ? `M${n(-0.2 * h)},${n(oy - 0.1 * h)} Q${n(0.05 * h)},${n(oy - 0.04 * h)} ${n(0.28 * h)},${n(oy - 0.1 * h)}` : `M${n(-0.32 * h)},${n(oy)} Q0,${n(oy + 0.08 * h)} ${n(0.32 * h)},${n(oy)}`, ctx.iw * 0.8, SOMBRA(c.cor)) });
}

// ------------------------------------------------------------------ gargantilha
export function gargantilha(ctx, C, A, G) {
  const a = (C.acessorios ?? []).find((x) => x.tipo === 'gargantilha');
  if (!a || G.costas) return '';
  const h = A.h, y = A.chinY + 0.08 * h;
  if (G.lado) return ctx.part('gargantilha', rr(-0.08 * h, y, 0.2 * h, 0.05 * h, 0.02 * h), a.cor ?? '#2a2024', SOMBRA(a.cor ?? '#2a2024'), { lw: ctx.iw });
  return ctx.part('gargantilha', rr(-0.12 * h, y, 0.24 * h, 0.05 * h, 0.02 * h), a.cor ?? '#2a2024', SOMBRA(a.cor ?? '#2a2024'), { lw: ctx.iw })
    + ctx.part('gargantilha-gema', ell(0, y + 0.07 * h, 0.035 * h), a.gema ?? '#9a5ac8', SOMBRA(a.gema ?? '#9a5ac8'), { lw: ctx.iw * 0.8, noRim: true });
}

// ------------------------------------------------------------------ correntes no cinto
export function correntes(ctx, C, A, G) {
  const a = (C.acessorios ?? []).find((x) => x.tipo === 'correntes');
  if (!a || G.lado) return '';
  const h = A.h, s = G.costas ? G.sR : -G.sR;
  const cor = a.cor ?? '#8d969c';
  let g = '';
  for (const [x0, x1, prof] of [[s * 0.05, s * 0.5, 0.22], [s * 0.15, s * 0.6, 0.34]]) {
    const pts = 9;
    for (let i = 0; i <= pts; i++) {
      const t = i / pts;
      const x = (x0 + (x1 - x0) * t) * G.ww * 1.4;
      const y = G.beltY + 0.05 * h + Math.sin(Math.PI * t) * prof * h;
      g += `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(0.03 * h)}" ry="${n(0.02 * h)}" fill="none" stroke="${cor}" stroke-width="${n(ctx.iw * 0.9)}"/>`;
    }
  }
  return `<g id="${ctx.id('correntes')}">${g}</g>`;
}

// ------------------------------------------------------------------ adornos (folhas, flores)
export function adornos(ctx, C, A, G) {
  let g = '';
  const h = A.h, { oy, sw } = G;
  for (const ad of C.adornos ?? []) {
    const pos = G.lado ? [[-0.2, 0.0], [0.1, 0.14], [-0.3, 0.2]] : [[-0.62, 0.02], [-0.42, 0.2], [0.5, 0.0], [0.68, 0.16], [-0.2, 0.26]];
    pos.forEach(([fx, fy], i) => {
      const x = fx * sw, y = oy + fy * h;
      if (ad.tipo === 'folhas') {
        const r = (i % 2 ? -35 : 25) * (fx < 0 ? 1 : -1);
        g += `<g transform="rotate(${r},${n(x)},${n(y)})">` + ctx.part(`folha-${i}`, `M${n(x)},${n(y - 0.16 * h)} C${n(x + 0.07 * h)},${n(y - 0.08 * h)} ${n(x + 0.06 * h)},${n(y + 0.08 * h)} ${n(x)},${n(y + 0.14 * h)} C${n(x - 0.06 * h)},${n(y + 0.08 * h)} ${n(x - 0.07 * h)},${n(y - 0.08 * h)} ${n(x)},${n(y - 0.16 * h)} Z`, ad.cor ?? '#6b8a4a', SOMBRA(ad.cor ?? '#6b8a4a'), { lw: ctx.iw, noRim: true, inner: ctx.stroke(`M${n(x)},${n(y - 0.12 * h)} L${n(x)},${n(y + 0.12 * h)}`, ctx.iw * 0.5, SOMBRA(ad.cor ?? '#6b8a4a')) }) + '</g>';
      } else if (ad.tipo === 'flores') {
        for (let k = 0; k < 4; k++) g += `<circle cx="${n(x + 0.03 * h)}" cy="${n(y - 0.05 * h - k * 0.045 * h)}" r="${n(0.025 * h)}" fill="${ad.cor ?? '#9a7ac8'}" stroke="${ctx.line}" stroke-width="${n(ctx.iw * 0.4)}"/>`;
      }
    });
  }
  return g ? `<g id="${ctx.id('adornos')}">${g}</g>` : '';
}

// ------------------------------------------------------------------ capuz levantado
export function capuzLevantado(ctx, C, A, vista) {
  const capa = C.roupa?.capa;
  if (!capa || capa.capuz !== 'levantado') return { tras: '', frente: '' };
  const h = A.h;
  const S = (d) => tpath(d, { sx: h, sy: h });
  const cor = capa.cor, sc = SOMBRA(capa.cor);
  const abertura = 'M0,-1.0 C0.3,-0.97 0.46,-0.7 0.45,-0.42 C0.44,-0.1 0.3,0.06 0,0.08 C-0.3,0.06 -0.44,-0.1 -0.45,-0.42 C-0.46,-0.7 -0.3,-0.97 0,-1.0 Z';
  const externo = 'M-0.66,0.3 C-0.74,-0.4 -0.6,-1.12 0,-1.24 C0.6,-1.12 0.74,-0.4 0.66,0.3 C0.4,0.4 -0.4,0.4 -0.66,0.3 Z';
  if (vista === 'frente') {
    return {
      tras: ctx.flat(S(abertura), mix(sc, '#000000', 0.45)),
      frente: ctx.part('capuz', S(externo) + ' ' + S(abertura), cor, sc, { tex: 'tecido', attrs: 'fill-rule="evenodd"',
        inner: ctx.stroke(S('M0,-1.0 C0.3,-0.97 0.46,-0.7 0.45,-0.42 C0.44,-0.1 0.3,0.06 0,0.08 C-0.3,0.06 -0.44,-0.1 -0.45,-0.42 C-0.46,-0.7 -0.3,-0.97 0,-1.0'), ctx.iw * 1.4, mix(sc, '#000000', 0.3)) + ctx.stroke(S('M0,-1.22 L0,-1.02'), ctx.iw, sc) }),
    };
  }
  if (vista === 'costas') return { tras: '', frente: ctx.part('capuz', S(externo), cor, sc, { tex: 'tecido', inner: ctx.stroke(S('M0,-1.2 C0.04,-0.8 0.02,-0.3 0,0.2'), ctx.iw, sc) }) };
  return {
    tras: '',
    frente: ctx.part('capuz', S('M0.4,-0.98 C0.1,-1.24 -0.52,-1.12 -0.66,-0.62 C-0.74,-0.2 -0.64,0.2 -0.44,0.38 L0.12,0.3 C0.1,0.1 0.18,-0.16 0.28,-0.46 C0.32,-0.66 0.4,-0.84 0.4,-0.98 Z'), cor, sc, { tex: 'tecido',
      inner: ctx.stroke(S('M0.36,-0.96 C0.26,-0.7 0.2,-0.4 0.14,-0.1'), ctx.iw * 1.2, mix(sc, '#000000', 0.3)) }),
  };
}

export { SOMBRA };
