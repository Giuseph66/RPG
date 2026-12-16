// Criaturas não humanoides. Implementado: quadrúpede em vista lateral
// (lobo, urso, felino, cavalo...), com rig próprio (pescoço, 4 patas em 2
// segmentos, cauda). Outros planos corporais (aracnídeo, serpente, alado)
// estão documentados em references/CREATURES.md como não implementados.
import { Ctx } from './draw.mjs';
import { rr, ell, capsule, tpath, mix, n, PX_POR_CM } from './util.mjs';

const SOMBRA = (c) => mix(c, '#1e1830', 0.26);
const TINT = { cor: '#2a2340', forca: 0.26 };

const REPOUSO = { pescoco: 0, cauda: 0, ombroR: 0, cotoveloR: 0, ombroL: 0, cotoveloL: 0, quadrilR: 0, jarreteR: 0, quadrilL: 0, jarreteL: 0, raizDy: 0 };

export function renderCriatura(Cr, opts = {}) {
  const vista = opts.vista ?? 'lado-dir';
  if (Cr.corpo !== 'quadrupede') throw new Error(`plano corporal não implementado: ${Cr.corpo}`);
  if (!vista.startsWith('lado')) throw new Error(`criatura quadrúpede: só vistas laterais implementadas (pedido: ${vista})`);
  const ctx = opts.ctx ?? new Ctx(opts.prefixo ?? `${Cr.id}-`, opts.estilo);
  ctx.escala = opts.escala ?? 1;
  const K = PX_POR_CM * ctx.escala;
  const Hc = (Cr.dimensoes?.alturaCm ?? 80) * K;
  const Lc = (Cr.dimensoes?.comprimentoCm ?? 120) * K;
  const f = Cr.forma ?? {};
  const robusto = f.massa === 'robusto';
  const pal = Cr.paleta;
  const pel = pal.pelagem, pelS = pal.sombra ?? SOMBRA(pel), ventre = pal.ventre ?? mix(pel, '#ffffff', 0.25);
  const ang = { ...REPOUSO, ...(opts.pose?.vistas?.lado?.angulos ?? {}) };
  const near = vista === 'lado-esq' ? 'L' : 'R', far = near === 'R' ? 'L' : 'R';
  const avisos = [];
  if (opts.pose && !opts.pose.vistas?.lado) avisos.push(`pose "${opts.pose.id}" sem vista lateral; usando repouso`);
  const legW = (robusto ? 0.2 : 0.14) * Hc;
  const topY = -Hc, bellyY = -Hc * (robusto ? 0.42 : 0.52);
  const shX = Lc * 0.24, hipX = -Lc * 0.3, legTop = -Hc * 0.62;
  const out = [];
  const corpoD = `M${n(-Lc * 0.44)},${n(-Hc * 0.82)} C${n(-Lc * 0.42)},${n(-Hc * 1.02)} ${n(-Lc * 0.2)},${n(topY * 0.98)} ${n(0)},${n(topY * 0.96)} C${n(Lc * 0.2)},${n(topY * 0.98)} ${n(Lc * 0.34)},${n(topY * 1.04)} ${n(Lc * 0.38)},${n(-Hc * 0.78)} C${n(Lc * 0.42)},${n(-Hc * 0.6)} ${n(Lc * 0.3)},${n(bellyY)} ${n(Lc * 0.14)},${n(bellyY * 0.98)} C${n(-Lc * 0.05)},${n(bellyY * 0.92)} ${n(-Lc * 0.25)},${n(bellyY)} ${n(-Lc * 0.36)},${n(-Hc * 0.56)} C${n(-Lc * 0.46)},${n(-Hc * 0.6)} ${n(-Lc * 0.46)},${n(-Hc * 0.72)} ${n(-Lc * 0.44)},${n(-Hc * 0.82)} Z`;

  const pata = (lado, frontal) => {
    const x = frontal ? shX : hipX;
    const up = Hc * 0.34, low = Hc * 0.3;
    const kA = frontal ? `ombro${lado}` : `quadril${lado}`, kB = frontal ? `cotovelo${lado}` : `jarrete${lado}`;
    ctx.junta(`pata-${frontal ? 'd' : 't'}-${lado}`, 'corpo', [x, legTop]);
    let g = `<g id="${ctx.id(`pata-${frontal ? 'dianteira' : 'traseira'}-${lado}`)}" data-pivot="${n(x)},${n(legTop)}" transform="rotate(${n(ang[kA])},${n(x)},${n(legTop)})">`;
    const coxa = frontal ? tpath(capsule(up + legW * 0.4, legW * 1.3, legW), { dx: x, dy: legTop - legW * 0.4 })
      : `M${n(x - legW * 1.1)},${n(legTop - legW * 0.6)} C${n(x + legW * 1.4)},${n(legTop - legW)} ${n(x + legW * 1.2)},${n(legTop + up * 0.6)} ${n(x + legW * 0.5)},${n(legTop + up)} L${n(x - legW * 0.5)},${n(legTop + up)} C${n(x - legW * 1.2)},${n(legTop + up * 0.5)} ${n(x - legW * 1.4)},${n(legTop)} ${n(x - legW * 1.1)},${n(legTop - legW * 0.6)} Z`;
    g += ctx.part(`pata-${frontal ? 'd' : 't'}-${lado}-sup`, coxa, pel, pelS, { tex: 'couro' });
    const jy = legTop + up;
    g += `<g data-pivot="${n(x)},${n(jy)}" transform="rotate(${n(ang[kB])},${n(x)},${n(jy)})">`;
    g += ctx.part(`pata-${frontal ? 'd' : 't'}-${lado}-inf`, tpath(capsule(low, legW * 0.9, legW * 0.75), { dx: x, dy: jy }), pel, pelS, { tex: 'couro' });
    const pw = legW * 1.25;
    g += ctx.part(`pata-${frontal ? 'd' : 't'}-${lado}-pe`, rr(x - pw * 0.45, jy + low - legW * 0.25, pw * 1.25, legW * 0.6, legW * 0.28), mix(pel, '#000000', 0.08), pelS, { lw: ctx.lw * 0.9 });
    g += '</g></g>';
    return g;
  };

  // cauda
  const cx0 = -Lc * 0.42, cy0 = -Hc * 0.82;
  ctx.junta('cauda', 'corpo', [cx0, cy0]);
  const caudaD = f.cauda === 'curta'
    ? ell(cx0 - Hc * 0.06, cy0 - Hc * 0.02, Hc * 0.1, Hc * 0.08)
    : `M${n(cx0 + Hc * 0.04)},${n(cy0 - Hc * 0.06)} C${n(cx0 - Hc * 0.3)},${n(cy0 - Hc * 0.1)} ${n(cx0 - Hc * 0.5)},${n(cy0 + Hc * 0.2)} ${n(cx0 - Hc * 0.56)},${n(cy0 + Hc * 0.42)} C${n(cx0 - Hc * 0.4)},${n(cy0 + Hc * 0.3)} ${n(cx0 - Hc * 0.2)},${n(cy0 + Hc * 0.14)} ${n(cx0 + Hc * 0.02)},${n(cy0 + Hc * 0.1)} Z`;
  out.push(`<g id="${ctx.id('cauda')}" data-pivot="${n(cx0)},${n(cy0)}" transform="rotate(${n(ang.cauda)},${n(cx0)},${n(cy0)})">` + ctx.part('cauda-forma', caudaD, pel, pelS, { tex: 'cabelo' }) + '</g>');
  ctx.tint = TINT;
  out.push(pata(far, false), pata(far, true));
  ctx.tint = null;
  ctx.junta('corpo', null, [0, -Hc * 0.75]);
  out.push(ctx.part('corpo', corpoD, pel, pelS, { tex: 'cabelo',
    inner: ctx.flat(`M${n(Lc * 0.3)},${n(-Hc * 0.6)} C${n(Lc * 0.1)},${n(bellyY * 0.92)} ${n(-Lc * 0.2)},${n(bellyY * 0.9)} ${n(-Lc * 0.3)},${n(-Hc * 0.58)} L${n(-Lc * 0.3)},${n(bellyY * 0.8)} L${n(Lc * 0.3)},${n(bellyY * 0.8)} Z`, ventre, 'opacity=".9"')
      + (pal.marca ? ctx.flat(ell(-Lc * 0.05, -Hc * 0.86, Lc * 0.16, Hc * 0.07), pal.marca, 'opacity=".85"') : '') }));
  out.push(pata(near, false), pata(near, true));
  // pescoço + cabeça
  const nx = Lc * 0.3, ny = -Hc * 0.86;
  const hx = Lc * 0.5, hy = -Hc * (robusto ? 1.02 : 1.14);
  const hr = Hc * (robusto ? 0.25 : 0.21);
  ctx.junta('pescoco', 'corpo', [nx, ny]);
  let cab = `<g id="${ctx.id('pescoco')}" data-pivot="${n(nx)},${n(ny)}" transform="rotate(${n(ang.pescoco)},${n(nx)},${n(ny)})">`;
  cab += ctx.part('pescoco-forma', `M${n(nx - Hc * 0.18)},${n(ny + Hc * 0.1)} C${n(nx - Hc * 0.1)},${n(hy)} ${n(hx - hr)},${n(hy - hr * 0.8)} ${n(hx)},${n(hy - hr * 0.6)} L${n(hx + hr * 0.3)},${n(hy + hr * 0.6)} C${n(hx - hr * 0.2)},${n(hy + hr * 1.4)} ${n(nx + Hc * 0.12)},${n(ny + Hc * 0.3)} ${n(nx + Hc * 0.1)},${n(ny + Hc * 0.36)} Z`, pel, pelS, { tex: 'cabelo' });
  const orelha = f.orelhas === 'redondas'
    ? ell(hx - hr * 0.35, hy - hr * 0.85, hr * 0.3, hr * 0.28)
    : `M${n(hx - hr * 0.7)},${n(hy - hr * 0.5)} L${n(hx - hr * 0.5)},${n(hy - hr * 1.45)} L${n(hx - hr * 0.05)},${n(hy - hr * 0.65)} Z`;
  cab += ctx.part('orelha', orelha, pel, pelS, { lw: ctx.lw * 0.9 });
  const ml = f.focinho === 'curto' ? hr * 0.8 : hr * 1.4;
  const cabD = `M${n(hx - hr)},${n(hy)} C${n(hx - hr)},${n(hy - hr * 1.0)} ${n(hx + hr * 0.4)},${n(hy - hr * 1.0)} ${n(hx + hr * 0.6)},${n(hy - hr * 0.45)} C${n(hx + hr * 0.6 + ml * 0.6)},${n(hy - hr * 0.35)} ${n(hx + hr * 0.6 + ml)},${n(hy - hr * 0.2)} ${n(hx + hr * 0.6 + ml)},${n(hy + hr * 0.08)} C${n(hx + hr * 0.6 + ml)},${n(hy + hr * 0.35)} ${n(hx + hr * 0.6 + ml * 0.4)},${n(hy + hr * 0.45)} ${n(hx + hr * 0.3)},${n(hy + hr * 0.55)} C${n(hx - hr * 0.3)},${n(hy + hr * 0.75)} ${n(hx - hr)},${n(hy + hr * 0.5)} ${n(hx - hr)},${n(hy)} Z`;
  cab += ctx.part('cabeca', cabD, pel, pelS, { tex: 'cabelo',
    inner: ctx.flat(`M${n(hx + hr * 0.4)},${n(hy + hr * 0.15)} C${n(hx + hr * 0.6 + ml * 0.5)},${n(hy + hr * 0.1)} ${n(hx + hr * 0.6 + ml)},${n(hy + hr * 0.15)} ${n(hx + hr * 0.6 + ml)},${n(hy + hr * 0.2)} C${n(hx + hr * 0.6 + ml * 0.6)},${n(hy + hr * 0.5)} ${n(hx)},${n(hy + hr * 0.7)} ${n(hx - hr * 0.3)},${n(hy + hr * 0.5)} Z`, pal.focinho ?? ventre, 'opacity=".9"') });
  cab += `<ellipse cx="${n(hx + hr * 0.6 + ml - hr * 0.08)}" cy="${n(hy - hr * 0.02)}" rx="${n(hr * 0.16)}" ry="${n(hr * 0.12)}" fill="${ctx.line}"/>`;
  cab += `<ellipse id="${ctx.id('olho')}" cx="${n(hx + hr * 0.2)}" cy="${n(hy - hr * 0.35)}" rx="${n(hr * 0.1)}" ry="${n(hr * 0.13)}" fill="${pal.olhos ?? '#1c1512'}"/>`;
  cab += ctx.stroke(`M${n(hx + hr * 0.05)},${n(hy - hr * 0.55)} L${n(hx + hr * 0.38)},${n(hy - hr * 0.5)}`, ctx.iw * 1.4, SOMBRA(pelS));
  cab += ctx.stroke(`M${n(hx + hr * 0.6 + ml * 0.3)},${n(hy + hr * 0.3)} L${n(hx + hr * 0.6 + ml * 0.9)},${n(hy + hr * 0.25)}`, ctx.iw, '#3a1f18');
  cab += '</g>';
  out.push(cab);
  const espelho = vista === 'lado-esq' ? ' transform="scale(-1,1)"' : '';
  const dy = (ang.raizDy ?? 0) * Hc;
  const svg = `<g id="${ctx.id('personagem')}" data-criatura="${Cr.id}" data-origem="${Cr.origem?.personagem ?? ''}" data-vista="${vista}"${espelho}><g id="${ctx.id('raiz')}" transform="translate(0,${n(dy)})">${out.join('\n')}</g></g>`;
  return { svg, ctx, avisos, anat: { total: Hc * 1.45, h: hr * 2, ombrosW: Lc * 0.8, comprimento: Lc } };
}
