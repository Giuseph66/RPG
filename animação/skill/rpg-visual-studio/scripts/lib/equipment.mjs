// Biblioteca de equipamentos independentes. Cada item é desenhado em coordenadas
// locais: ponto de pega em (0,0), eixo principal apontando para cima (-y).
// Tamanhos em cm, convertidos para px com a escala do personagem.
import { PX_POR_CM, rr, ell, poly, mix, n, tpath } from './util.mjs';

const S = (d, k) => tpath(d, { sx: k, sy: k });
const sombra = (c) => mix(c, '#1a1424', 0.28);

function brilhoEncantado(ctx, item, L, w) {
  if (item.estado !== 'encantado') return '';
  const cor = item.paleta?.magia ?? '#9fd8ff';
  const gid = ctx.id(`${item.id}-aura`);
  ctx.def(`<radialGradient id="${gid}-g"><stop offset="0" stop-color="${cor}" stop-opacity=".55"/><stop offset="1" stop-color="${cor}" stop-opacity="0"/></radialGradient>`);
  return `<ellipse id="${gid}" cx="0" cy="${n(-L * 0.5)}" rx="${n(w * 1.6 + 10)}" ry="${n(L * 0.62)}" fill="url(#${gid}-g)" style="mix-blend-mode:screen"/>`;
}

function runas(ctx, item, x, y0, y1) {
  if (item.estado !== 'encantado' || ctx.det < 1) return '';
  const cor = item.paleta?.magia ?? '#9fd8ff';
  let g = '';
  const k = 4;
  for (let i = 0; i < k; i++) {
    const y = y0 + ((y1 - y0) * (i + 0.5)) / k;
    g += `<path d="M${n(x - 2)},${n(y - 3)} L${n(x + 2)},${n(y)} L${n(x - 2)},${n(y + 3)}" fill="none" stroke="${cor}" stroke-width="1.4" stroke-linecap="round"/>`;
  }
  return g;
}

const DESENHO = {
  cajado(ctx, item, k) {
    const L = (item.dimensoes?.comprimentoCm ?? 170) * k;
    const top = -L * 0.66, bot = L * 0.34;
    const w = Math.max(7, L * 0.022);
    const p = item.paleta;
    const quebrado = item.estado === 'quebrado';
    const t = quebrado ? top * 0.55 : top;
    let g = brilhoEncantado(ctx, item, -t, w);
    const haste = ctx.prim
      ? rr(-w / 2, t, w, bot - t, w / 2)
      : `M${n(-w * 0.45)},${n(t)} C${n(-w * 0.62)},${n(t + (bot - t) * 0.3)} ${n(-w * 0.38)},${n(t + (bot - t) * 0.6)} ${n(-w * 0.45)},${n(bot)} L${n(w * 0.45)},${n(bot)} C${n(w * 0.38)},${n(t + (bot - t) * 0.6)} ${n(w * 0.62)},${n(t + (bot - t) * 0.3)} ${n(w * 0.45)},${n(t)} Z`;
    g += ctx.part(`${item.id}-haste`, haste, p.base, p.sombra ?? sombra(p.base), { tex: 'madeira', lw: ctx.lw * 0.9,
      inner: ctx.det >= 2 ? ctx.stroke(`M0,${n(t + 30)} C1,${n(t + 90)} -1,${n(t + 160)} 0,${n(t + 230)} M1,${n(bot - 140)} C2,${n(bot - 90)} 0,${n(bot - 50)} 1,${n(bot - 10)}`, 1.1, p.sombra ?? sombra(p.base)) + runas(ctx, item, 0, t + 20, t + 120) : runas(ctx, item, 0, t + 20, t + 120) });
    if (quebrado) {
      g += ctx.flat(`M${n(-w * 0.5)},${n(t)} L${n(-w * 0.1)},${n(t - w)} L${n(w * 0.15)},${n(t - w * 0.3)} L${n(w * 0.5)},${n(t - w * 1.2)} L${n(w * 0.5)},${n(t + 2)} Z`, p.sombra ?? sombra(p.base), `stroke="${ctx.line}" stroke-width="${n(ctx.iw)}" stroke-linejoin="round"`);
      return g;
    }
    const kw = w * 1.15;
    if (p.espiral) {
      let d = '';
      for (let y = t + kw * 2; y < bot - 20; y += w * 2.6) d += `M${n(-w * 0.55)},${n(y)} L${n(w * 0.55)},${n(y + w * 1.3)} `;
      g += ctx.stroke(d, ctx.iw * 1.4, p.espiral);
    }
    if (p.topo === 'lua') {
      const R = w * 2.6, cy = t - R * 0.9;
      const ouro = p.espiral ?? '#c9a24a';
      g += ctx.part(`${item.id}-lua`, `M${n(-R)},${n(cy - R * 0.3)} C${n(-R * 1.1)},${n(cy + R * 0.9)} ${n(R * 1.1)},${n(cy + R * 0.9)} ${n(R)},${n(cy - R * 0.3)} C${n(R * 0.7)},${n(cy + R * 0.45)} ${n(-R * 0.7)},${n(cy + R * 0.45)} ${n(-R)},${n(cy - R * 0.3)} Z`, ouro, sombra(ouro), { tex: 'metal', lw: ctx.iw * 1.3 });
      g += ctx.part(`${item.id}-orbe`, ell(0, cy - R * 0.05, R * 0.55), p.gema ?? '#3a66d0', sombra(p.gema ?? '#3a66d0'), { lw: ctx.iw * 1.3, noRim: true,
        inner: `<circle cx="${n(-R * 0.18)}" cy="${n(cy - R * 0.25)}" r="${n(R * 0.14)}" fill="#fff" opacity=".8"/>` });
      g += ctx.part(`${item.id}-ponta`, `M0,${n(cy - R * 1.6)} L${n(R * 0.14)},${n(cy - R * 0.62)} L${n(-R * 0.14)},${n(cy - R * 0.62)} Z`, ouro, sombra(ouro), { lw: ctx.iw });
      g += ctx.part(`${item.id}-colar`, rr(-w * 0.9, t - w * 0.4, w * 1.8, w * 1.4, 2), ouro, sombra(ouro), { lw: ctx.iw * 1.2 });
      for (const sx2 of [-1, 1]) g += ctx.part(`${item.id}-pingente-${sx2 < 0 ? 'a' : 'b'}`, `M${n(sx2 * R * 0.95)},${n(cy - R * 0.1)} L${n(sx2 * R * 1.08)},${n(cy + R * 0.35)} L${n(sx2 * R * 0.95)},${n(cy + R * 0.75)} L${n(sx2 * R * 0.82)},${n(cy + R * 0.35)} Z`, p.gema ?? '#3a66d0', sombra(p.gema ?? '#3a66d0'), { lw: ctx.iw * 0.8, noRim: true });
      return g;
    }
    const no = ctx.prim ? ell(0, t - kw * 0.6, kw, kw * 1.05)
      : `M${n(-kw)},${n(t)} C${n(-kw * 1.4)},${n(t - kw * 1.4)} ${n(-kw * 0.5)},${n(t - kw * 2.8)} ${n(kw * 0.2)},${n(t - kw * 2.4)} C${n(kw * 1.2)},${n(t - kw * 2.0)} ${n(kw * 1.3)},${n(t - kw * 0.6)} ${n(kw * 0.7)},${n(t + kw * 0.2)} C${n(kw * 0.3)},${n(t + kw * 0.5)} ${n(-kw * 0.6)},${n(t + kw * 0.5)} ${n(-kw)},${n(t)} Z`;
    g += ctx.part(`${item.id}-no`, no, p.base, p.sombra ?? sombra(p.base), { tex: 'madeira' });
    if (p.amarra) {
      const y = t + kw * 1.6;
      g += ctx.part(`${item.id}-amarra`, rr(-w * 0.75, y, w * 1.5, kw * 1.4, 2), p.amarra, sombra(p.amarra), { lw: ctx.iw * 1.4,
        inner: ctx.stroke(`M${n(-w * 0.75)},${n(y + kw * 0.5)} L${n(w * 0.75)},${n(y + kw * 0.5)} M${n(-w * 0.75)},${n(y + kw * 0.95)} L${n(w * 0.75)},${n(y + kw * 0.95)}`, 1, sombra(p.amarra)) });
    }
    if (p.gema) g += ctx.part(`${item.id}-gema`, ell(0, t - kw * 1.2, kw * 0.45), p.gema, sombra(p.gema), { lw: ctx.iw * 1.2, noRim: true, inner: `<circle cx="${n(-kw * 0.15)}" cy="${n(t - kw * 1.35)}" r="${n(kw * 0.12)}" fill="#fff" opacity=".8"/>` });
    return g;
  },

  espada(ctx, item, k) {
    const L = (item.dimensoes?.comprimentoCm ?? 95) * k;
    const p = item.paleta;
    const cabo = L * 0.2, lam = L * 0.8 * (item.estado === 'quebrado' ? 0.45 : 1);
    const bw = Math.max(8, L * 0.075);
    let g = brilhoEncantado(ctx, item, lam, bw);
    g += ctx.part(`${item.id}-cabo`, rr(-bw * 0.32, -cabo * 0.15, bw * 0.64, cabo, 3), p.cabo ?? '#4b3324', sombra(p.cabo ?? '#4b3324'), { tex: 'couro', lw: ctx.iw * 1.5 });
    g += ctx.part(`${item.id}-pomo`, ell(0, cabo * 0.9, bw * 0.42), p.guarda ?? '#c79a45', sombra(p.guarda ?? '#c79a45'), { lw: ctx.iw * 1.4 });
    const tip = item.estado === 'quebrado'
      ? `M${n(-bw / 2)},${n(-cabo * 0.2)} L${n(-bw / 2)},${n(-lam)} L${n(-bw * 0.1)},${n(-lam - bw * 0.4)} L${n(bw * 0.15)},${n(-lam + bw * 0.1)} L${n(bw / 2)},${n(-lam - bw * 0.2)} L${n(bw / 2)},${n(-cabo * 0.2)} Z`
      : `M${n(-bw / 2)},${n(-cabo * 0.2)} L${n(-bw / 2)},${n(-lam + bw)} L0,${n(-lam)} L${n(bw / 2)},${n(-lam + bw)} L${n(bw / 2)},${n(-cabo * 0.2)} Z`;
    g += ctx.part(`${item.id}-lamina`, tip, p.base, p.sombra ?? sombra(p.base), { tex: 'metal',
      inner: ctx.stroke(`M0,${n(-cabo * 0.3)} L0,${n(-lam + bw * 1.4)}`, ctx.iw * 0.7, p.sombra ?? sombra(p.base)) + (ctx.det >= 2 ? ctx.stroke(`M${n(-bw * 0.28)},${n(-cabo * 0.5)} L${n(-bw * 0.28)},${n(-lam * 0.7)}`, 1.6, '#ffffff', 'opacity=".55"') : '') + runas(ctx, item, bw * 0.22, -lam * 0.7, -cabo * 0.6)
        + (item.estado === 'desgastado' ? ctx.flat(`M${n(bw / 2)},${n(-lam * 0.5)} l-3,3 l3,3 Z`, '#2b211c') : '') });
    g += ctx.part(`${item.id}-guarda`, rr(-bw * 1.4, -cabo * 0.28, bw * 2.8, bw * 0.5, bw * 0.2), p.guarda ?? '#c79a45', sombra(p.guarda ?? '#c79a45'), { lw: ctx.iw * 1.4 });
    return g;
  },

  varinha(ctx, item, k) {
    const L = (item.dimensoes?.comprimentoCm ?? 36) * k;
    const p = item.paleta;
    const w = Math.max(4, L * 0.05);
    let g = ctx.part(`${item.id}-haste`, `M${n(-w * 0.5)},${n(L * 0.25)} L${n(-w * 0.35)},${n(-L * 0.7)} L${n(w * 0.35)},${n(-L * 0.7)} L${n(w * 0.5)},${n(L * 0.25)} Z`, p.base, p.sombra ?? sombra(p.base), { tex: 'madeira', lw: ctx.iw * 1.3,
      inner: ctx.stroke(`M${n(-w * 0.5)},${n(-L * 0.2)} L${n(w * 0.5)},${n(-L * 0.1)} M${n(-w * 0.5)},${n(-L * 0.4)} L${n(w * 0.5)},${n(-L * 0.3)}`, ctx.iw * 0.6, sombra(p.base)) });
    const c = p.cristal ?? '#9a5ac8', cr = w * 1.4;
    g += ctx.part(`${item.id}-cristal`, `M0,${n(-L * 0.7 - cr * 2.6)} L${n(cr)},${n(-L * 0.7 - cr * 1.0)} L0,${n(-L * 0.7 + cr * 0.3)} L${n(-cr)},${n(-L * 0.7 - cr * 1.0)} Z`, c, sombra(c), { lw: ctx.iw * 1.2, noRim: true,
      inner: `<path d="M0,${n(-L * 0.7 - cr * 2.4)} L${n(cr * 0.4)},${n(-L * 0.7 - cr * 1.0)} L0,${n(-L * 0.7 - cr * 0.6)} Z" fill="#fff" opacity=".55"/>` });
    return g;
  },

  aljava(ctx, item, k) {
    const H = (item.dimensoes?.alturaCm ?? 60) * k, W = H * 0.24;
    const p = item.paleta;
    let g = '';
    for (let i = 0; i < 5; i++) {
      const x = -W * 0.32 + i * W * 0.16, y = -H / 2 - H * (0.12 + (i % 2) * 0.06);
      g += ctx.stroke(`M${n(x)},${n(-H / 2 + 4)} L${n(x)},${n(y)}`, ctx.iw * 0.9, p.flecha ?? '#6c4d32');
      g += ctx.part(`${item.id}-pena-${i}`, `M${n(x)},${n(y)} L${n(x + W * 0.1)},${n(y + H * 0.08)} L${n(x)},${n(y + H * 0.05)} L${n(x - W * 0.1)},${n(y + H * 0.08)} Z`, p.pena ?? '#3e3a36', sombra(p.pena ?? '#3e3a36'), { lw: ctx.iw * 0.7, noRim: true });
    }
    g += ctx.part(`${item.id}-corpo`, rr(-W / 2, -H / 2, W, H, W * 0.3), p.base, p.sombra ?? sombra(p.base), { tex: 'couro',
      inner: ctx.stroke(`M${n(-W / 2)},${n(-H * 0.32)} L${n(W / 2)},${n(-H * 0.32)} M${n(-W / 2)},${n(H * 0.3)} L${n(W / 2)},${n(H * 0.3)}`, ctx.iw * 0.9, sombra(p.base)) });
    return g;
  },

  rolo(ctx, item, k) {
    const H = (item.dimensoes?.alturaCm ?? 45) * k, W = (item.dimensoes?.diametroCm ?? 18) * k;
    const p = item.paleta;
    let g = ctx.part(`${item.id}-corpo`, rr(-W / 2, -H / 2, W, H, W / 2), p.base, p.sombra ?? sombra(p.base), { tex: 'tecido',
      inner: ctx.stroke(`M${n(-W / 2)},${n(-H * 0.15)} Q0,${n(-H * 0.1)} ${n(W / 2)},${n(-H * 0.15)} M${n(-W / 2)},${n(H * 0.2)} Q0,${n(H * 0.25)} ${n(W / 2)},${n(H * 0.2)}`, ctx.iw * 1.6, p.tira ?? '#3a2a20') });
    g += ctx.part(`${item.id}-topo`, ell(0, -H / 2 + W * 0.3, W * 0.46, W * 0.3), mix(p.base, '#ffffff', 0.1), p.sombra ?? sombra(p.base), { lw: ctx.iw * 1.1,
      inner: ctx.stroke(`M0,${n(-H / 2 + W * 0.3)} m${n(-W * 0.2)},0 a${n(W * 0.2)},${n(W * 0.13)} 0 1 0 ${n(W * 0.4)},0`, ctx.iw * 0.7, sombra(p.base)) });
    return g;
  },

  adaga(ctx, item, k) {
    return DESENHO.espada(ctx, { ...item, dimensoes: { comprimentoCm: item.dimensoes?.comprimentoCm ?? 38 } }, k);
  },

  foice(ctx, item, k) {
    // foice curta: cabo reto e lâmina em meia-lua voltada para +x
    const L = (item.dimensoes?.comprimentoCm ?? 48) * k;
    const p = item.paleta, w = Math.max(6, L * 0.075), r = L * 0.36, y = -L * 0.34;
    let g = ctx.part(`${item.id}-cabo`, rr(-w / 2, y - w * 0.4, w, L * 0.56, w * 0.3), p.cabo ?? '#4b3324', sombra(p.cabo ?? '#4b3324'), { tex: 'madeira', lw: ctx.iw * 1.5 });
    g += ctx.part(`${item.id}-lamina`, `M${n(-w * 0.6)},${n(y)} C${n(-w * 0.8)},${n(y - r * 0.9)} ${n(r * 0.5)},${n(y - r * 1.65)} ${n(r * 1.35)},${n(y - r * 0.55)} C${n(r * 0.75)},${n(y - r * 1.05)} ${n(r * 0.2)},${n(y - r * 0.9)} ${n(w * 0.6)},${n(y)} Z`, p.base, sombra(p.base), { tex: 'metal', lw: ctx.lw * 0.8 });
    return g;
  },

  machado(ctx, item, k) {
    const L = (item.dimensoes?.comprimentoCm ?? 80) * k;
    const p = item.paleta;
    const w = Math.max(7, L * 0.05);
    const top = -L * 0.72, bot = L * 0.28;
    let g = ctx.part(`${item.id}-cabo`, rr(-w / 2, top, w, bot - top, w / 2), p.cabo ?? '#7a5634', sombra(p.cabo ?? '#7a5634'), { tex: 'madeira', lw: ctx.lw * 0.9 });
    const hw = L * 0.34, hy = top + L * 0.04;
    const lamina = ctx.prim ? `M${n(w / 2)},${n(hy)} L${n(hw)},${n(hy - hw * 0.4)} L${n(hw)},${n(hy + hw * 0.55)} L${n(w / 2)},${n(hy + hw * 0.25)} Z`
      : `M${n(w / 2)},${n(hy)} C${n(hw * 0.5)},${n(hy - hw * 0.05)} ${n(hw * 0.8)},${n(hy - hw * 0.3)} ${n(hw * 0.95)},${n(hy - hw * 0.45)} C${n(hw * 1.12)},${n(hy - hw * 0.1)} ${n(hw * 1.12)},${n(hy + hw * 0.45)} ${n(hw * 0.95)},${n(hy + hw * 0.65)} C${n(hw * 0.75)},${n(hy + hw * 0.45)} ${n(hw * 0.5)},${n(hy + hw * 0.32)} ${n(w / 2)},${n(hy + hw * 0.3)} Z`;
    g += ctx.part(`${item.id}-lamina`, lamina, p.base, p.sombra ?? sombra(p.base), { tex: 'metal', inner: ctx.det >= 2 ? ctx.stroke(`M${n(hw * 0.9)},${n(hy - hw * 0.3)} C${n(hw * 1.02)},${n(hy)} ${n(hw * 1.02)},${n(hy + hw * 0.3)} ${n(hw * 0.9)},${n(hy + hw * 0.52)}`, 1.6, '#fff', 'opacity=".5"') : '' });
    return g;
  },

  martelo(ctx, item, k) {
    const L = (item.dimensoes?.comprimentoCm ?? 75) * k;
    const p = item.paleta;
    const w = Math.max(7, L * 0.05);
    const top = -L * 0.72, bot = L * 0.28;
    let g = ctx.part(`${item.id}-cabo`, rr(-w / 2, top, w, bot - top, w / 2), p.cabo ?? '#7a5634', sombra(p.cabo ?? '#7a5634'), { tex: 'madeira', lw: ctx.lw * 0.9 });
    g += ctx.part(`${item.id}-cabeca`, rr(-L * 0.2, top - L * 0.06, L * 0.4, L * 0.2, 4), p.base, p.sombra ?? sombra(p.base), { tex: 'metal' });
    return g;
  },

  lanca(ctx, item, k) {
    const L = (item.dimensoes?.comprimentoCm ?? 200) * k;
    const p = item.paleta;
    const w = Math.max(6, L * 0.02);
    const top = -L * 0.7, bot = L * 0.3;
    let g = ctx.part(`${item.id}-haste`, rr(-w / 2, top, w, bot - top, w / 2), p.cabo ?? '#7a5634', sombra(p.cabo ?? '#7a5634'), { tex: 'madeira', lw: ctx.lw * 0.9 });
    g += ctx.part(`${item.id}-ponta`, `M0,${n(top - L * 0.12)} L${n(w * 1.6)},${n(top + L * 0.02)} L0,${n(top + L * 0.035)} L${n(-w * 1.6)},${n(top + L * 0.02)} Z`, p.base, p.sombra ?? sombra(p.base), { tex: 'metal' });
    return g;
  },

  arco(ctx, item, k) {
    // a pega fica na madeira (x = 0); a corda corre atrás, deslocada para -x
    const L = (item.dimensoes?.comprimentoCm ?? 150) * k;
    const p = item.paleta;
    const b = L * 0.14;
    const off = -b * 0.42;
    const puxada = (item.puxadaCm ?? 0) * k;
    let g = `<g transform="translate(${n(off)},0)">`;
    if (puxada > 0) {
      const ax = -puxada;
      g += ctx.stroke(`M0,${n(-L / 2)} L${n(ax)},0 L0,${n(L / 2)}`, 1.6, p.corda ?? '#e8dcc0');
      g += ctx.stroke(`M${n(ax)},0 L${n(b * 1.6)},0`, ctx.iw * 1.2, p.flecha ?? '#6c4d32');
      g += ctx.part(`${item.id}-ponta-flecha`, `M${n(b * 1.6)},${n(-b * 0.12)} L${n(b * 1.95)},0 L${n(b * 1.6)},${n(b * 0.12)} Z`, '#9aa3a8', sombra('#9aa3a8'), { lw: ctx.iw, noRim: true });
      g += ctx.part(`${item.id}-pena-flecha`, `M${n(ax)},0 L${n(ax + b * 0.35)},${n(-b * 0.12)} L${n(ax + b * 0.3)},0 L${n(ax + b * 0.35)},${n(b * 0.12)} Z`, p.pena ?? '#3a3632', sombra(p.pena ?? '#3a3632'), { lw: ctx.iw * 0.8, noRim: true });
    } else g += ctx.stroke(`M0,${n(-L / 2)} L0,${n(L / 2)}`, 1.6, p.corda ?? '#e8dcc0');
    const d = `M0,${n(-L / 2)} C${n(b * 1.5)},${n(-L * 0.3)} ${n(b)},${n(-L * 0.05)} ${n(b * 0.55)},0 C${n(b)},${n(L * 0.05)} ${n(b * 1.5)},${n(L * 0.3)} 0,${n(L / 2)} C${n(b * 1.2)},${n(L * 0.3)} ${n(b * 0.7)},${n(L * 0.05)} ${n(b * 0.3)},0 C${n(b * 0.7)},${n(-L * 0.05)} ${n(b * 1.2)},${n(-L * 0.3)} 0,${n(-L / 2)} Z`;
    g += ctx.part(`${item.id}-corpo`, d, p.base, p.sombra ?? sombra(p.base), { tex: 'madeira', lw: ctx.lw * 0.85 });
    g += ctx.part(`${item.id}-empunhadura`, rr(b * 0.24, -L * 0.06, b * 0.42, L * 0.12, 3), p.empunhadura ?? '#3a2a20', sombra(p.empunhadura ?? '#3a2a20'), { lw: ctx.iw * 1.1 });
    return g + '</g>';
  },

  escudo(ctx, item, k) {
    const D = (item.dimensoes?.diametroCm ?? 60) * k;
    const p = item.paleta;
    const r = D / 2;
    let g = ctx.part(`${item.id}-disco`, ell(0, 0, r), p.base, p.sombra ?? sombra(p.base), { tex: p.material === 'metal' ? 'metal' : 'madeira',
      inner: (ctx.det >= 1 && p.material !== 'metal' ? ctx.stroke(`M${n(-r * 0.35)},${n(-r)} L${n(-r * 0.35)},${n(r)} M${n(r * 0.35)},${n(-r)} L${n(r * 0.35)},${n(r)}`, ctx.iw * 0.8, p.sombra ?? sombra(p.base)) : '')
        + `<circle r="${n(r - 5)}" fill="none" stroke="${p.aro ?? '#8d969c'}" stroke-width="${n(Math.max(4, r * 0.1))}"/>` });
    g += ctx.part(`${item.id}-umbo`, ell(0, 0, r * 0.24), p.aro ?? '#8d969c', sombra(p.aro ?? '#8d969c'), { lw: ctx.iw * 1.3 });
    if (item.estado === 'quebrado') g += ctx.flat(`M${n(r * 0.3)},${n(-r)} L${n(r * 0.1)},${n(-r * 0.4)} L${n(r * 0.4)},${n(-r * 0.1)} L${n(r)},${n(-r * 0.2)} L${n(r)},${n(-r)} Z`, '#1b1620', 'opacity=".85"');
    return g;
  },

  livro(ctx, item, k) {
    const W = (item.dimensoes?.larguraCm ?? 22) * k, H = (item.dimensoes?.alturaCm ?? 28) * k;
    const p = item.paleta;
    let g = ctx.part(`${item.id}-capa`, rr(-W / 2, -H * 0.6, W, H, 3), p.base, p.sombra ?? sombra(p.base), { tex: 'couro',
      inner: ctx.stroke(`M${n(-W / 2 + 4)},${n(-H * 0.6)} L${n(-W / 2 + 4)},${n(H * 0.4)}`, ctx.iw, p.sombra ?? sombra(p.base)) });
    if (p.detalhe) g += ctx.part(`${item.id}-selo`, ell(W * 0.08, -H * 0.1, W * 0.18), p.detalhe, sombra(p.detalhe), { lw: ctx.iw * 1.2 });
    return g;
  },

  grimorio(ctx, item, k) { return DESENHO.livro(ctx, item, k); },

  pocao(ctx, item, k) {
    const H = (item.dimensoes?.alturaCm ?? 16) * k;
    const p = item.paleta;
    let g = ctx.part(`${item.id}-frasco`, `M${n(-H * 0.12)},${n(-H * 0.85)} L${n(H * 0.12)},${n(-H * 0.85)} L${n(H * 0.12)},${n(-H * 0.55)} C${n(H * 0.4)},${n(-H * 0.45)} ${n(H * 0.4)},0 0,0 C${n(-H * 0.4)},0 ${n(-H * 0.4)},${n(-H * 0.45)} ${n(-H * 0.12)},${n(-H * 0.55)} Z`, p.liquido ?? '#c44a5a', sombra(p.liquido ?? '#c44a5a'), { lw: ctx.iw * 1.4,
      inner: `<ellipse cx="${n(-H * 0.12)}" cy="${n(-H * 0.32)}" rx="${n(H * 0.05)}" ry="${n(H * 0.1)}" fill="#fff" opacity=".6"/>` });
    g += ctx.part(`${item.id}-rolha`, rr(-H * 0.09, -H, H * 0.18, H * 0.17, 2), p.base ?? '#8c6643', sombra(p.base ?? '#8c6643'), { lw: ctx.iw * 1.2 });
    return g;
  },

  bolsa(ctx, item, k) {
    const W = (item.dimensoes?.larguraCm ?? 11) * k, H = (item.dimensoes?.alturaCm ?? 12) * k;
    const p = item.paleta;
    const corpo = ctx.prim ? rr(-W / 2, 0, W, H, 4) : `M${n(-W / 2)},${n(H * 0.05)} L${n(W / 2)},${n(H * 0.05)} L${n(W / 2 + 1)},${n(H * 0.72)} C${n(W / 2 + 1)},${n(H)} ${n(W * 0.3)},${n(H)} ${n(W * 0.18)},${n(H)} L${n(-W * 0.18)},${n(H)} C${n(-W * 0.3)},${n(H)} ${n(-W / 2 - 1)},${n(H)} ${n(-W / 2 - 1)},${n(H * 0.72)} Z`;
    let g = ctx.part(`${item.id}-corpo`, corpo, p.base, p.sombra ?? sombra(p.base), { tex: 'couro' });
    const aba = ctx.prim ? rr(-W / 2 - 2, -2, W + 4, H * 0.42, 3) : `M${n(-W / 2 - 2)},${n(-2)} L${n(W / 2 + 2)},${n(-2)} L${n(W / 2 + 2)},${n(H * 0.3)} C${n(W / 2 + 2)},${n(H * 0.52)} ${n(W * 0.25)},${n(H * 0.6)} 0,${n(H * 0.6)} C${n(-W * 0.25)},${n(H * 0.6)} ${n(-W / 2 - 2)},${n(H * 0.52)} ${n(-W / 2 - 2)},${n(H * 0.3)} Z`;
    g += ctx.part(`${item.id}-aba`, aba, mix(p.base, '#ffffff', 0.07), p.sombra ?? sombra(p.base), { tex: 'couro',
      over: `<circle cx="0" cy="${n(ctx.prim ? H * 0.28 : H * 0.46)}" r="${n(Math.max(2, W * 0.09))}" fill="${p.detalhe ?? '#c79a45'}" stroke="${ctx.line}" stroke-width="1.2"/>` + ctx.stitch(`M${n(-W / 2 + 1)},${n(2)} L${n(W / 2 - 1)},${n(2)}`) });
    return g;
  },

  lanterna(ctx, item, k) {
    const H = (item.dimensoes?.alturaCm ?? 13) * k;
    const W = H * 0.62;
    const p = item.paleta;
    const met = p.base ?? '#c79a45';
    let g = ctx.stroke(`M0,0 L0,${n(H * 0.25)}`, ctx.iw * 1.2);
    g += ctx.part(`${item.id}-topo`, ctx.prim ? rr(-W * 0.55, H * 0.25, W * 1.1, H * 0.2, 2) : `M${n(-W * 0.35)},${n(H * 0.25)} L${n(W * 0.35)},${n(H * 0.25)} L${n(W * 0.55)},${n(H * 0.45)} L${n(-W * 0.55)},${n(H * 0.45)} Z`, met, sombra(met), { lw: ctx.iw * 1.4 });
    g += ctx.part(`${item.id}-vidro`, rr(-W * 0.45, H * 0.44, W * 0.9, H * 0.62, 3), p.luz ?? '#f2d27e', mix(p.luz ?? '#f2d27e', sombra(met), 0.45), { lw: ctx.iw * 1.4, noRim: true,
      inner: ctx.stroke(`M0,${n(H * 0.46)} L0,${n(H * 1.04)}`, ctx.iw, sombra(met)) + (ctx.det >= 2 ? ctx.stroke(`M${n(-W * 0.25)},${n(H * 0.52)} L${n(-W * 0.25)},${n(H * 0.86)}`, 1.4, '#fff8de', 'opacity=".9"') : '') });
    g += ctx.part(`${item.id}-base`, rr(-W * 0.55, H * 1.04, W * 1.1, H * 0.16, 2), met, sombra(met), { lw: ctx.iw * 1.4 });
    return g;
  },

  mochila(ctx, item, k) {
    const W = (item.dimensoes?.larguraCm ?? 34) * k, H = (item.dimensoes?.alturaCm ?? 42) * k;
    const p = item.paleta;
    let g = ctx.part(`${item.id}-corpo`, rr(-W / 2, -H / 2, W, H, W * 0.18), p.base, p.sombra ?? sombra(p.base), { tex: 'tecido' });
    g += ctx.part(`${item.id}-aba`, rr(-W / 2 - 2, -H / 2 - 2, W + 4, H * 0.38, W * 0.16), mix(p.base, '#ffffff', 0.06), p.sombra ?? sombra(p.base), { tex: 'couro' });
    if (p.rolo) g += ctx.part(`${item.id}-rolo`, rr(-W * 0.62, -H / 2 - H * 0.22, W * 1.24, H * 0.2, H * 0.1), p.rolo, sombra(p.rolo), { tex: 'tecido' });
    return g;
  },

  amuleto(ctx, item, k) {
    const D = (item.dimensoes?.diametroCm ?? 5) * k;
    const p = item.paleta;
    return ctx.part(`${item.id}-pingente`, ell(0, D * 0.6, D / 2), p.base ?? '#c79a45', sombra(p.base ?? '#c79a45'), { lw: ctx.iw * 1.2,
      inner: p.gema ? `<circle cx="0" cy="${n(D * 0.6)}" r="${n(D * 0.22)}" fill="${p.gema}"/>` : '' });
  },
};

export const CATEGORIAS = Object.keys(DESENHO);

/** Desenha um item em coordenadas locais. escala = escala do personagem (px/cm relativo). */
export function desenharItem(ctx, item, escala = 1, extra = {}) {
  if (extra.puxadaCm !== undefined) item = { ...item, puxadaCm: extra.puxadaCm };
  const fn = DESENHO[item.categoria];
  if (!fn) throw new Error(`categoria de equipamento não implementada: ${item.categoria}`);
  const k = PX_POR_CM * escala * (item.escala ?? 1);
  const est = item.estado === 'desgastado' ? `<g style="filter:saturate(0.75) brightness(0.92)">` : '<g>';
  return `<g id="${ctx.id('item-' + item.id)}" data-item="${item.id}" data-categoria="${item.categoria}" data-estado="${item.estado ?? 'novo'}">${est}${fn(ctx, item, k)}</g></g>`;
}
