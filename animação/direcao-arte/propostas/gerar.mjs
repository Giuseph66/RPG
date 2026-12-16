// Gera as 3 propostas de identidade visual (A, B, C) a partir de UM template.
// Mesmo personagem neutro, mesma pose, mesmo rig, mesmo cenário-base.
// Cada proposta move um eixo em relação à linha de base:
//   A = geometria (formas primitivas)   B = textura/detalhe   C = sombra/luz
// Uso: node gerar.mjs  → escreve proposta-X.svg (cena) e proposta-X-personagem.svg

import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = dirname(fileURLToPath(import.meta.url));
const W = 400, H = 640;

// ---------- paleta do personagem neutro (proposta, não é personagem de jogador)
const P = {
  line: '#2b211c',
  skin: '#e2b48e', skinS: '#c08d6e',
  hair: '#5b3b29', hairS: '#432a1d', brow: '#3a261b', eye: '#1c1512',
  tunic: '#66745a', tunicS: '#4f5b46',
  cape: '#7c5a3d', capeS: '#5f442e',
  pants: '#4d4541', pantsS: '#3a3431',
  leather: '#4f3626', leatherS: '#3b281c',
  belt: '#3e2b20', beltS: '#2e2018',
  brass: '#c79a45', brassS: '#9c7432',
  glass: '#f2d27e',
  wood: '#8c6643', woodS: '#6c4d32',
  metal: '#9aa5ab', metalS: '#76828a',
};

// ---------- estilos
const BASE = { geo: 'suave', detail: 1, light: 'base' };
const STYLES = {
  A: { ...BASE, geo: 'primitiva', nome: 'A — Geometria primitiva',
       resumo: 'Formas puras (círculo, trapézio, cápsula). Mão-luva, pé-bloco, 3 dentes na barra.' },
  B: { ...BASE, detail: 2, nome: 'B — Textura e equipamento',
       resumo: 'Mesma forma da base; costuras, grão de couro, veio da madeira, rebites, brilho no metal.' },
  C: { ...BASE, light: 'atmos', nome: 'C — Sombra e luz atmosférica',
       resumo: 'Mesma forma e detalhe da base; sombra fria maior, luz de recorte quente, brilho da lanterna, névoa.' },
};

// ---------- utilidades
const rr = (x, y, w, h, r) => `M${x + r},${y} H${x + w - r} A${r},${r} 0 0 1 ${x + w},${y + r} V${y + h - r} A${r},${r} 0 0 1 ${x + w - r},${y + h} H${x + r} A${r},${r} 0 0 1 ${x},${y + h - r} V${y + r} A${r},${r} 0 0 1 ${x + r},${y} Z`;
const ell = (cx, cy, rx, ry) => `M${cx - rx},${cy} A${rx},${ry} 0 1 0 ${cx + rx},${cy} A${rx},${ry} 0 1 0 ${cx - rx},${cy} Z`;
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');

function makeCtx(S) {
  const defs = [];
  let n = 0;
  const LW = S.geo === 'primitiva' ? 4.2 : 3.6;     // contorno externo
  const IW = LW * 0.55;                             // linha interna
  const atmos = S.light === 'atmos';
  const off = atmos ? [10, 8] : [6, 5];             // luz vem de cima-esquerda
  const shade = (c) => (atmos ? mix(c, '#2f3157', 0.32) : c);
  const rim = '#ffcf8a';

  // parte sombreada: base + crescente de sombra + (C) recorte de luz + (B) textura + contorno
  function part(id, d, fill, fillS, opt = {}) {
    const k = `s${++n}`;
    defs.push(`<path id="${k}" d="${d}"/>`);
    defs.push(`<clipPath id="c${k}"><use href="#${k}"/></clipPath>`);
    let g = `<g id="${id}"${opt.pivot ? ` data-pivot="${opt.pivot}"` : ''}>`;
    g += `<use href="#${k}" fill="${shade(fillS)}"/>`;
    g += `<g clip-path="url(#c${k})"><use href="#${k}" fill="${fill}" transform="translate(${-off[0]},${-off[1]})"/>`;
    if (opt.tex && S.detail >= 2) g += `<use href="#${k}" fill="url(#tx-${opt.tex})"/>`;
    if (atmos && !opt.noRim) {
      defs.push(`<mask id="m${k}" maskUnits="userSpaceOnUse" x="-2000" y="-2000" width="4000" height="4000"><use href="#${k}" fill="#fff"/><use href="#${k}" fill="#000" transform="translate(3.5,3)"/></mask>`);
      g += `<use href="#${k}" fill="${rim}" opacity=".75" mask="url(#m${k})"/>`;
    }
    if (opt.inner) g += opt.inner;
    g += `</g><use href="#${k}" fill="none" stroke="${P.line}" stroke-width="${opt.lw ?? LW}" stroke-linejoin="round"/>`;
    if (opt.over) g += opt.over;
    return g + '</g>';
  }
  const line = (d, w = IW, c = P.line, extra = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
  const stitch = (d, c = '#d8c39a') => (S.detail >= 2 ? line(d, 1.3, c, 'stroke-dasharray="3 3" opacity=".8"') : '');
  return { defs, part, line, stitch, LW, IW, atmos, off };
}

// ---------- personagem
function personagem(S, ctx) {
  const { part, line, stitch, IW, atmos } = ctx;
  const prim = S.geo === 'primitiva';
  const D2 = S.detail >= 2;
  const o = [];

  // CAPA (camada de trás)
  const capeD = prim
    ? 'M152,214 L248,214 L282,444 L250,434 L222,448 L200,436 L178,448 L150,434 L118,444 Z'
    : 'M150,214 C128,244 118,330 116,444 L132,430 L144,450 L160,432 L176,452 L200,436 L224,452 L240,432 L256,450 L268,430 L284,444 C282,330 272,244 250,214 Z';
  o.push(part('capa', capeD, P.cape, P.capeS, { tex: 'tecido',
    inner: D2 ? line('M128,300 C126,350 124,390 124,430', 1.2, P.capeS) + line('M272,300 C274,350 276,390 276,430', 1.2, P.capeS) : '',
    over: stitch(prim ? '' : 'M122,436 L132,424 L144,442 L160,424') + stitch('M278,436 L268,424 L256,442 L240,424') }));

  // PERNAS: coxa (calça) > canela (bota) > pé
  for (const side of ['R', 'L']) {
    const s = side === 'R' ? -1 : 1;              // R = direita do personagem = esquerda da tela
    const cx = 200 + s * 17;
    const thigh = rr(cx - 16, 378, 32, 98, 8);
    const shaft = prim ? rr(cx - 16, 466, 32, 86, 4) : rr(cx - 15.5, 468, 31, 82, 6);
    const cuff = prim ? rr(cx - 18, 462, 36, 12, 3) : 'M' + (cx - 18) + ',466 Q' + cx + ',458 ' + (cx + 18) + ',466 L' + (cx + 17) + ',478 Q' + cx + ',472 ' + (cx - 17) + ',478 Z';
    const foot = prim
      ? rr(cx - 21 + s * 3, 546, 42, 20, 6)
      : `M${cx - 18 + s * 3},548 L${cx + 18 + s * 3},548 C${cx + 24 + s * 3},548 ${cx + 26 + s * 3},556 ${cx + 25 + s * 3},566 L${cx - 25 + s * 3},566 C${cx - 26 + s * 3},556 ${cx - 24 + s * 3},548 ${cx - 18 + s * 3},548 Z`;
    const laces = prim ? '' : line(`M${cx - 8},492 L${cx + 8},500 M${cx + 8},492 L${cx - 8},500 M${cx - 8},508 L${cx + 8},516 M${cx + 8},508 L${cx - 8},516`, IW * 0.9, '#2a1d15');
    o.push(`<g id="perna-${side}" data-pivot="${cx},380">`
      + part(`coxa-${side}`, thigh, P.pants, P.pantsS, { tex: 'tecido', pivot: `${cx},380`,
          inner: D2 ? line(`M${cx - 4},420 L${cx + 6},428`, 1.2, P.pantsS) : '' })
      + `<g id="canela-${side}" data-pivot="${cx},470">`
      + part(`bota-${side}`, shaft, P.leather, P.leatherS, { tex: 'couro', inner: laces })
      + `<g id="pe-${side}" data-pivot="${cx},552">` + part(`pe-${side}-forma`, foot, P.leather, P.leatherS, { tex: 'couro',
          inner: D2 ? line(`M${cx - 22 + s * 3},560 L${cx + 22 + s * 3},560`, 1.2, '#2a1d15', 'stroke-dasharray="2 2"') : '' }) + '</g>'
      + part(`dobra-bota-${side}`, cuff, mix(P.leather, '#ffffff', 0.08), P.leatherS, { tex: 'couro' })
      + '</g></g>');
  }

  // PESCOÇO
  o.push(part('pescoco', rr(189, 186, 22, 32, 6), P.skinS, mix(P.skinS, '#000000', 0.12), { noRim: true }));

  // TORSO: túnica > cinto > bolsa > lanterna
  const tunicD = prim
    ? 'M156,212 L244,212 L248,322 L258,396 L230,388 L200,400 L170,388 L142,396 L152,322 Z'
    : 'M158,213 C172,207 228,207 242,213 C249,240 251,290 241,322 L254,396 L238,388 L226,400 L212,390 L200,402 L188,390 L174,400 L162,388 L146,396 L159,322 C149,290 151,240 158,213 Z';
  const tunicIn = (prim ? '' : line('M176,340 C178,360 176,378 172,392', IW, P.tunicS) + line('M224,340 C222,360 224,378 228,392', IW, P.tunicS))
    + (D2 ? line('M200,252 L200,312', 1.1, P.tunicS, 'stroke-dasharray="3 3"') : '');
  let torso = '<g id="torso" data-pivot="200,320">';
  torso += part('tunica', tunicD, P.tunic, P.tunicS, { tex: 'tecido', inner: tunicIn,
    over: stitch(prim ? '' : 'M150,390 L162,382 L174,394 L188,384 L200,396 L212,384 L226,394 L238,382 L250,390') });
  torso += part('cinto', prim ? rr(151, 315, 98, 14, 2) : 'M152,316 Q200,322 248,316 L249,330 Q200,336 151,330 Z', P.belt, P.beltS, { tex: 'couro',
    over: D2 ? '<g fill="#cfa24e">' + [160, 172, 228, 240].map((x) => `<circle cx="${x}" cy="${324 + (prim ? -2 : 1)}" r="1.6"/>`).join('') + '</g>' : '' });
  torso += part('fivela', rr(192, 313, 16, 19, 3), P.brass, P.brassS, { lw: IW * 1.4,
    inner: `<rect x="197" y="318" width="6" height="9" rx="1" fill="${P.belt}"/>` + (D2 ? line('M194,316 L196,330', 1.5, '#fff3c4', 'opacity=".7"') : '') });
  // bolsa (lado direito do personagem)
  torso += '<g id="bolsa" data-pivot="171,330">' + part('bolsa-corpo', prim ? rr(158, 330, 26, 28, 4) : 'M158,332 L184,332 L185,352 C185,358 181,361 176,361 L166,361 C161,361 157,358 157,352 Z', P.leather, P.leatherS, { tex: 'couro' })
    + part('bolsa-aba', prim ? rr(156, 328, 30, 12, 3) : 'M156,328 L186,328 L186,338 C186,344 178,347 171,347 C164,347 156,344 156,338 Z', mix(P.leather, '#ffffff', 0.06), P.leatherS, { tex: 'couro',
      over: `<circle cx="171" cy="${prim ? 336 : 342}" r="2.4" fill="${P.brass}" stroke="${P.line}" stroke-width="1.2"/>` + stitch('M159,331 L183,331') }) + '</g>';
  // lanterna (lado esquerdo do personagem)
  let lant = '<g id="lanterna" data-pivot="225,329">' + line('M225,329 L225,340', IW * 1.2);
  lant += part('lanterna-topo', prim ? rr(216, 338, 18, 6, 2) : 'M219,338 L231,338 L235,345 L215,345 Z', P.brass, P.brassS, { lw: IW * 1.4 });
  lant += part('lanterna-vidro', rr(217, 344, 16, 20, 3), P.glass, mix(P.glass, P.brassS, 0.45), { lw: IW * 1.4, noRim: true,
    inner: line('M225,345 L225,363', IW, P.brassS) + (D2 ? line('M220,347 L220,358', 1.4, '#fff8de', 'opacity=".9"') : '') });
  lant += part('lanterna-base', rr(215, 363, 20, 5, 2), P.brass, P.brassS, { lw: IW * 1.4 });
  torso += lant + '</g></g>';
  o.push(torso);

  // BRAÇOS: braço > antebraço > mão (> cajado na mão R)
  for (const side of ['R', 'L']) {
    const s = side === 'R' ? -1 : 1;
    const sx = 200 + s * 42, sy = 222;
    const a1 = -s * 8, a2 = -s * 4;              // abertura leve do corpo
    const upper = prim ? rr(-13, -8, 26, 84, 13) : 'M-14,-6 C-14,-14 14,-14 14,-6 L12,72 C12,80 -12,80 -12,72 Z';
    const fore = prim ? rr(-11, -6, 22, 68, 11) : 'M-11,-4 L11,-4 L10,58 C10,64 -10,64 -10,58 Z';
    const bracer = prim ? rr(-13, 20, 26, 30, 4) : 'M-13,18 L13,18 L12,50 L-12,50 Z';
    const hand = prim ? ell(0, 10, 13, 13)
      : `M-11,0 C-14,10 -11,23 0,23 C11,23 14,11 11,0 Z`;
    const thumb = prim ? '' : ell(-s * 10, 5, 5, 7);
    let staff = '';
    if (side === 'R') {
      // cajado: vertical no mundo, compensa rotação acumulada do braço
      const sd = prim ? rr(-5, -262, 10, 462, 5)
        : 'M-4,-252 C-6,-200 -3,-120 -5,-40 C-6,40 -4,120 -4,198 L4,198 C4,120 6,40 5,-40 C4,-120 6,-200 4,-252 Z';
      const knob = prim ? ell(0, -262, 11, 12) : 'M-10,-252 C-14,-266 -6,-280 2,-276 C12,-272 13,-258 7,-250 C3,-246 -6,-246 -10,-252 Z';
      staff = `<g id="cajado" data-pivot="0,10" transform="rotate(${-(a1 + a2)})">`
        + part('cajado-haste', sd, P.wood, P.woodS, { tex: 'madeira', lw: ctx.LW * 0.9,
          inner: D2 ? line('M-1,-200 C0,-150 -2,-90 0,-30 M1,40 C2,90 0,150 1,190', 1.1, P.woodS) : '' })
        + part('cajado-no', knob, P.wood, P.woodS, { tex: 'madeira' })
        + part('cajado-amarra', prim ? rr(-7, -236, 14, 16, 2) : 'M-7,-238 L7,-238 L8,-220 L-8,-220 Z', P.cape, P.capeS, { lw: IW * 1.4,
          inner: line('M-7,-232 L7,-232 M-8,-226 L8,-226', 1, P.capeS) })
        + '</g>';
    }
    o.push(`<g id="braco-${side}" transform="translate(${sx},${sy}) rotate(${a1})" data-pivot="${sx},${sy}">`
      + part(`braco-sup-${side}`, upper, P.tunic, P.tunicS, { tex: 'tecido' })
      + `<g id="antebraco-${side}" transform="translate(0,72) rotate(${a2})" data-pivot="0,72">`
      + part(`antebraco-${side}-pele`, fore, P.skin, P.skinS)
      + part(`bracadeira-${side}`, bracer, P.leather, P.leatherS, { tex: 'couro',
          inner: D2 ? '<g fill="#b9c2c6">' + [26, 36, 44].map((y) => `<circle cx="${-s * 7}" cy="${y}" r="1.6"/>`).join('') + '</g>' : line('M-12,34 L12,34', IW * 0.8, '#2a1d15') })
      + `<g id="mao-${side}" transform="translate(0,58)" data-pivot="0,0">` + staff
      + (thumb ? part(`polegar-${side}`, thumb, P.skin, P.skinS, { lw: IW * 1.5 }) : '')
      + part(`mao-${side}-forma`, hand, P.skin, P.skinS, { inner: prim ? '' : line(`M${-s * 3},10 L${s * 8},10`, IW * 0.7, P.skinS) })
      + '</g></g></g>');
  }

  // CAPUZ ABAIXADO (gola), à frente dos ombros
  const cowl = prim
    ? 'M154,214 L200,200 L246,214 L250,244 L224,240 L200,254 L176,240 L150,244 Z'
    : 'M156,214 C168,200 186,196 200,206 C214,196 232,200 244,214 C250,226 250,238 246,248 L234,240 L222,254 L210,243 L200,258 L190,243 L178,254 L166,240 L154,248 C150,238 150,226 156,214 Z';
  o.push(part('capuz', cowl, P.cape, P.capeS, { tex: 'tecido',
    inner: prim ? '' : line('M186,212 C190,222 196,228 200,230 C204,228 210,222 214,212', IW, P.capeS),
    over: stitch(prim ? '' : 'M158,244 L166,236 L178,249 L190,239 L200,252 L210,239 L222,249 L234,236 L242,244') }));

  // CABEÇA: orelhas > crânio > rosto (olhos, sobrancelhas, nariz, boca) > cabelo
  const headD = prim ? ell(200, 150, 47, 48)
    : 'M200,102 C231,102 248,124 247,152 C246,177 227,198 200,198 C173,198 154,177 153,152 C152,124 169,102 200,102 Z';
  const hairD = prim
    ? 'M152,150 C150,112 172,98 200,98 C228,98 250,112 248,150 C240,128 222,120 200,120 C178,120 160,128 152,150 Z'
    : 'M152,152 C147,112 170,93 201,95 C233,96 254,114 248,152 C242,140 238,130 231,124 C225,135 211,133 203,124 C194,135 178,135 171,127 C165,135 158,143 152,152 Z';
  const hairIn = prim ? '' : line('M176,108 C186,104 196,104 204,108', IW * 0.8, P.hairS) + (D2 ? line('M214,104 C222,106 230,112 234,118 M166,116 C170,112 174,110 178,109', 1.2, P.hairS) : '');
  let head = '<g id="cabeca" data-pivot="200,196">';
  head += part('orelha-R', ell(154, 156, 7, 10), P.skin, P.skinS, { lw: IW * 1.5 });
  head += part('orelha-L', ell(246, 156, 7, 10), P.skin, P.skinS, { lw: IW * 1.5 });
  head += part('cranio', headD, P.skin, P.skinS);
  head += '<g id="rosto">';
  head += `<g id="olhos"><ellipse id="olho-R" cx="183" cy="157" rx="3.6" ry="5" fill="${P.eye}"/><ellipse id="olho-L" cx="217" cy="157" rx="3.6" ry="5" fill="${P.eye}"/></g>`;
  head += `<g id="sobrancelhas">${line('M175,143 Q183,139 191,142', 3.4, P.brow)}${line('M209,142 Q217,139 225,143', 3.4, P.brow)}</g>`;
  head += `<g id="nariz">${prim ? line('M199,168 L202,168', 2.6, P.skinS) : line('M200,161 Q205,170 199,173', 2.4, P.skinS)}</g>`;
  head += `<g id="boca">${line('M192,181 Q200,186 208,181', 2.8, '#5a2e22')}</g>`;
  if (atmos) head += `<g id="bochechas" opacity=".35"><ellipse cx="176" cy="172" rx="7" ry="4" fill="#e58b6d"/><ellipse cx="224" cy="172" rx="7" ry="4" fill="#e58b6d"/></g>`;
  head += '</g>';
  head += part('cabelo', hairD, P.hair, P.hairS, { tex: 'cabelo', inner: hairIn });
  head += '</g>';
  o.push(head);

  return `<g id="personagem" data-nome="viajante-neutro" data-proposta="${S.key}">${o.join('\n')}</g>`;
}

// ---------- cenário-base (idêntico nas 3; C recebe tratamento de luz por cima)
function cenario(S, ctx) {
  const { atmos } = ctx;
  const sky = atmos ? 'url(#ceu-c)' : '#cfd9d6';
  const far = atmos ? '#9a8fa6' : '#9fb2a8';
  const mid = atmos ? '#6f6b80' : '#7c9483';
  const ground = atmos ? '#6d6450' : '#8b8a63';
  const groundS = atmos ? '#4e4a43' : '#6f6f4e';
  const L = P.line;
  const pine = (x, y, s, c) => `<path d="M${x},${y - 60 * s} L${x + 16 * s},${y - 30 * s} L${x + 9 * s},${y - 30 * s} L${x + 22 * s},${y} L${x - 22 * s},${y} L${x - 9 * s},${y - 30 * s} L${x - 16 * s},${y - 30 * s} Z" fill="${c}"/>`;
  let g = `<g id="cenario"><rect width="${W}" height="${H}" fill="${sky}"/>`;
  if (atmos) g += '<circle cx="86" cy="300" r="46" fill="#ffe2a6" opacity=".9"/><circle cx="86" cy="300" r="90" fill="#ffd28a" opacity=".25"/>';
  else g += '<g fill="#e9efe9" opacity=".9"><ellipse cx="90" cy="120" rx="44" ry="12"/><ellipse cx="300" cy="80" rx="56" ry="13"/></g>';
  g += `<path d="M0,420 C60,380 120,396 170,386 C230,372 300,392 400,370 L400,480 L0,480 Z" fill="${far}"/>`;
  g += `<g opacity="${atmos ? 0.8 : 1}">` + [[40, 440, 0.9], [70, 446, 0.7], [330, 434, 1], [360, 442, 0.8], [300, 446, 0.6]].map(([x, y, s]) => pine(x, y, s, mid)).join('') + '</g>';
  g += `<path d="M0,452 C80,436 160,448 240,440 C300,434 350,444 400,438 L400,${H} L0,${H} Z" fill="${ground}" stroke="${L}" stroke-width="2.5"/>`;
  // trilha de pedra
  g += `<path d="M150,640 C170,560 190,520 214,470 L232,470 C226,520 238,580 276,640 Z" fill="${atmos ? '#8a7f6a' : '#a89f7d'}"/>`;
  g += '<g fill="none" stroke="' + groundS + '" stroke-width="1.6" stroke-linecap="round">' + ['M190,610 L214,606', 'M202,580 L224,576', 'M208,548 L226,546', 'M214,518 L228,516', 'M218,494 L230,492', 'M176,632 L204,628', 'M232,600 L248,604'].map((d) => `<path d="${d}"/>`).join('') + '</g>';
  // rochas (mais detalhadas que o personagem)
  const rock = (x, y, s) => `<g transform="translate(${x},${y}) scale(${s})"><path d="M-30,0 L-24,-22 L-6,-32 L16,-26 L30,-8 L28,0 Z" fill="${atmos ? '#7b7686' : '#8f9389'}" stroke="${L}" stroke-width="2.5" stroke-linejoin="round"/><path d="M-6,-32 L-2,-12 L-24,-22 M-2,-12 L16,-26 M-2,-12 L28,0" fill="none" stroke="${L}" stroke-width="1.3" opacity=".55"/><path d="M-24,-22 L-6,-32 L-2,-12 Z" fill="#fff" opacity="${atmos ? 0.22 : 0.15}"/></g>`;
  g += rock(330, 560, 1.2) + rock(66, 600, 0.9) + rock(356, 470, 0.55);
  const tuft = (x, y) => `<path d="M${x - 8},${y} L${x - 4},${y - 12} L${x - 1},${y} L${x + 2},${y - 15} L${x + 5},${y} L${x + 9},${y - 10} L${x + 11},${y} Z" fill="${atmos ? '#566246' : '#6c7e4f'}" stroke="${L}" stroke-width="1.3" stroke-linejoin="round"/>`;
  g += [[40, 520], [120, 560], [290, 520], [370, 610], [100, 630], [260, 600]].map(([x, y]) => tuft(x, y)).join('');
  // sombra no chão
  if (atmos) g += '<path d="M168,566 L232,566 L360,600 L300,610 Z" fill="#2c2a40" opacity=".35"/>';
  g += `<ellipse cx="200" cy="567" rx="62" ry="9" fill="${atmos ? '#1e1d2e' : '#3a3a28'}" opacity="${atmos ? 0.45 : 0.3}"/>`;
  return g + '</g>';
}

function atmosFrente() {
  return '<g id="luz-atmosferica" style="mix-blend-mode:screen" pointer-events="none">'
    + '<circle cx="225" cy="354" r="62" fill="url(#brilho-lanterna)"/>'
    + '<path d="M86,300 L400,140 L400,250 Z" fill="#ffd9a0" opacity=".08"/><path d="M86,300 L400,330 L400,410 Z" fill="#ffd9a0" opacity=".07"/>'
    + '</g><rect width="400" height="640" fill="url(#vinheta)" pointer-events="none"/>';
}

function texDefs(ctx) {
  return `<pattern id="tx-tecido" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><line x1="0" y1="0" x2="0" y2="6" stroke="#000" stroke-width="1" opacity=".09"/></pattern>
<pattern id="tx-couro" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="2" cy="3" r=".9" fill="#000" opacity=".18"/><circle cx="6.5" cy="7" r=".7" fill="#fff" opacity=".1"/></pattern>
<pattern id="tx-madeira" width="5" height="22" patternUnits="userSpaceOnUse"><path d="M2.5,0 C1.5,8 3.5,14 2.5,22" stroke="#000" stroke-width=".8" fill="none" opacity=".18"/></pattern>
<pattern id="tx-cabelo" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-20)"><line x1="0" y1="0" x2="0" y2="7" stroke="#000" stroke-width=".8" opacity=".12"/></pattern>
<linearGradient id="ceu-c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5d5a80"/><stop offset=".55" stop-color="#c98f7a"/><stop offset=".78" stop-color="#f2c38d"/></linearGradient>
<radialGradient id="brilho-lanterna"><stop offset="0" stop-color="#ffe3a0" stop-opacity=".75"/><stop offset=".35" stop-color="#ffc870" stop-opacity=".3"/><stop offset="1" stop-color="#ffc870" stop-opacity="0"/></radialGradient>
<radialGradient id="vinheta" cx=".5" cy=".5" r=".75"><stop offset=".6" stop-color="#14122a" stop-opacity="0"/><stop offset="1" stop-color="#14122a" stop-opacity=".45"/></radialGradient>`;
}

function svg(S, { comCenario }) {
  const ctx = makeCtx(S);
  const char = personagem(S, ctx);
  const scene = comCenario ? cenario(S, ctx) : '';
  const front = comCenario && ctx.atmos ? atmosFrente() : (!comCenario && ctx.atmos ? '<circle cx="225" cy="354" r="40" fill="url(#brilho-lanterna)" style="mix-blend-mode:screen"/>' : '');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<title>Proposta ${S.nome}</title>
<defs>${texDefs(ctx)}
${ctx.defs.join('\n')}</defs>
${scene}
${char}
${front}
</svg>`;
}

for (const [key, S] of Object.entries(STYLES)) {
  S.key = key;
  writeFileSync(join(OUT, `proposta-${key}.svg`), svg(S, { comCenario: true }));
  writeFileSync(join(OUT, `proposta-${key}-personagem.svg`), svg(S, { comCenario: false }));
}
writeFileSync(join(OUT, 'estilos.json'), JSON.stringify(Object.fromEntries(Object.entries(STYLES).map(([k, s]) => [k, { nome: s.nome, resumo: s.resumo, geo: s.geo, detail: s.detail, light: s.light }])), null, 2));
console.log('ok');
