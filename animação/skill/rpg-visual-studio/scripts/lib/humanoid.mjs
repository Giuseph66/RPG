// Rig humanoide modular em cutout. Toda a geometria é desenhada na pose de
// repouso, em coordenadas absolutas do personagem (pés em y = 0, centro em x = 0).
// Poses só aplicam rotate(ângulo, pivô) nos grupos aninhados: o SVG exportado
// continua animável peça a peça.
import { Ctx } from './draw.mjs';
import { anatomia } from './species.mjs';
import { cabeca } from './head.mjs';
import { desenharItem } from './equipment.mjs';
import { rr, ell, capsule, tpath, zigzag, mix, n, PX_POR_CM } from './util.mjs';
import { barraY, larguraBarra, barra, padrao, asas, camadas, casaco, corpete, faixa, bandoleira, cachecol, gargantilha, correntes, adornos, capuzLevantado } from './outfit.mjs';

const SOMBRA = (c) => mix(c, '#1e1830', 0.26);
const TINT_LONGE = { cor: '#2a2340', forca: 0.24 };

export const VISTAS = ['frente', 'costas', 'lado-dir', 'lado-esq'];

const REPOUSO = {
  frente: { tronco: 0, cabeca: 0, ombroR: 9, cotoveloR: -4, punhoR: 0, ombroL: -9, cotoveloL: 4, punhoL: 0, quadrilR: 1, joelhoR: 0, tornozeloR: 0, quadrilL: -1, joelhoL: 0, tornozeloL: 0 },
  lado: { tronco: 0, cabeca: 0, ombroR: 2, cotoveloR: -10, punhoR: 0, ombroL: -2, cotoveloL: -10, punhoL: 0, quadrilR: 0, joelhoR: 0, tornozeloR: 0, quadrilL: 0, joelhoL: 0, tornozeloL: 0 },
};

/** Resolve a pose para a família da vista. Retorna { ang, raiz, itens, aviso } */
export function resolverPose(pose, vista) {
  const fam = vista.startsWith('lado') ? 'lado' : 'frente';
  const base = REPOUSO[fam];
  const v = pose?.vistas?.[fam];
  let aviso = null;
  if (pose && !v) aviso = `pose "${pose.id}" não define a vista "${fam}"; usando repouso`;
  const ang = { ...base, ...(v?.angulos ?? {}) };
  return { fam, ang, raiz: { dx: 0, dy: 0, rot: 0, dyCoxa: 0, dyPerna: 0, ...(v?.raiz ?? {}) }, itens: v?.itens ?? {}, magia: v?.magia ?? null, ocultar: v?.ocultarItens ?? [], aviso };
}

function itemPorEncaixe(C, lib) {
  const out = {};
  for (const e of C.equipamento ?? []) {
    const base = typeof e.item === 'string' ? lib?.[e.item] : e.item;
    if (!base) throw new Error(`equipamento "${e.item}" não encontrado na biblioteca`);
    const item = { ...base, ...(e.sobrescrever ?? {}), paleta: { ...base.paleta, ...(e.sobrescrever?.paleta ?? {}) }, estado: e.estado ?? base.estado ?? 'novo' };
    (out[e.encaixe] ??= []).push(item);
  }
  return out;
}

/**
 * Desenha um personagem humanoide.
 * opts: { vista, pose, expressao, estilo, prefixo, escala, biblioteca }
 * Retorna { svg, ctx, anat, avisos }
 */
export function renderHumanoide(C, opts = {}) {
  const vista = opts.vista ?? 'frente';
  if (!VISTAS.includes(vista)) throw new Error(`vista não suportada: ${vista} (use ${VISTAS.join(', ')})`);
  const ctx = opts.ctx ?? new Ctx(opts.prefixo ?? `${C.id}-`, opts.estilo);
  ctx.escala = opts.escala ?? 1;
  C = { ...C, _capuzLevantado: C.roupa?.capa?.capuz === 'levantado' };
  const A = anatomia(C, ctx.escala);
  const P = resolverPose(opts.pose, vista);
  if (opts.ocultarItens) P.ocultar = [...P.ocultar, ...opts.ocultarItens];
  const avisos = P.aviso ? [P.aviso] : [];
  const itens = itemPorEncaixe(C, opts.biblioteca);
  const lado = vista.startsWith('lado');
  const corpo = lado ? corpoLado(ctx, C, A, P, itens, vista, opts) : corpoFrente(ctx, C, A, P, itens, vista === 'costas', opts);
  const espelho = vista === 'lado-esq' ? ' transform="scale(-1,1)"' : '';
  const svg = `<g id="${ctx.id('personagem')}" data-personagem="${C.id}" data-versao="${C.versao ?? ''}" data-vista="${vista}" data-pose="${opts.pose?.id ?? 'repouso'}" data-expressao="${opts.expressaoId ?? 'neutra'}"${espelho}>${corpo}</g>`;
  return { svg, ctx, anat: A, avisos };
}

// ------------------------------------------------------------------ peças comuns
function cores(C) {
  const p = C.paleta ?? {};
  const r = C.roupa ?? {};
  return {
    pele: p.pele, peleS: p.peleSombra ?? mix(p.pele, '#5a2f2a', 0.22),
    tunica: r.tunica?.cor, camisa: r.camisa?.cor,
    calca: r.calca?.cor ?? '#4d4541', botas: r.botas?.cor ?? '#4f3626',
    capa: r.capa?.cor, cinto: r.cinto?.cor ?? '#3e2b20', fivela: r.cinto?.fivela ?? '#c79a45',
    bracadeiras: r.bracadeiras?.cor, luvas: r.luvas?.cor,
  };
}

function mao(ctx, A, nome, corPele, polegar, comPolegar = true) {
  const r = A.maoR;
  if (ctx.prim) return ctx.part(nome, ell(0, r * 0.75, r * 0.95), corPele, SOMBRA(corPele));
  const d = `M${n(-r * 0.82)},${n(-r * 0.15)} C${n(-r * 1.02)},${n(r * 0.8)} ${n(-r * 0.62)},${n(r * 1.62)} 0,${n(r * 1.62)} C${n(r * 0.62)},${n(r * 1.62)} ${n(r * 1.02)},${n(r * 0.8)} ${n(r * 0.82)},${n(-r * 0.15)} Z`;
  let g = '';
  if (comPolegar) g += ctx.part(`${nome}-polegar`, ell(polegar * r * 0.86, r * 0.42, r * 0.36, r * 0.55), corPele, SOMBRA(corPele), { lw: ctx.iw * 1.5 });
  g += ctx.part(nome, d, corPele, SOMBRA(corPele), { inner: ctx.stroke(`M${n(-polegar * r * 0.25)},${n(r * 0.9)} L${n(polegar * r * 0.55)},${n(r * 0.9)}`, ctx.iw * 0.7, SOMBRA(corPele)) });
  return g;
}

function anguloAcumulado(...a) { return a.reduce((s, x) => s + (x || 0), 0); }

function itensMao(ctx, A, lista, poseItem, acumulado, escala) {
  if (!lista?.length) return '';
  let g = '';
  for (const item of lista) {
    const o = { ...(item.orientacao ?? { angulo: 0, mundo: true }), ...(poseItem ?? {}) };
    const rot = o.mundo ? o.angulo - acumulado : o.angulo;
    g += `<g transform="translate(0,${n(A.maoR * 0.78)}) rotate(${n(rot)})">${desenharItem(ctx, item, escala, { puxadaCm: o.puxadaCm })}</g>`;
  }
  return g;
}

function magiaMao(ctx, A, cor = '#9fd8ff') {
  const gid = ctx.id('magia');
  const r = A.h * 0.42;
  ctx.def(`<radialGradient id="${gid}-g"><stop offset="0" stop-color="#ffffff" stop-opacity=".95"/><stop offset=".25" stop-color="${cor}" stop-opacity=".8"/><stop offset="1" stop-color="${cor}" stop-opacity="0"/></radialGradient>`);
  let sp = '';
  const pts = [[0.9, -0.4], [-0.7, -0.8], [0.4, -1.1], [-1.0, 0.2], [1.1, 0.5], [-0.3, 0.9]];
  for (const [x, y] of pts) sp += `<path d="M${n(x * r)},${n(y * r - 6)} L${n(x * r + 2)},${n(y * r - 2)} L${n(x * r + 6)},${n(y * r)} L${n(x * r + 2)},${n(y * r + 2)} L${n(x * r)},${n(y * r + 6)} L${n(x * r - 2)},${n(y * r + 2)} L${n(x * r - 6)},${n(y * r)} L${n(x * r - 2)},${n(y * r - 2)} Z" fill="${cor}"/>`;
  return `<g id="${gid}" data-efeito="magia" transform="translate(0,${n(A.maoR * 0.8)})" style="mix-blend-mode:screen"><circle r="${n(r)}" fill="url(#${gid}-g)"/><circle r="${n(r * 0.22)}" fill="#ffffff"/>${sp}</g>`;
}

function hemPath(x0, x1, y, rasgada, prim, seed) {
  if (!rasgada) return `L${n(x1)},${n(y)} L${n(x0)},${n(y)}`;
  const dentes = prim ? 3 : 6;
  return 'L' + zigzag(x1, x0, y - 6, dentes, prim ? 12 : 11, prim ? 0 : 0.6, seed);
}

// ------------------------------------------------------------------ FRENTE / COSTAS
function corpoFrente(ctx, C, A, P, itens, costas, opts) {
  const h = A.h;
  const K = cores(C);
  const sR = costas ? 1 : -1; // x na tela do lado direito do personagem
  const sg = costas ? -1 : 1; // ângulos espelham nas costas
  const a = (k) => (P.ang[k] ?? 0) * sg;
  const oy = A.ombroY, hy = A.quadrilY;
  const sw = A.ombrosW / 2, ww = A.cinturaW / 2, hw = A.quadrilW / 2;
  const waistY = oy + A.tronco * 0.62;
  const beltY = oy + A.tronco * 0.7;
  const roupa = C.roupa ?? {};
  const tun = roupa.tunica;
  const hemY = tun ? barraY(tun.comprimento ?? 'coxa', A) : hy + 0.12 * h;
  const hemW = hw * (tun ? larguraBarra(tun.comprimento) + (tun.cauda ?? 0) * 0.45 : 1.02);
  const fendas = !tun?.fenda ? [] : tun.fenda === 'ambas' ? [hemW * 0.4, -hemW * 0.4] : [(tun.fenda === 'R' ? sR : -sR) * hemW * 0.4];
  const fendaTopo = hy + 0.3 * A.coxa;
  const y0 = oy - 0.06 * h;
  const G = { oy, hy, sw, ww, hw, waistY, beltY, y0, sR, costas, lado: false };
  const capa = roupa.capa;
  const escala = ctx.escala;
  const raiz = P.raiz;
  const out = [];
  const trf = (ang, x, y) => `rotate(${n(ang)},${n(x)},${n(y)})`;
  const troncoT = trf(a('tronco'), 0, hy);

  ctx.junta('raiz', null, [0, hy]);
  ctx.junta('tronco', 'raiz', [0, hy]);

  // ---- asas (de frente ficam atrás de tudo)
  if (C.asas && !costas) out.push(`<g transform="${troncoT}">${asas(ctx, C, A, G, 'frente')}</g>`);
  // ---- capa atrás (só de frente)
  if (capa && !costas && !['ombros', 'gola'].includes(capa.comprimento)) {
    const by = { cintura: hy - 0.1 * h, joelho: hy + A.coxa * 0.95, tornozelo: -0.35 * h }[capa.comprimento ?? 'joelho'];
    const bw = sw * 1.32;
    const d = ctx.prim
      ? `M${n(-sw * 0.92)},${n(oy)} L${n(sw * 0.92)},${n(oy)} L${n(bw)},${n(by)} ${hemPath(-bw, bw, by, capa.barra === 'rasgada', true, 7)} Z`
      : `M${n(-sw * 0.9)},${n(oy)} C${n(-sw * 1.2)},${n(oy + 0.4 * h)} ${n(-bw * 1.02)},${n((oy + by) / 2)} ${n(-bw)},${n(by)} ${hemPath(bw, -bw, by, capa.barra === 'rasgada', false, 7)} C${n(bw * 1.02)},${n((oy + by) / 2)} ${n(sw * 1.2)},${n(oy + 0.4 * h)} ${n(sw * 0.9)},${n(oy)} Z`;
    out.push(`<g transform="${troncoT}">` + ctx.part('capa', fixPath(d), capa.cor, SOMBRA(capa.cor), { tex: 'tecido',
      inner: ctx.det >= 2 ? ctx.stroke(`M${n(-bw * 0.78)},${n(oy + 0.8 * h)} C${n(-bw * 0.82)},${n(by - 0.6 * h)} ${n(-bw * 0.84)},${n(by - 0.3 * h)} ${n(-bw * 0.85)},${n(by - 0.1 * h)} M${n(bw * 0.78)},${n(oy + 0.8 * h)} C${n(bw * 0.82)},${n(by - 0.6 * h)} ${n(bw * 0.84)},${n(by - 0.3 * h)} ${n(bw * 0.85)},${n(by - 0.1 * h)}`, 1.2, SOMBRA(capa.cor)) : '' }) + '</g>');
  }
  // ---- cauda
  if (A.P.cauda) out.push(cauda(ctx, C, A, costas ? 'costas' : 'frente', sR));
  // ---- mochila atrás (frente)
  for (const it of itens.costas ?? []) if (!costas) out.push(`<g transform="${troncoT} translate(0,${n(oy + A.tronco * 0.42)})">${desenharItem(ctx, it, escala)}</g>`);

  // ---- pernas
  for (const L of ['R', 'L']) {
    const s = L === 'R' ? sR : -sR;
    const hx = s * A.quadrilX;
    const kx = hx, ky = hy + A.coxa;
    const ay = ky + A.canela;
    out.push(perna(ctx, C, A, K, L, { hx, hy, kx, ky, ay, s, a, lado: false, itens }));
  }

  // ---- tronco
  let T = `<g id="${ctx.id('tronco')}" data-pivot="0,${n(hy)}" transform="${troncoT}">`;
  T += '%%CABELO_TRAS%%';
  // pescoço
  T += ctx.part('pescoco', rr(-0.11 * h, A.chinY - 0.12 * h, 0.22 * h, A.pescoco + 0.24 * h, 0.06 * h), K.peleS, mix(K.peleS, '#000000', 0.12), { noRim: true });
  // itens de cinto atrás do corpo nas costas
  if (costas) T += itensCinto(ctx, A, itens, sR, beltY, ww, escala);
  T += camadas(ctx, C, A, G);
  // torso
  const corT = tun?.cor ?? K.camisa ?? K.pele;
  const torsoD = ctx.prim
    ? `M${n(-sw * 0.92)},${n(y0)} L${n(sw * 0.92)},${n(y0)} L${n(hw * 1.04)},${n(hy)} L${n(hemW)},${n(hemY)} ${barra(-hemW, hemW, hemY, { rasgada: tun?.barra === 'rasgada', prim: true, seed: 3, fendas, fendaTopo })} L${n(-hw * 1.04)},${n(hy)} Z`
    : `M${n(-sw * 0.86)},${n(y0)} C${n(-sw * 0.5)},${n(y0 + 0.03 * h)} ${n(sw * 0.5)},${n(y0 + 0.03 * h)} ${n(sw * 0.86)},${n(y0)} C${n(sw * 1.0)},${n(y0 + 0.14 * h)} ${n(sw * 0.98)},${n(y0 + 0.42 * h)} ${n(ww)},${n(waistY)} C${n(ww * 1.02)},${n(waistY + 0.18 * h)} ${n(hw)},${n(hy - 0.14 * h)} ${n(hw)},${n(hy)} L${n(hemW)},${n(hemY)} ${barra(-hemW, hemW, hemY, { rasgada: tun?.barra === 'rasgada', prim: false, seed: 3, fendas, fendaTopo })} L${n(-hw)},${n(hy)} C${n(-hw)},${n(hy - 0.14 * h)} ${n(-ww * 1.02)},${n(waistY + 0.18 * h)} ${n(-ww)},${n(waistY)} C${n(-sw * 0.98)},${n(y0 + 0.42 * h)} ${n(-sw * 1.0)},${n(y0 + 0.14 * h)} ${n(-sw * 0.86)},${n(y0)} Z`;
  const dobras = !ctx.prim && tun ? ctx.stroke(`M${n(-hw * 0.5)},${n(hy + 0.1 * h)} C${n(-hw * 0.46)},${n(hy + 0.3 * h)} ${n(-hw * 0.5)},${n(hemY - 0.15 * h)} ${n(-hw * 0.56)},${n(hemY - 0.05 * h)} M${n(hw * 0.5)},${n(hy + 0.1 * h)} C${n(hw * 0.46)},${n(hy + 0.3 * h)} ${n(hw * 0.5)},${n(hemY - 0.15 * h)} ${n(hw * 0.56)},${n(hemY - 0.05 * h)}`, ctx.iw, SOMBRA(corT)) : '';
  const costura = ctx.det >= 2 && tun ? ctx.stroke(`M0,${n(oy + 0.36 * h)} L0,${n(beltY - 0.06 * h)}`, 1.1, SOMBRA(corT), 'stroke-dasharray="3 3"') : '';
  T += ctx.part('torso', torsoD, corT, SOMBRA(corT), { tex: 'tecido', inner: (fendas.length ? '' : dobras) + costura, padrao: tun?.padrao ? padrao(ctx, tun.padrao, tun.corPadrao ?? '#c9a24a') : null,
    over: tun?.barra === 'rasgada' ? ctx.stitch(`M${n(-hemW + 4)},${n(hemY - 14)} L${n(hemW - 4)},${n(hemY - 14)}`) : '' });
  if (!tun) T += ctx.part('quadril', rr(-hw * 1.02, waistY + 0.08 * h, hw * 2.04, hy - waistY + 0.2 * h, 0.08 * h), K.calca, SOMBRA(K.calca), { tex: 'tecido' });
  if (tun?.decote === 'frente-unica') T += decoteFrenteUnica(ctx, A, K, G);
  T += corpete(ctx, C, A, G) + casaco(ctx, C, A, G);
  // armadura (peitoral)
  for (const arm of C.armadura ?? []) if (arm.tipo === 'peitoral') T += peitoral(ctx, A, arm, { oy, waistY, sw, ww, costas });
  // cinto
  if (roupa.cinto?.tipo === 'faixa') T += faixa(ctx, C, A, G);
  else if (roupa.cinto) {
    const bh = 0.15 * h;
    const bw = ww * 1.06 + (beltY - waistY) * 0.3;
    T += ctx.part('cinto', ctx.prim ? rr(-bw, beltY - bh / 2, bw * 2, bh, 2) : `M${n(-bw)},${n(beltY - bh / 2)} Q0,${n(beltY - bh / 2 + 0.06 * h)} ${n(bw)},${n(beltY - bh / 2)} L${n(bw + 1)},${n(beltY + bh / 2)} Q0,${n(beltY + bh / 2 + 0.06 * h)} ${n(-bw - 1)},${n(beltY + bh / 2)} Z`, K.cinto, SOMBRA(K.cinto), { tex: 'couro',
      over: ctx.det >= 2 ? `<g fill="${K.fivela}">` + [-0.75, -0.55, 0.55, 0.75].map((f) => `<circle cx="${n(bw * f)}" cy="${n(beltY + 0.02 * h)}" r="${n(1.6 * escala)}"/>`).join('') + '</g>' : '' });
    if (!costas) T += ctx.part('fivela', rr(-0.085 * h, beltY - bh * 0.65, 0.17 * h, bh * 1.3, 3 * escala), K.fivela, SOMBRA(K.fivela), { lw: ctx.iw * 1.4,
      inner: `<rect x="${n(-0.03 * h)}" y="${n(beltY - bh * 0.32)}" width="${n(0.06 * h)}" height="${n(bh * 0.64)}" rx="1" fill="${K.cinto}"/>` + (ctx.det >= 2 ? ctx.stroke(`M${n(-0.06 * h)},${n(beltY - bh * 0.5)} L${n(-0.045 * h)},${n(beltY + bh * 0.5)}`, 1.5, '#fff3c4', 'opacity=".7"') : '') });
  }
  T += bandoleira(ctx, C, A, G) + correntes(ctx, C, A, G);
  if (!costas) T += itensCinto(ctx, A, itens, sR, beltY, ww, escala);
  // braços
  for (const L of ['R', 'L']) {
    const s = L === 'R' ? sR : -sR;
    T += braco(ctx, C, A, K, L, { sx: s * A.ombroX, sy: oy + 0.07 * h, s, a, itens, P, costas, acumuloBase: (raiz.rot ?? 0) * sg + a('tronco'), escala });
  }
  // capa por cima nas costas
  if (capa && costas && capa.comprimento !== 'gola') {
    const by = { ombros: oy + 0.9 * h, cintura: hy - 0.1 * h, joelho: hy + A.coxa * 0.95, tornozelo: -0.35 * h }[capa.comprimento ?? 'joelho'];
    const bw = sw * 1.1;
    const d = `M${n(-sw * 0.9)},${n(oy - 0.04 * h)} C${n(-sw * 1.05)},${n(oy + 0.4 * h)} ${n(-bw * 1.02)},${n((oy + by) / 2)} ${n(-bw)},${n(by)} ${hemPath(bw, -bw, by, capa.barra === 'rasgada', ctx.prim, 11)} C${n(bw * 1.02)},${n((oy + by) / 2)} ${n(sw * 1.05)},${n(oy + 0.4 * h)} ${n(sw * 0.9)},${n(oy - 0.04 * h)} Z`;
    T += ctx.part('capa', fixPath(d), capa.cor, SOMBRA(capa.cor), { tex: 'tecido',
      inner: ctx.det >= 1 ? ctx.stroke(`M${n(-sw * 0.3)},${n(oy + 0.3 * h)} C${n(-sw * 0.36)},${n(by - 0.8 * h)} ${n(-sw * 0.5)},${n(by - 0.3 * h)} ${n(-sw * 0.55)},${n(by - 0.1 * h)} M${n(sw * 0.3)},${n(oy + 0.3 * h)} C${n(sw * 0.36)},${n(by - 0.8 * h)} ${n(sw * 0.5)},${n(by - 0.3 * h)} ${n(sw * 0.55)},${n(by - 0.1 * h)}`, ctx.iw, SOMBRA(capa.cor)) : '' });
  }
  if (costas) for (const it of itens.costas ?? []) T += `<g transform="translate(0,${n(oy + A.tronco * 0.42)})">${desenharItem(ctx, it, escala)}</g>`;
  if (C.asas && costas) T += asas(ctx, C, A, G, 'costas');
  // alças da mochila (frente)
  if (!costas && (itens.costas ?? []).some((i) => i.categoria === 'mochila')) {
    for (const s of [-1, 1]) T += ctx.part(`alca-${s < 0 ? 'a' : 'b'}`, rr(s * sw * 0.55 - 0.045 * h, oy - 0.04 * h, 0.09 * h, A.tronco * 0.5, 0.03 * h), '#5a4030', SOMBRA('#5a4030'), { lw: ctx.iw * 1.3 });
  }
  // capuz abaixado (gola)
  if (capa && (capa.capuz ?? 'abaixado') !== 'nenhum') T += gola(ctx, A, capa, oy, sw, costas);
  T += cachecol(ctx, C, A, G) + adornos(ctx, C, A, G) + gargantilha(ctx, C, A, G);
  // ombreiras
  for (const arm of C.armadura ?? []) if (arm.tipo === 'ombreiras') for (const s of [-1, 1]) T += `<g transform="${trf(a(s === sR ? 'ombroR' : 'ombroL'), s * A.ombroX, oy + 0.07 * h)}">` + ctx.part(`ombreira-${s === sR ? 'R' : 'L'}`, `M${n(s * A.ombroX - A.bracoW * 0.95)},${n(oy + 0.16 * h)} C${n(s * A.ombroX - A.bracoW * 0.95)},${n(oy - 0.14 * h)} ${n(s * A.ombroX + A.bracoW * 0.95)},${n(oy - 0.14 * h)} ${n(s * A.ombroX + A.bracoW * 0.95)},${n(oy + 0.16 * h)} Z`, arm.cor, SOMBRA(arm.cor), { tex: arm.material === 'metal' ? 'metal' : 'couro' }) + '</g>';
  // amuleto
  for (const it of itens.pescoco ?? []) if (!costas) T += ctx.stroke(`M${n(-0.1 * h)},${n(oy - 0.04 * h)} L0,${n(oy + 0.3 * h)} L${n(0.1 * h)},${n(oy - 0.04 * h)}`, ctx.iw * 0.7, '#3a2a20') + `<g transform="translate(0,${n(oy + 0.28 * h)})">${desenharItem(ctx, it, escala)}</g>`;
  // cabeça
  const hd = cabeca(ctx, C, A, costas ? 'costas' : 'frente', opts.expressao);
  const incl = (a('cabeca') + hd.inclinacao * sg);
  ctx.junta('cabeca', 'tronco', [0, A.chinY + 0.04 * h]);
  const capuz = capuzLevantado(ctx, C, A, costas ? 'costas' : 'frente');
  const cabecaT = `translate(0,${n(A.chinY)}) rotate(${n(incl)},0,${n(0.04 * h)})`;
  T = T.replace('%%CABELO_TRAS%%', hd.tras ? `<g id="${ctx.id('cabelo-tras-camada')}" data-segue="cabeca" transform="${cabecaT}">${hd.tras}</g>` : '');
  T += `<g id="${ctx.id('cabeca')}" data-pivot="0,${n(A.chinY + 0.04 * h)}" transform="translate(0,${n(A.chinY)}) rotate(${n(incl)},0,${n(0.04 * h)})">${capuz.tras}${hd.svg}${capuz.frente}${elmo(ctx, A, C, 'frente')}</g>`;
  T += '</g>';
  out.push(T);
  const rt = `translate(${n((raiz.dx ?? 0) * h * sg)},${n(dyRaiz(raiz, A))}) rotate(${n((raiz.rot ?? 0) * sg)},0,${n(hy)})`;
  return `<g id="${ctx.id('raiz')}" data-pivot="0,${n(hy)}" transform="${rt}">${out.join('\n')}</g>`;
}

// deslocamento vertical da raiz: em cabeças, em coxas ou em pernas inteiras
function dyRaiz(r, A) {
  return (r.dy ?? 0) * A.h + (r.dyCoxa ?? 0) * A.coxa + (r.dyPerna ?? 0) * (A.coxa + A.canela + A.tornozelo);
}

function fixPath(d) { return d.replace(/\s+/g, ' ').replace(/L L/g, 'L'); }

// itens pendurados no cinto: armas apontam para baixo, levemente para fora
function rotCinto(it) {
  if (it.orientacao && !it.orientacao.mundo) return it.orientacao.angulo ?? 0;
  return ['espada', 'adaga', 'foice', 'machado', 'martelo'].includes(it.categoria) ? 170 : 0;
}

function itensCinto(ctx, A, itens, sR, beltY, ww, escala) {
  let g = '';
  for (const [enc, s] of [['cinto-R', sR], ['cinto-L', -sR]]) {
    for (const it of itens[enc] ?? []) {
      const x = s * ww * (it.offsetCinto ?? 0.62);
      g += `<g transform="translate(${n(x)},${n(beltY + A.h * 0.05)}) rotate(${n(rotCinto(it) * (s < 0 ? 1 : -1))})">${desenharItem(ctx, it, escala)}</g>`;
    }
  }
  return g;
}

function decoteFrenteUnica(ctx, A, K, G) {
  // ombros e costas à mostra (vestido frente única)
  const h = A.h, { oy, sw, y0, waistY, costas } = G;
  if (costas) return ctx.part('costas-pele', `M${n(-sw * 0.86)},${n(y0)} L${n(sw * 0.86)},${n(y0)} L${n(sw * 0.72)},${n(oy + 0.42 * h)} L0,${n(waistY - 0.04 * h)} L${n(-sw * 0.72)},${n(oy + 0.42 * h)} Z`, K.pele, SOMBRA(K.pele));
  let g = '';
  for (const s of [-1, 1]) g += ctx.part(`ombro-pele-${s < 0 ? 'a' : 'b'}`, `M${n(s * sw * 0.86)},${n(y0)} L${n(s * 0.14 * h)},${n(y0 - 0.02 * h)} C${n(s * 0.2 * h)},${n(oy + 0.18 * h)} ${n(s * sw * 0.5)},${n(oy + 0.36 * h)} ${n(s * sw * 0.62)},${n(oy + 0.44 * h)} L${n(s * sw * 1.0)},${n(oy + 0.4 * h)} C${n(s * sw * 1.0)},${n(oy + 0.2 * h)} ${n(s * sw * 0.98)},${n(y0 + 0.08 * h)} ${n(s * sw * 0.86)},${n(y0)} Z`, K.pele, SOMBRA(K.pele));
  return g;
}

function gola(ctx, A, capa, oy, sw, costas) {
  const h = A.h;
  const manto = capa.comprimento === 'ombros';
  const by = oy + (manto ? 0.62 : 0.32) * h;
  if (manto) sw = sw * 1.12;
  const d = ctx.prim
    ? `M${n(-sw * 0.92)},${n(oy + 0.02 * h)} L0,${n(oy - 0.12 * h)} L${n(sw * 0.92)},${n(oy + 0.02 * h)} L${n(sw * 0.96)},${n(by)} ${hemPath(-sw * 0.96, sw * 0.96, by, true, true, 5)} Z`
    : `M${n(-sw * 0.9)},${n(oy + 0.02 * h)} C${n(-sw * 0.62)},${n(oy - 0.1 * h)} ${n(-sw * 0.3)},${n(oy - 0.12 * h)} 0,${n(oy + 0.02 * h)} C${n(sw * 0.3)},${n(oy - 0.12 * h)} ${n(sw * 0.62)},${n(oy - 0.1 * h)} ${n(sw * 0.9)},${n(oy + 0.02 * h)} C${n(sw * 1.0)},${n(oy + 0.14 * h)} ${n(sw * 1.0)},${n(oy + 0.24 * h)} ${n(sw * 0.94)},${n(by)} ${hemPath(-sw * 0.94, sw * 0.94, by, capa.barra === 'rasgada' || true, false, 5)} C${n(-sw * 1.0)},${n(oy + 0.24 * h)} ${n(-sw * 1.0)},${n(oy + 0.14 * h)} ${n(-sw * 0.9)},${n(oy + 0.02 * h)} Z`;
  const v = !costas && !ctx.prim ? ctx.stroke(`M${n(-0.15 * h)},${n(oy - 0.06 * h)} C${n(-0.1 * h)},${n(oy + 0.06 * h)} ${n(-0.04 * h)},${n(oy + 0.12 * h)} 0,${n(oy + 0.14 * h)} C${n(0.04 * h)},${n(oy + 0.12 * h)} ${n(0.1 * h)},${n(oy + 0.06 * h)} ${n(0.15 * h)},${n(oy - 0.06 * h)}`, ctx.iw, SOMBRA(capa.cor)) : '';
  return ctx.part('capuz', fixPath(d), capa.cor, SOMBRA(capa.cor), { tex: 'tecido', inner: v,
    over: ctx.stitch(`M${n(-sw * 0.88)},${n(by - 8)} L${n(sw * 0.88)},${n(by - 8)}`) });
}

function peitoral(ctx, A, arm, { oy, waistY, sw, ww, costas }) {
  const h = A.h;
  const top = oy + 0.02 * h, bot = waistY + 0.12 * h;
  const d = `M${n(-sw * 0.78)},${n(top)} C${n(-sw * 0.3)},${n(top - 0.06 * h)} ${n(sw * 0.3)},${n(top - 0.06 * h)} ${n(sw * 0.78)},${n(top)} C${n(sw * 0.86)},${n(top + 0.4 * h)} ${n(ww * 1.02)},${n(bot - 0.2 * h)} ${n(ww * 0.98)},${n(bot)} Q0,${n(bot + 0.08 * h)} ${n(-ww * 0.98)},${n(bot)} C${n(-ww * 1.02)},${n(bot - 0.2 * h)} ${n(-sw * 0.86)},${n(top + 0.4 * h)} ${n(-sw * 0.78)},${n(top)} Z`;
  const metal = arm.material === 'metal';
  return ctx.part('peitoral', d, arm.cor, SOMBRA(arm.cor), { tex: metal ? 'metal' : 'couro',
    inner: (!costas ? ctx.stroke(`M0,${n(top + 0.05 * h)} L0,${n(bot)}`, ctx.iw, SOMBRA(arm.cor)) : '')
      + ctx.stroke(`M${n(-ww)},${n(bot - 0.22 * h)} Q0,${n(bot - 0.14 * h)} ${n(ww)},${n(bot - 0.22 * h)}`, ctx.iw, SOMBRA(arm.cor))
      + (metal && ctx.det >= 1 ? ctx.stroke(`M${n(-sw * 0.5)},${n(top + 0.1 * h)} L${n(-sw * 0.45)},${n(top + 0.45 * h)}`, 2 * ctx.escala, '#ffffff', 'opacity=".45"') : '') });
}

function elmo(ctx, A, C, vista) {
  const e = (C.armadura ?? []).find((x) => x.tipo === 'elmo');
  if (!e) return '';
  const h = A.h;
  const d = vista === 'lado'
    ? tpath('M-0.52,-0.5 C-0.56,-0.92 -0.2,-1.12 0.1,-1.08 C0.4,-1.04 0.54,-0.84 0.5,-0.6 L0.2,-0.62 L-0.1,-0.5 Z', { sx: h, sy: h })
    : tpath('M-0.52,-0.48 C-0.56,-0.9 -0.3,-1.1 0,-1.1 C0.3,-1.1 0.56,-0.9 0.52,-0.48 L0.4,-0.5 C0.36,-0.62 0.2,-0.66 0,-0.66 C-0.2,-0.66 -0.36,-0.62 -0.4,-0.5 Z', { sx: h, sy: h });
  return ctx.part('elmo', d, e.cor, SOMBRA(e.cor), { tex: e.material === 'metal' ? 'metal' : 'couro' });
}

function perna(ctx, C, A, K, L, g) {
  const { hx, hy, ky, ay, s, a, lado } = g;
  const h = A.h;
  const roupa = C.roupa ?? {};
  const boot = roupa.botas;
  const alt = boot?.altura ?? 'canela';
  const larga = roupa.calca?.larga ? 1 : 0;
  const bootTop = { sandalia: ay, sapato: ay - 0.05 * h, tornozelo: ay - A.canela * 0.25, canela: ky + A.canela * 0.22, joelho: ky - 0.06 * h }[alt];
  const tr = (k, x, y) => `rotate(${n(a(k + L))},${n(x)},${n(y)})`;
  ctx.junta(`coxa-${L}`, 'raiz', [hx, hy]);
  ctx.junta(`canela-${L}`, `coxa-${L}`, [hx, ky]);
  ctx.junta(`pe-${L}`, `canela-${L}`, [hx, ay]);
  const cw = A.coxaW * (1 + larga * 0.18), sw0 = A.canelaW * (1 + larga * 0.32), sw1 = A.canelaW * (0.84 + larga * 0.05);
  let out = `<g id="${ctx.id('perna-' + L)}" data-pivot="${n(hx)},${n(hy)}" transform="${tr('quadril', hx, hy)}">`;
  out += ctx.part(`coxa-${L}`, tpath(capsule(A.coxa + 0.08 * h, cw, cw * 0.86), { dx: hx, dy: hy - 0.04 * h }), K.calca, SOMBRA(K.calca), { tex: 'tecido',
    inner: ctx.det >= 2 ? ctx.stroke(`M${n(hx - 0.04 * h)},${n(hy + A.coxa * 0.45)} L${n(hx + 0.06 * h)},${n(hy + A.coxa * 0.52)}`, 1.2, SOMBRA(K.calca)) : '' });
  // itens presos na coxa (adagas): tira + bainha apontando para baixo
  for (const it of g.itens?.[`coxa-${L}`] ?? []) {
    const ty = hy + A.coxa * 0.42;
    out += ctx.part(`tira-coxa-${L}`, rr(hx - cw * 0.52, ty, cw * 1.04, 0.07 * h, 0.02 * h), it.paleta?.cabo ?? '#5a3d29', SOMBRA(it.paleta?.cabo ?? '#5a3d29'), { lw: ctx.iw * 1.2 });
    const ox = lado ? hx : hx + s * cw * 0.5;
    out += `<g transform="translate(${n(ox)},${n(ty + 0.03 * h)}) rotate(${lado ? 172 : 180 - s * 6})">${desenharItem(ctx, it, ctx.escala)}</g>`;
  }
  out += `<g id="${ctx.id('canela-' + L)}" data-pivot="${n(hx)},${n(ky)}" transform="${tr('joelho', hx, ky)}">`;
  out += ctx.part(`canela-${L}-calca`, tpath(capsule(A.canela - sw1 * 0.3, sw0, sw1), { dx: hx, dy: ky - 0.02 * h }), K.calca, SOMBRA(K.calca), { tex: 'tecido' });
  const perneira = roupa.calca?.perneiras;
  if (perneira) {
    const y0 = ay - A.canela * 0.42, w0 = sw1 * 1.2, w1 = sw1 * 1.05;
    let fx = '';
    for (let i = 1; i < 5; i++) { const y = y0 + (ay - y0) * (i / 5); fx += `M${n(hx - w0 / 2)},${n(y - 0.03 * h)} L${n(hx + w0 / 2)},${n(y + 0.03 * h)} `; }
    out += ctx.part(`perneira-${L}`, `M${n(hx - w0 / 2)},${n(y0)} L${n(hx + w0 / 2)},${n(y0)} L${n(hx + w1 / 2)},${n(ay + 0.03 * h)} L${n(hx - w1 / 2)},${n(ay + 0.03 * h)} Z`, perneira, SOMBRA(perneira), { tex: 'tecido', inner: ctx.stroke(fx, ctx.iw * 0.6, SOMBRA(perneira)) });
  }
  if (boot && alt === 'sandalia') {
    let tiras = '';
    const topo = ky + A.canela * 0.4;
    const passos = 5;
    for (let i = 0; i < passos; i++) {
      const y = topo + (ay - topo) * (i / passos), y2 = topo + (ay - topo) * ((i + 1) / passos);
      const w = A.canelaW * (0.48 - 0.06 * (i / passos));
      tiras += `M${n(hx - w)},${n(y)} L${n(hx + w)},${n(y2)} M${n(hx + w)},${n(y)} L${n(hx - w)},${n(y2)} `;
    }
    out += ctx.stroke(tiras, ctx.iw * 1.1, boot.cor);
  } else if (boot) {
    const bw0 = A.canelaW * (1.04 + larga * 0.1), bw1 = A.canelaW * 0.92;
    const shaft = ctx.prim ? rr(hx - bw0 / 2, bootTop, bw0, ay - bootTop + 0.04 * h, 4 * ctx.escala)
      : `M${n(hx - bw0 / 2)},${n(bootTop)} L${n(hx + bw0 / 2)},${n(bootTop)} L${n(hx + bw1 / 2)},${n(ay + 0.04 * h)} L${n(hx - bw1 / 2)},${n(ay + 0.04 * h)} Z`;
    let det = '';
    if (!ctx.prim && !lado && boot.amarracao !== false && ['canela', 'joelho'].includes(alt)) {
      const yA = bootTop + 0.14 * h, nl = alt === 'joelho' ? 4 : 2;
      for (let i = 0; i < nl; i++) { const y = yA + i * 0.16 * h; det += `M${n(hx - 0.07 * h)},${n(y)} L${n(hx + 0.07 * h)},${n(y + 0.08 * h)} M${n(hx + 0.07 * h)},${n(y)} L${n(hx - 0.07 * h)},${n(y + 0.08 * h)} `; }
    }
    let placas = '';
    if (boot.placas && alt !== 'sapato') {
      for (let y = bootTop + 0.14 * h; y < ay - 0.02 * h; y += 0.13 * h) placas += `M${n(hx - bw0 / 2)},${n(y)} L${n(hx + bw0 / 2)},${n(y)} `;
    }
    out += ctx.part(`bota-${L}`, shaft, K.botas, SOMBRA(K.botas), { tex: 'couro',
      inner: (det ? ctx.stroke(det, ctx.iw * 0.9, mix(K.botas, '#000000', 0.45)) : '') + (placas ? ctx.stroke(placas, ctx.iw * 0.9, mix(K.botas, '#000000', 0.5)) + `<g fill="#9aa3a8">` + [0.3, 0.6].map((f) => `<circle cx="${n(hx - bw0 * 0.32)}" cy="${n(bootTop + (ay - bootTop) * f)}" r="${n(1.5 * ctx.escala)}"/>`).join('') + '</g>' : '') });
    if (['canela', 'joelho'].includes(alt)) {
      const cwB = A.canelaW * 1.22;
      out += ctx.part(`dobra-bota-${L}`, ctx.prim ? rr(hx - cwB / 2, bootTop - 0.05 * h, cwB, 0.13 * h, 3 * ctx.escala) : `M${n(hx - cwB / 2)},${n(bootTop)} Q${n(hx)},${n(bootTop - 0.08 * h)} ${n(hx + cwB / 2)},${n(bootTop)} L${n(hx + cwB / 2 - 1)},${n(bootTop + 0.12 * h)} Q${n(hx)},${n(bootTop + 0.06 * h)} ${n(hx - cwB / 2 + 1)},${n(bootTop + 0.12 * h)} Z`, mix(K.botas, '#ffffff', 0.08), SOMBRA(K.botas), { tex: 'couro' });
      if (boot.placas) out += ctx.part(`joelheira-${L}`, ell(hx, ky, A.canelaW * 0.55, A.canelaW * 0.5), mix(K.botas, '#ffffff', 0.12), SOMBRA(K.botas), { tex: 'metal' });
    }
  }
  out += `<g id="${ctx.id('pe-' + L)}" data-pivot="${n(hx)},${n(ay)}" transform="${tr('tornozelo', hx, ay)}">`;
  const sandalia = boot && alt === 'sandalia';
  const corPe = boot && !sandalia ? K.botas : K.pele;
  const sola = sandalia ? (T, x0, x1) => ctx.part(`sola-${L}`, rr(x0, ay + T - 0.035 * h, x1 - x0, 0.045 * h, 0.02 * h), boot.cor, SOMBRA(boot.cor), { lw: ctx.iw }) : () => '';
  if (lado) {
    const f = A.pe / (0.44 * h);
    const T = A.tornozelo;
    const d = ctx.prim
      ? rr(hx - 0.14 * h * f, ay - 0.06 * h, 0.5 * h * f, T + 0.06 * h, 0.08 * h)
      : `M${n(hx - 0.13 * h * f)},${n(ay - 0.06 * h)} L${n(hx + 0.08 * h * f)},${n(ay - 0.06 * h)} C${n(hx + 0.24 * h * f)},${n(ay - 0.02 * h)} ${n(hx + 0.34 * h * f)},${n(ay + T * 0.35)} ${n(hx + 0.35 * h * f)},${n(ay + T * 0.78)} L${n(hx + 0.35 * h * f)},${n(ay + T)} L${n(hx - 0.12 * h * f)},${n(ay + T)} C${n(hx - 0.17 * h * f)},${n(ay + T)} ${n(hx - 0.17 * h * f)},${n(ay + T * 0.2)} ${n(hx - 0.13 * h * f)},${n(ay - 0.06 * h)} Z`;
    out += ctx.part(`pe-${L}-forma`, d, corPe, SOMBRA(corPe), { tex: 'couro', inner: ctx.det >= 2 && !sandalia ? ctx.stroke(`M${n(hx - 0.14 * h * f)},${n(ay + T * 0.8)} L${n(hx + 0.33 * h * f)},${n(ay + T * 0.8)}`, 1.2, mix(corPe, '#000000', 0.4), 'stroke-dasharray="2 2"') : '' });
    out += sola(T, hx - 0.15 * h * f, hx + 0.36 * h * f);
  } else {
    const T = A.tornozelo;
    const fw = A.canelaW * 1.28;
    const off = s * fw * 0.1;
    const d = ctx.prim
      ? rr(hx - fw / 2 + off, ay - 0.04 * h, fw, T + 0.04 * h, 0.07 * h)
      : `M${n(hx - fw * 0.42 + off)},${n(ay - 0.04 * h)} L${n(hx + fw * 0.42 + off)},${n(ay - 0.04 * h)} C${n(hx + fw * 0.56 + off)},${n(ay - 0.02 * h)} ${n(hx + fw * 0.6 + off)},${n(ay + T * 0.5)} ${n(hx + fw * 0.58 + off)},${n(ay + T)} L${n(hx - fw * 0.58 + off)},${n(ay + T)} C${n(hx - fw * 0.6 + off)},${n(ay + T * 0.5)} ${n(hx - fw * 0.56 + off)},${n(ay - 0.02 * h)} ${n(hx - fw * 0.42 + off)},${n(ay - 0.04 * h)} Z`;
    out += ctx.part(`pe-${L}-forma`, d, corPe, SOMBRA(corPe), { tex: 'couro', inner: ctx.det >= 2 && !sandalia ? ctx.stroke(`M${n(hx - fw * 0.55 + off)},${n(ay + T * 0.7)} L${n(hx + fw * 0.55 + off)},${n(ay + T * 0.7)}`, 1.2, mix(corPe, '#000000', 0.4), 'stroke-dasharray="2 2"') : '' });
    out += sola(T, hx - fw * 0.6 + off, hx + fw * 0.6 + off);
  }
  out += '</g></g></g>';
  return out;
}

function braco(ctx, C, A, K, L, g) {
  const { sx, sy, s, a, itens, P, costas, escala } = g;
  const h = A.h;
  const roupa = C.roupa ?? {};
  const manga = roupa.tunica?.manga ?? (roupa.tunica ? 'curta' : 'sem');
  const corManga = roupa.tunica?.mangaCor ?? roupa.tunica?.cor ?? roupa.camisa?.cor ?? K.pele;
  const mec = C.corpo?.bracoMecanico === L;
  const metal = C.corpo?.corMetal ?? '#6f757b';
  const cicatrizes = (C.corpo?.cicatrizes ?? []).filter((c) => c.membro === L);
  const ex = sx, ey = sy + A.braco;
  const wy = ey + A.antebraco;
  const tr = (k, x, y) => `rotate(${n(a(k + L))},${n(x)},${n(y)})`;
  ctx.junta(`braco-${L}`, 'tronco', [sx, sy]);
  ctx.junta(`antebraco-${L}`, `braco-${L}`, [ex, ey]);
  ctx.junta(`mao-${L}`, `antebraco-${L}`, [ex, wy]);
  const acum = g.acumuloBase + a('ombro' + L) + a('cotovelo' + L) + a('punho' + L);
  const placas = (x, y0, y1, w) => {
    let d = '';
    for (let i = 1; i < 3; i++) { const y = y0 + (y1 - y0) * (i / 3); d += `M${n(x - w / 2)},${n(y)} Q${n(x)},${n(y + 0.03 * h)} ${n(x + w / 2)},${n(y)} `; }
    return ctx.stroke(d, ctx.iw * 0.9, mix(metal, '#000000', 0.45)) + `<g fill="${mix(metal, '#ffffff', 0.4)}">` + [0.2, 0.55, 0.85].map((f) => `<circle cx="${n(x - s * w * 0.28)}" cy="${n(y0 + (y1 - y0) * f)}" r="${n(1.6 * escala)}"/>`).join('') + '</g>'
      + ctx.stroke(`M${n(x + s * w * 0.18)},${n(y0 + 0.04 * h)} L${n(x + s * w * 0.18)},${n(y1 - 0.04 * h)}`, 2 * escala, '#ffffff', 'opacity=".35"');
  };
  const costura = (x, y0, y1) => {
    let d = `M${n(x)},${n(y0)} L${n(x)},${n(y1)} `;
    for (let y = y0 + 0.04 * h; y < y1; y += 0.05 * h) d += `M${n(x - 0.03 * h)},${n(y)} L${n(x + 0.03 * h)},${n(y + 0.015 * h)} `;
    return ctx.stroke(d, ctx.iw * 0.6, mix(K.pele, '#5a1e1e', 0.55));
  };
  let o = `<g id="${ctx.id('braco-' + L)}" data-pivot="${n(sx)},${n(sy)}" transform="${tr('ombro', sx, sy)}">`;
  const corSup = mec ? metal : manga === 'sem' ? K.pele : corManga;
  o += ctx.part(`ombro-${L}`, ell(sx, sy, A.bracoW * 0.6, A.bracoW * 0.6), corSup, SOMBRA(corSup), { tex: mec ? 'metal' : 'tecido', noRim: true });
  o += ctx.part(`braco-sup-${L}`, tpath(capsule(A.braco + 0.06 * h, A.bracoW, A.bracoW * 0.92), { dx: sx, dy: sy - 0.04 * h }), corSup, SOMBRA(corSup), { tex: mec ? 'metal' : 'tecido',
    inner: (mec ? placas(sx, sy, ey, A.bracoW) : '') + cicatrizes.filter((c) => c.local === 'braco').map(() => costura(sx - s * A.bracoW * 0.1, sy + A.braco * 0.15, sy + A.braco * 0.85)).join('')
      + (manga === 'longa' && roupa.tunica?.padrao === 'acolchoado' ? ctx.stroke(`M${n(sx)},${n(sy + 0.05 * h)} L${n(sx)},${n(ey)}`, ctx.iw * 0.6, SOMBRA(corSup)) : '') });
  if (manga === 'curta' && !mec) o += ctx.part(`manga-${L}`, rr(sx - A.bracoW * 0.56, sy + A.braco * 0.58, A.bracoW * 1.12, A.braco * 0.12, 3 * escala), mix(corManga, '#000000', 0.06), SOMBRA(corManga), { lw: ctx.iw * 1.3 });
  if (roupa.casaco?.manga === 'curta' && !mec) {
    const cc = roupa.casaco.cor;
    o += ctx.part(`manga-casaco-${L}`, `M${n(sx - A.bracoW * 0.62)},${n(sy - 0.06 * h)} L${n(sx + A.bracoW * 0.62)},${n(sy - 0.06 * h)} L${n(sx + A.bracoW * 0.78)},${n(sy + A.braco * 0.72)} L${n(sx - A.bracoW * 0.78)},${n(sy + A.braco * 0.72)} Z`, cc, SOMBRA(cc), { tex: 'tecido' });
  }
  if (roupa.braceletes) o += ctx.part(`bracelete-sup-${L}`, rr(sx - A.bracoW * 0.52, sy + A.braco * 0.3, A.bracoW * 1.04, 0.07 * h, 0.02 * h), roupa.braceletes.cor, SOMBRA(roupa.braceletes.cor), { lw: ctx.iw * 1.1, tex: 'metal' });
  o += `<g id="${ctx.id('antebraco-' + L)}" data-pivot="${n(ex)},${n(ey)}" transform="${tr('cotovelo', ex, ey)}">`;
  const corAnte = mec ? metal : manga === 'longa' ? corManga : K.pele;
  o += ctx.part(`antebraco-${L}-forma`, tpath(capsule(A.antebraco + 0.04 * h, A.antebracoW, A.antebracoW * 0.86), { dx: ex, dy: ey - 0.03 * h }), corAnte, SOMBRA(corAnte), { tex: mec ? 'metal' : manga === 'longa' ? 'tecido' : undefined,
    inner: (mec ? placas(ex, ey, wy, A.antebracoW) : '') + cicatrizes.filter((c) => c.local === 'antebraco').map(() => costura(ex + s * A.antebracoW * 0.12, ey + A.antebraco * 0.1, wy - A.antebraco * 0.1)).join('') });
  if (K.bracadeiras && !mec) {
    const y0 = ey + A.antebraco * 0.3, y1 = ey + A.antebraco * 0.86;
    const bw0 = A.antebracoW * 1.12, bw1 = A.antebracoW * 1.02;
    const d = ctx.prim ? rr(ex - bw0 / 2, y0, bw0, y1 - y0, 4 * escala) : `M${n(ex - bw0 / 2)},${n(y0)} L${n(ex + bw0 / 2)},${n(y0)} L${n(ex + bw1 / 2)},${n(y1)} L${n(ex - bw1 / 2)},${n(y1)} Z`;
    o += ctx.part(`bracadeira-${L}`, d, K.bracadeiras, SOMBRA(K.bracadeiras), { tex: 'couro',
      inner: ctx.det >= 2 ? `<g fill="#b9c2c6">` + [0.2, 0.5, 0.8].map((f) => `<circle cx="${n(ex - s * bw0 * 0.28)}" cy="${n(y0 + (y1 - y0) * f)}" r="${n(1.6 * escala)}"/>`).join('') + '</g>' : ctx.stroke(`M${n(ex - bw0 / 2)},${n((y0 + y1) / 2)} L${n(ex + bw0 / 2)},${n((y0 + y1) / 2)}`, ctx.iw * 0.8, mix(K.bracadeiras, '#000000', 0.45)) });
  }
  if (roupa.mangas?.translucida && !mec) {
    const mc = roupa.mangas.cor;
    const w0 = A.antebracoW * 1.1, w1 = A.antebracoW * 2.1;
    // esvoaçante: pano sobra para fora (frente) ou para baixo quando o braço estende (perfil)
    const ld = costas !== undefined && g.lado ? -1 : s, sob = (roupa.mangas.esvoacante ?? 0) * h;
    const P2 = sob
      ? `M${n(ex - ld * w0 / 2)},${n(ey - 0.1 * h)} L${n(ex + ld * w0 / 2)},${n(ey - 0.1 * h)} C${n(ex + ld * (w0 + sob * 0.5))},${n(ey + 0.2 * h)} ${n(ex + ld * (w0 + sob))},${n(ey + 0.45 * h)} ${n(ex + ld * (w0 * 0.6 + sob * 1.15))},${n(wy + 0.12 * h)} Q${n(ex + ld * (w0 * 0.5 + sob * 0.7))},${n(wy + 0.02 * h)} ${n(ex + ld * (w0 * 0.4 + sob * 0.5))},${n(wy + 0.14 * h)} Q${n(ex + ld * w0 * 0.6)},${n(wy + 0.02 * h)} ${n(ex - ld * w0 / 2)},${n(wy + 0.02 * h)} Z`
      : `M${n(ex - w0 / 2)},${n(ey - 0.02 * h)} L${n(ex + w0 / 2)},${n(ey - 0.02 * h)} L${n(ex + w1 / 2)},${n(wy + 0.06 * h)} L${n(ex - w1 / 2)},${n(wy + 0.06 * h)} Z`;
    o += `<path id="${ctx.id('manga-veu-' + L)}" d="${P2}" fill="${ctx.cor(mc)}" fill-opacity="${sob ? 0.6 : 0.42}" stroke="${mix(mc, '#2b211c', 0.5)}" stroke-width="${n(ctx.iw * 0.8)}" stroke-linejoin="round"/>`;
    if (sob) o += ctx.stroke(`M${n(ex + ld * w0 * 0.5)},${n(ey + 0.1 * h)} C${n(ex + ld * (w0 * 0.6 + sob * 0.4))},${n(ey + 0.3 * h)} ${n(ex + ld * (w0 * 0.6 + sob * 0.6))},${n(ey + 0.5 * h)} ${n(ex + ld * (w0 * 0.5 + sob * 0.7))},${n(wy)}`, ctx.iw * 0.6, roupa.mangas.detalhe ?? mix(mc, '#ffffff', 0.3), 'opacity=".8"');
  }
  if (roupa.braceletes) o += ctx.part(`bracelete-${L}`, rr(ex - A.antebracoW * 0.52, wy - 0.1 * h, A.antebracoW * 1.04, 0.07 * h, 0.02 * h), roupa.braceletes.cor, SOMBRA(roupa.braceletes.cor), { lw: ctx.iw * 1.1, tex: 'metal' });
  const escudo = (itens[`antebraco-${L}`] ?? [])[0];
  o += `<g id="${ctx.id('mao-' + L)}" data-pivot="${n(ex)},${n(wy)}" transform="${tr('punho', ex, wy)}"><g transform="translate(${n(ex)},${n(wy)})">`;
  const itMao = P.ocultar.includes(`mao-${L}`) ? [] : (itens[`mao-${L}`] ?? []);
  o += itensMao(ctx, A, itMao, P.itens[`mao-${L}`], acum, escala);
  const corMao = mec ? metal : K.luvas ?? K.pele;
  o += mao(ctx, A, `mao-${L}-forma`, corMao, costas ? s : -s, !costas);
  if (mec) o += ctx.stroke(`M${n(-A.maoR * 0.5)},${n(A.maoR * 0.5)} L${n(-A.maoR * 0.5)},${n(A.maoR * 1.3)} M0,${n(A.maoR * 0.55)} L0,${n(A.maoR * 1.45)} M${n(A.maoR * 0.5)},${n(A.maoR * 0.5)} L${n(A.maoR * 0.5)},${n(A.maoR * 1.3)}`, ctx.iw * 0.7, mix(metal, '#000000', 0.45));
  if (P.magia === `mao-${L}`) o += magiaMao(ctx, A, C.paleta?.magia);
  o += '</g></g>';
  if (escudo) o += `<g transform="translate(${n(ex)},${n(ey + A.antebraco * 0.5)}) rotate(${n(-a('cotovelo' + L) - a('ombro' + L))})">${desenharItem(ctx, escudo, escala)}</g>`;
  o += '</g>';
  o += mec ? ctx.part(`ombro-mecanico-${L}`, ell(sx, sy + 0.02 * h, A.bracoW * 0.62), mix(metal, '#ffffff', 0.08), SOMBRA(metal), { tex: 'metal', inner: `<circle cx="${n(sx)}" cy="${n(sy + 0.02 * h)}" r="${n(A.bracoW * 0.2)}" fill="${mix(metal, '#000000', 0.35)}"/>` }) : '';
  o += '</g>';
  return o;
}

function cauda(ctx, C, A, modo, sR) {
  const h = A.h;
  const hy = A.quadrilY;
  const cor = C.paleta?.cauda ?? C.paleta?.pele;
  const grossa = A.P.cauda === 'grossa';
  const w = grossa ? 0.32 * h : 0.09 * h;
  let d;
  if (modo === 'lado') {
    d = `M${n(-0.18 * h)},${n(hy - w * 0.5)} C${n(-0.9 * h)},${n(hy - 0.1 * h)} ${n(-1.1 * h)},${n(-0.2 * h)} ${n(-1.5 * h)},${n(-0.12 * h)} C${n(-1.1 * h)},${n(-0.05 * h)} ${n(-0.8 * h)},${n(hy + 0.4 * h)} ${n(-0.18 * h)},${n(hy + w * 0.5)} Z`;
  } else {
    const s = sR; // cauda aparece do lado direito do personagem
    const k = w * 0.5;
    d = `M0,${n(hy - k)} C${n(s * 0.5 * h)},${n(hy + 0.3 * h)} ${n(s * 0.55 * h)},${n(-0.9 * h)} ${n(s * 0.75 * h)},${n(-0.2 * h)} C${n(s * 0.85 * h)},${n(0.05 * h)} ${n(s * 1.15 * h)},${n(-0.05 * h)} ${n(s * 1.12 * h)},${n(-0.32 * h)} C${n(s * 1.1 * h)},${n(-0.04 * h)} ${n(s * 0.8 * h)},${n(0.0 * h)} ${n(s * 0.7 * h)},${n(-0.22 * h)} C${n(s * 0.5 * h)},${n(-0.9 * h)} ${n(s * 0.46 * h)},${n(hy + 0.36 * h)} 0,${n(hy + k)} Z`;
  }
  let g = ctx.part('cauda', d, cor, SOMBRA(cor), { tex: 'couro' });
  if (!grossa) {
    const tip = modo === 'lado' ? [-1.5 * h, -0.12 * h] : [sR * 1.12 * h, -0.38 * h];
    g += ctx.part('cauda-ponta', `M${n(tip[0])},${n(tip[1] - 0.12 * h)} L${n(tip[0] + 0.08 * h)},${n(tip[1] + 0.04 * h)} L${n(tip[0])},${n(tip[1] + 0.1 * h)} L${n(tip[0] - 0.08 * h)},${n(tip[1] + 0.04 * h)} Z`, cor, SOMBRA(cor), { lw: ctx.iw * 1.3 });
  }
  return g;
}

// ------------------------------------------------------------------ LADO (perfil para +x)
function corpoLado(ctx, C, A, P, itens, vista, opts) {
  const h = A.h;
  const K = cores(C);
  const near = vista === 'lado-esq' ? 'L' : 'R';
  const far = near === 'R' ? 'L' : 'R';
  const a = (k) => P.ang[k] ?? 0;
  const oy = A.ombroY, hy = A.quadrilY;
  const d = A.ombrosW * 0.56;
  const waistY = oy + A.tronco * 0.62;
  const beltY = oy + A.tronco * 0.7;
  const roupa = C.roupa ?? {};
  const tun = roupa.tunica;
  const hemY = tun ? barraY(tun.comprimento ?? 'coxa', A) : hy + 0.12 * h;
  const flare = tun ? (larguraBarra(tun.comprimento) - 1.26) * 0.8 + 1 : 1;
  const capa = roupa.capa;
  const escala = ctx.escala;
  const raiz = P.raiz;
  const troncoT = `rotate(${n(a('tronco'))},0,${n(hy)})`;
  const sy = oy + 0.08 * h;
  const out = [];
  ctx.junta('raiz', null, [0, hy]);
  ctx.junta('tronco', 'raiz', [0, hy]);

  // capa atrás
  const G = { oy, hy, sw: A.ombrosW / 2, ww: A.cinturaW / 2, hw: A.quadrilW / 2, waistY, beltY, y0: oy - 0.04 * h, front: d * 0.55, back: -d * 0.45, lado: true, costas: false, sR: 1 };
  if (capa && capa.comprimento !== 'gola') {
    const by = { ombros: oy + 0.8 * h, cintura: hy - 0.1 * h, joelho: hy + A.coxa * 0.95, tornozelo: -0.35 * h }[capa.comprimento ?? 'joelho'];
    const bx = -d * 1.05;
    const dd = `M${n(-d * 0.42)},${n(oy - 0.04 * h)} C${n(-d * 0.75)},${n(oy + 0.5 * h)} ${n(bx * 1.05)},${n((oy + by) / 2)} ${n(bx)},${n(by)} ${hemPath(d * 0.05, bx, by, capa.barra === 'rasgada', ctx.prim, 13)} C${n(0)},${n((oy + by) / 2)} ${n(-d * 0.1)},${n(oy + 0.3 * h)} ${n(-d * 0.05)},${n(oy - 0.04 * h)} Z`;
    out.push(`<g transform="${troncoT}">` + ctx.part('capa', fixPath(dd), capa.cor, SOMBRA(capa.cor), { tex: 'tecido',
      inner: ctx.det >= 1 ? ctx.stroke(`M${n(-d * 0.5)},${n(oy + 0.5 * h)} C${n(-d * 0.7)},${n(by - 0.8 * h)} ${n(-d * 0.8)},${n(by - 0.3 * h)} ${n(-d * 0.85)},${n(by - 0.12 * h)}`, ctx.iw, SOMBRA(capa.cor)) : '' }) + '</g>');
  }
  if (C.asas) out.push(`<g transform="${troncoT}">${asas(ctx, C, A, G, 'lado')}</g>`);
  if (A.P.cauda) out.push(cauda(ctx, C, A, 'lado', 1));
  for (const it of itens.costas ?? []) {
    // escudo nas costas: visto de perfil é uma elipse fina encostada nas costas
    const chato = it.categoria === 'escudo';
    const x = chato ? -d * 0.5 - 0.06 * h : -d * 0.5 - 0.2 * h;
    out.push(`<g transform="${troncoT} translate(${n(x)},${n(oy + A.tronco * 0.42)})${chato ? ' scale(0.26,1)' : ''}">${desenharItem(ctx, it, escala)}</g>`);
  }

  // braço distante (segue o tronco)
  ctx.tint = TINT_LONGE;
  out.push(`<g transform="${troncoT}">` + braco(ctx, C, A, K, far, { lado: true, sx: 0, sy, s: 1, a, itens, P, costas: false, acumuloBase: (raiz.rot ?? 0) + a('tronco'), escala }) + '</g>');
  // perna distante
  out.push(perna(ctx, C, A, K, far, { hx: 0, hy, kx: 0, ky: hy + A.coxa, ay: hy + A.coxa + A.canela, s: 1, a, lado: true, itens }));
  ctx.tint = null;
  // perna próxima
  out.push(perna(ctx, C, A, K, near, { hx: 0, hy, kx: 0, ky: hy + A.coxa, ay: hy + A.coxa + A.canela, s: 1, a, lado: true, itens }));

  // tronco
  let T = `<g id="${ctx.id('tronco')}" data-pivot="0,${n(hy)}" transform="${troncoT}">`;
  T += ctx.part('pescoco', rr(-0.08 * h, A.chinY - 0.14 * h, 0.2 * h, A.pescoco + 0.26 * h, 0.06 * h), K.peleS, mix(K.peleS, '#000000', 0.12), { noRim: true });
  // itens de cinto do lado distante ficam atrás do torso
  for (const it of itens[`cinto-${far}`] ?? []) T += `<g transform="translate(${n(d * 0.18)},${n(beltY + h * 0.05)}) rotate(${n(rotCinto(it))})">${desenharItem(ctx, it, escala)}</g>`;
  const corT = tun?.cor ?? K.camisa ?? K.pele;
  const y0 = oy - 0.04 * h;
  const front = d * 0.55, back = -d * 0.45;
  // vestido com cauda/fenda: a frente abre e mostra a perna; atrás o tecido arrasta
  const arrasto = (tun?.cauda ?? 0) * h;
  const barraDeVestido = arrasto || tun?.fenda
    ? `C${n(front * 1.0)},${n(hy + 0.35 * h)} ${n(front * 0.5)},${n(hy + A.coxa * 0.9)} ${n(tun.fenda ? front * 0.12 : front * 1.1)},${n(hemY)} Q${n(back * 1.2 - arrasto * 0.5)},${n(hemY + 0.05 * h)} ${n(back * 1.2 * flare - arrasto)},${n(hemY + 0.02 * h)} C${n(back * 1.2 * flare - arrasto * 0.45)},${n(hemY - 0.22 * h)} ${n(back * 1.35 - arrasto * 0.12)},${n(hy + A.coxa * 0.9)} ${n(back * 1.04)},${n(hy)}`
    : null;
  const torsoD = ctx.prim
    ? `M${n(back)},${n(y0)} L${n(front * 0.9)},${n(y0)} L${n(front)},${n(hy)} L${n(front * 1.12)},${n(hemY)} ${hemPath(back * 1.15, front * 1.12, hemY, tun?.barra === 'rasgada', true, 9)} L${n(back)},${n(hy)} Z`
    : `M${n(back * 0.95)},${n(y0)} C${n(back * 0.2)},${n(y0 - 0.08 * h)} ${n(front * 0.6)},${n(y0 - 0.06 * h)} ${n(front * 0.82)},${n(y0 + 0.06 * h)} C${n(front * 1.08)},${n(y0 + 0.24 * h)} ${n(front * 1.04)},${n(y0 + 0.56 * h)} ${n(front * 0.86)},${n(waistY)} C${n(front * 0.84)},${n(waistY + 0.16 * h)} ${n(front * 0.92)},${n(hy - 0.1 * h)} ${n(front * 0.92)},${n(hy)} ${barraDeVestido ?? `L${n(front * 1.1 * flare)},${n(hemY)} ${hemPath(back * 1.18 * flare, front * 1.1 * flare, hemY, tun?.barra === 'rasgada' && !tun?.fenda, false, 9)} L${n(back * 1.02)},${n(hy)}`} C${n(back * 1.12)},${n(hy - 0.2 * h)} ${n(back * 0.95)},${n(waistY + 0.1 * h)} ${n(back * 0.88)},${n(waistY)} C${n(back * 1.04)},${n(oy + 0.4 * h)} ${n(back * 1.1)},${n(oy + 0.15 * h)} ${n(back * 0.95)},${n(y0)} Z`;
  T += camadas(ctx, C, A, G);
  T += ctx.part('torso', torsoD, corT, SOMBRA(corT), { tex: 'tecido', padrao: tun?.padrao ? padrao(ctx, tun.padrao, tun.corPadrao ?? '#c9a24a') : null,
    inner: !ctx.prim && tun ? ctx.stroke(`M${n(front * 0.3)},${n(hy + 0.1 * h)} C${n(front * 0.32)},${n(hy + 0.3 * h)} ${n(front * 0.36)},${n(hemY - 0.15 * h)} ${n(front * 0.42)},${n(hemY - 0.05 * h)}`, ctx.iw, SOMBRA(corT)) : '' });
  if (!tun) T += ctx.part('quadril', rr(back * 1.02, waistY + 0.08 * h, front * 0.92 - back * 1.02, hy - waistY + 0.2 * h, 0.08 * h), K.calca, SOMBRA(K.calca), { tex: 'tecido' });
  for (const arm of C.armadura ?? []) if (arm.tipo === 'peitoral') {
    const top = oy + 0.02 * h, bot = waistY + 0.12 * h;
    T += ctx.part('peitoral', `M${n(back * 0.9)},${n(top)} C${n(0)},${n(top - 0.06 * h)} ${n(front * 0.7)},${n(top - 0.04 * h)} ${n(front * 0.88)},${n(top + 0.06 * h)} C${n(front * 1.1)},${n(top + 0.3 * h)} ${n(front * 1.04)},${n(bot - 0.2 * h)} ${n(front * 0.92)},${n(bot)} L${n(back * 0.9)},${n(bot)} Z`, arm.cor, SOMBRA(arm.cor), { tex: arm.material === 'metal' ? 'metal' : 'couro' });
  }
  T += corpete(ctx, C, A, G) + casaco(ctx, C, A, G);
  if (roupa.cinto?.tipo === 'faixa') T += faixa(ctx, C, A, G);
  else if (roupa.cinto) {
    const bh = 0.15 * h;
    T += ctx.part('cinto', `M${n(back * 0.92)},${n(beltY - bh / 2)} L${n(front * 0.9)},${n(beltY - bh / 2 - 0.02 * h)} L${n(front * 0.92)},${n(beltY + bh / 2 - 0.02 * h)} L${n(back * 0.94)},${n(beltY + bh / 2)} Z`, K.cinto, SOMBRA(K.cinto), { tex: 'couro' });
    T += ctx.part('fivela', rr(front * 0.78, beltY - bh * 0.62, 0.07 * h, bh * 1.24, 2 * escala), K.fivela, SOMBRA(K.fivela), { lw: ctx.iw * 1.3 });
  }
  for (const it of itens[`cinto-${near}`] ?? []) T += `<g transform="translate(${n(-d * 0.02)},${n(beltY + h * 0.05)}) rotate(${n(rotCinto(it))})">${desenharItem(ctx, it, escala)}</g>`;
  T += bandoleira(ctx, C, A, G);
  if (capa && (capa.capuz ?? 'abaixado') !== 'nenhum') {
    const by = oy + (capa.comprimento === 'ombros' ? 0.6 : 0.3) * h;
    T += ctx.part('capuz', fixPath(`M${n(back * 1.15)},${n(oy - 0.1 * h)} C${n(back * 0.6)},${n(oy - 0.24 * h)} ${n(front * 0.2)},${n(oy - 0.16 * h)} ${n(front * 0.62)},${n(oy - 0.02 * h)} C${n(front * 0.9)},${n(oy + 0.08 * h)} ${n(front * 0.92)},${n(oy + 0.2 * h)} ${n(front * 0.82)},${n(by)} ${hemPath(back * 1.1, front * 0.82, by, true, ctx.prim, 17)} C${n(back * 1.3)},${n(oy + 0.1 * h)} ${n(back * 1.3)},${n(oy)} ${n(back * 1.15)},${n(oy - 0.1 * h)} Z`), capa.cor, SOMBRA(capa.cor), { tex: 'tecido' });
  }
  for (const it of itens.pescoco ?? []) T += `<g transform="translate(${n(front * 0.7)},${n(oy + 0.22 * h)})">${desenharItem(ctx, it, escala)}</g>`;
  T += cachecol(ctx, C, A, G) + adornos(ctx, C, A, G) + gargantilha(ctx, C, A, G);
  const hd = cabeca(ctx, C, A, 'lado', opts.expressao);
  const capuz = capuzLevantado(ctx, C, A, 'lado');
  ctx.junta('cabeca', 'tronco', [0.04 * h, A.chinY + 0.04 * h]);
  T += `<g id="${ctx.id('cabeca')}" data-pivot="${n(0.04 * h)},${n(A.chinY + 0.04 * h)}" transform="translate(${n(-0.02 * h)},${n(A.chinY)}) rotate(${n(a('cabeca') + hd.inclinacao)},${n(0.06 * h)},${n(0.04 * h)})">${capuz.tras}${hd.svg}${capuz.frente}${elmo(ctx, A, C, 'lado')}</g>`;
  // braço próximo
  T += braco(ctx, C, A, K, near, { lado: true, sx: 0, sy, s: 1, a, itens, P, costas: false, acumuloBase: (raiz.rot ?? 0) + a('tronco'), escala });
  for (const arm of C.armadura ?? []) if (arm.tipo === 'ombreiras') T += `<g transform="rotate(${n(a('ombro' + near))},0,${n(sy)})">` + ctx.part(`ombreira-${near}`, `M${n(-A.bracoW)},${n(sy + 0.12 * h)} C${n(-A.bracoW)},${n(sy - 0.18 * h)} ${n(A.bracoW)},${n(sy - 0.18 * h)} ${n(A.bracoW)},${n(sy + 0.12 * h)} Z`, arm.cor, SOMBRA(arm.cor), { tex: arm.material === 'metal' ? 'metal' : 'couro' }) + '</g>';
  T += '</g>';
  out.push(T);
  const rt = `translate(${n((raiz.dx ?? 0) * h)},${n(dyRaiz(raiz, A))}) rotate(${n(raiz.rot ?? 0)},0,${n(hy)})`;
  return `<g id="${ctx.id('raiz')}" data-pivot="0,${n(hy)}" transform="${rt}">${out.join('\n')}</g>`;
}

export { PX_POR_CM };
