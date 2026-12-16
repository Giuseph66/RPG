// Aranha comum (marrom doméstica): abdômen redondo e claro, cefalotórax suave, pelinhos, olhinhos extras.
export default {
  abdomen({ ctx, pal, geo, u }) {
    const { abdX, abdW, abdH, cyBody } = geo;
    const { n, SOMBRA } = u;
    const L = abdW / 0.46;
    const cx = abdX - L * 0.04, cy = cyBody - L * 0.02;
    const rx = abdW * 1.08, ry = abdH * 1.25;
    const d = `M${n(cx + rx)},${n(cy)} C${n(cx + rx)},${n(cy - ry * 1.15)} ${n(cx - rx * 0.95)},${n(cy - ry * 1.3)} ${n(cx - rx)},${n(cy - ry * 0.1)} C${n(cx - rx * 1.02)},${n(cy + ry * 1.0)} ${n(cx + rx * 0.9)},${n(cy + ry * 1.05)} ${n(cx + rx)},${n(cy)} Z`;
    const mk = pal.faixas;
    let inner = '';
    // chevrons claros e pintinhas no dorso
    for (let i = 0; i < 3; i++) {
      const x = cx + rx * (0.35 - i * 0.38), y = cy - ry * (0.75 - i * 0.05);
      inner += ctx.stroke(`M${n(x + rx * 0.14)},${n(y - ry * 0.18)} L${n(x)},${n(y + ry * 0.1)} L${n(x - rx * 0.14)},${n(y - ry * 0.18)}`, L * 0.022, mix_(mk, pal.corpo, 0.35, u));
    }
    inner += ctx.stroke(`M${n(cx - rx * 0.7)},${n(cy + ry * 0.55)} Q${n(cx)},${n(cy + ry * 0.85)} ${n(cx + rx * 0.7)},${n(cy + ry * 0.5)}`, ctx.iw, SOMBRA(pal.corpo));
    return ctx.part('abdomen', d, pal.corpo, SOMBRA(pal.corpo), { tex: 'cabelo', inner });
  },
  cefalotorax({ ctx, pal, geo, u }) {
    const { cefX, cw, ch, cyBody } = geo;
    const { n, SOMBRA } = u;
    const c = pal.cefalotorax ?? pal.corpo;
    const d = `M${n(cefX - cw)},${n(cyBody + ch * 0.1)} C${n(cefX - cw * 1.05)},${n(cyBody - ch * 1.0)} ${n(cefX - cw * 0.2)},${n(cyBody - ch * 1.45)} ${n(cefX + cw * 0.55)},${n(cyBody - ch * 1.1)} C${n(cefX + cw * 1.05)},${n(cyBody - ch * 0.85)} ${n(cefX + cw * 1.15)},${n(cyBody + ch * 0.1)} ${n(cefX + cw * 0.95)},${n(cyBody + ch * 0.55)} C${n(cefX + cw * 0.5)},${n(cyBody + ch * 0.95)} ${n(cefX - cw * 0.7)},${n(cyBody + ch * 0.9)} ${n(cefX - cw)},${n(cyBody + ch * 0.1)} Z`;
    const inner = ctx.stroke(`M${n(cefX - cw * 0.35)},${n(cyBody - ch * 0.9)} Q${n(cefX - cw * 0.1)},${n(cyBody - ch * 0.1)} ${n(cefX - cw * 0.4)},${n(cyBody + ch * 0.5)}`, ctx.iw, SOMBRA(c));
    return ctx.part('cefalotorax', d, c, SOMBRA(c), { tex: 'cabelo', inner });
  },
  pata({ ctx, pal, geo, u, ax, ay }) {
    // pelinhos curtos no fêmur
    const { n } = u, L = geo.L, c = u.SOMBRA(pal.pernas);
    let s = '';
    for (let k = 1; k <= 3; k++) s += ctx.stroke(`M${n(ax + L * 0.02)},${n(ay + L * 0.2 * k)} l${n(L * 0.03)},${n(-L * 0.02)}`, ctx.iw * 0.45, c);
    return s;
  },
};
function mix_(a, b, t, u) { return u.mix(a, b, t); }
