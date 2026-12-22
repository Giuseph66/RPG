// Batalha contra o Dragão Vermelho Escarlate — roteiro animado, plano a plano.
// Cada plano é função pura do tempo local; cortes, câmera, atores, efeitos e sons ficam juntos.
import { Palco } from './palco.mjs';
import { Cenario } from './cenario.mjs';
import * as F from './fx.mjs';
import { Hud } from './hud.mjs';
import { PLANOS } from './combate.mjs';
import { clamp, lerp, entre, E, mist, soma, trilha, marcha, resolverPernas } from '/skill/rpg-visual-studio/scripts/lib/anima.mjs';

export const FPS = 24;
const DR = 'dragao-vermelho-escarlate', UR = 'urso-marrom', DX = 3150, PI = Math.PI;
const FRIO = { amb: '#6f74b8', forca: 0.42 };

// ---------------------------------------------------------------- poses numéricas
const G = { // guardas de cada um
  aerendir: { tronco: 6, cabeca: -4, pR: 0.3, pL: -0.34, ag: 0.1, ombroL: -58, cotoveloL: -18, itL: 14, ombroR: 12, cotoveloR: -78 },
  amom: { tronco: 14, cabeca: -10, pR: 0.42, pL: -0.42, ag: 0.17, ombroR: -62, cotoveloR: -46, itR: 48, ombroL: 34, cotoveloL: -62 },
  bromm: { tronco: 8, cabeca: -4, pR: 0.32, pL: -0.32, ag: 0.1, ombroR: -52, cotoveloR: -52, itR: 22, ombroL: 10, cotoveloL: -70 },
  ceelyn: { tronco: 4, cabeca: -2, pR: 0.22, pL: -0.3, ag: 0.06, ombroR: -48, cotoveloR: -52, itR: 12, ombroL: -76, cotoveloL: -26 },
  iris: { tronco: 16, cabeca: -10, pR: -0.12, pL: -0.34, eR: 0.06, eL: 0.2, aR: 40, aL: 55, ag: 0.06, ombroR: -92, cotoveloR: -20, itR: 74, ombroL: 28, cotoveloL: -40 },
  khaeron: { tronco: 10, cabeca: -6, pR: 0.36, pL: -0.36, ag: 0.12, ombroR: -44, cotoveloR: -88, ombroL: 26, cotoveloL: -66 },
  kiran: { tronco: 8, cabeca: -4, pR: 0.36, pL: -0.4, ag: 0.22, ombroR: -62, cotoveloR: -96, ombroL: -96, cotoveloL: -34 },
};
const PE = { aerendir: { ombroL: -26, cotoveloL: -24, itL: 6 }, amom: { ombroR: -6, itR: 165 }, bromm: { ombroR: -34, cotoveloR: -50, itR: 4 }, ceelyn: { ombroR: -34, cotoveloR: -52, itR: 5 }, iris: G.iris, khaeron: {}, kiran: { ombroR: -14, cotoveloR: -30 } };
const OLHA = { cabeca: -24, tronco: -5 };
// deitado de costas: ângulos diretos (livre), sem o apoio de pés que mantém as pernas em pé
const CAIDO = { livre: true, rot: -87, tronco: -3, cabeca: 6, quadrilR: -16, joelhoR: 30, tornozeloR: 18, quadrilL: -2, joelhoL: 6, tornozeloL: 26, ombroR: -22, cotoveloR: -16, ombroL: 20, cotoveloL: -12, punhoR: 0, punhoL: 0, itR: 92, itL: 92 };
const mistN = (a, b, k) => a + (b - a) * k;

export function criar(d, W, H) {
  const P = new Palco(d, W, H), C = new Cenario(), el = P.el, dp = (n) => d.poses['d-' + n].vistas.lado.angulos;
  // Amom em combate: espada curta na mão, fora do cinto
  const am = d.entidades.amom; const esp = am.equipamento.find((e) => /espada/.test(e.item));
  const cinto = am; const emPunho = { ...am, equipamento: [...am.equipamento.filter((e) => e !== esp), { ...esp, encaixe: 'mao-R' }] };
  const armar = (sim) => { el.ent.amom = sim ? emPunho : cinto; };
  const A = el.anat;
  // mistura de qualquer pose com a de caído: k = 0 em pé, k = 1 no chão
  const deita = (id, de, k) => (k <= 0 ? de : mist(resolverPernas(A[id], { itR: 0, itL: 0, rot: 0, ...de }), CAIDO, k));
  const caido = (id, k) => deita(id, G[id], k);

  const respira = (t, k = 1, f = 0) => ({ tronco: Math.sin(t * 2.6 + f) * 1.3 * k, ombroR: Math.sin(t * 2.6 + f + 0.5) * 2 * k, ombroL: Math.sin(t * 2.6 + f + 0.9) * -2 * k, ag: (0.5 + 0.5 * Math.sin(t * 2.6 + f)) * 0.012 * k });
  const heroi = (id, o) => { const r = { expr: 'determinacao', ...o }; r.pose = soma(r.pose ?? G[id], respira(P.t, r.resp ?? 1, id.length)); if (id === 'iris') r.batida = Math.sin(P.t * 34) * 20; return P.ator(id, r); };
  const anda = (id, x, o = {}) => { const m = marcha(A[id], x, { passo: 0.33, apoio: 0.6, alto: 0.09, f: o.f ?? 1 }), b = m.osc * (o.f ?? 1); return { ...PE[id], ...m, tronco: 3, cabeca: -2 + b, ombroL: (PE[id].ombroL ?? 0) + (PE[id].itL ? 5 : 22) * b, ombroR: (PE[id].ombroR ?? 0) - (PE[id].itR && id !== 'amom' ? 5 : 22) * b, ...(id === 'amom' && { itR: undefined }) }; };
  const corre = (id, x, extra = {}) => { const m = marcha(A[id], x, { passo: 0.6, apoio: 0.42, alto: 0.34, corrida: 1 }); return { ...m, tronco: 24, cabeca: -16, ombroR: 4 + 52 * -m.osc, cotoveloR: -82, ombroL: 4 + 52 * m.osc, cotoveloL: -82, ...extra }; };
  const salto = (m) => Math.abs(Math.sin(m.fase * PI * 2)) * 16;

  // dragão sempre vivo: respira, balança cauda, asa e pescoço
  const vivo = (t, k = 1) => ({ corpo: Math.sin(t * 1.5) * 0.9 * k, pescocoA: Math.sin(t * 1.5 + 0.4) * 2.4 * k, pescocoB: Math.sin(t * 1.5 + 1) * 3.6 * k, cabeca: Math.sin(t * 1.5 + 1.6) * 2 * k, asa: Math.sin(t * 1.5) * 2.4 * k, caudaOnda: 13 * k, caudaFase: t * 2.6 });
  const REPD = { dx: 0, dy: 0, corpo: -5, pescocoA: -74, pescocoB: -34, pescocoS: -30, pescocoL: 1, cabeca: 12, mandibula: 3, olho: 1, brilho: 0, caudaA: 172, caudaB: 188, caudaS: -26, caudaFase: 0, caudaOnda: 0, asa: 0, asaAbre: 0.12, asaLonge: 0, dpX: 0.52, dpY: 0, dpR: 0, dlX: 0.22, dlY: 0, dlR: 0, tpX: -0.52, tpY: 0, tpR: 0, tlX: -0.84, tlY: 0, tlR: 0 };
  const D = {}; for (const n of ['parado', 'rugindo', 'voando', 'inspirando', 'sopro', 'garra', 'mordida', 'caido']) D[n] = { ...REPD, ...dp(n) };
  D.alerta = { ...REPD, corpo: -2, pescocoA: -60, pescocoB: 2, cabeca: 14, mandibula: 12, asaAbre: 0.3, asa: -4 };
  // posturas baixas: a cabeça fica no quadro junto com os heróis
  D.rugindo = { ...D.rugindo, corpo: -4, dy: 0, pescocoA: -64, pescocoB: -12, pescocoS: -30, cabeca: -6, mandibula: 40, asaAbre: 0.9, asa: -14 };
  D.recuo = { ...D.rugindo, corpo: -8, pescocoA: -82, pescocoB: -44, cabeca: -26, mandibula: 32, asaAbre: 0.7 };
  D.alto = { ...D.alerta, pescocoA: -82, pescocoB: -26, cabeca: 6, mandibula: 16 };
  D.inspirando = { ...D.inspirando, corpo: -6, pescocoA: -96, pescocoB: -30, pescocoS: -34, cabeca: 6 };
  // tranco ao levar golpe: t0 = instante, f = força
  const tranco = (t, t0, f = 1) => { const u = t - t0; if (u < 0 || u > 0.9) return {}; const k = Math.exp(-u * 6) * Math.sin(u * 24 + 0.9) * f; return { dx: -0.05 * k, corpo: -4 * k, pescocoA: -9 * k, pescocoB: -16 * k, cabeca: -15 * k, mandibula: 20 * Math.abs(k), asa: -7 * k }; };
  const pisca = (t, ...ts) => Math.max(0, ...ts.map((q) => (t >= q && t < q + 0.13 ? 0.4 * (1 - (t - q) / 0.13) : 0)));
  const dragao = (t, pose, o = {}) => { let p = soma(pose, vivo(P.t, o.vida ?? 1)); for (const h of o.golpes ?? []) p = soma(p, tranco(t, h[0], h[1] ?? 1)); p.olho = clamp(p.olho, 0.04, 1); p.mandibula = Math.max(2, p.mandibula); return P.ator(DR, { x: DX, vista: 'lado-esq', z: -45, branco: pisca(t, ...(o.golpes ?? []).map((h) => h[0])), ...o, pose: p }); };
  const cam = (t, ks) => ({ x: trilha(t, ks.map(([a, x, , , e]) => [a, x, e])), y: trilha(t, ks.map(([a, , y, , e]) => [a, y, e])), z: trilha(t, ks.map(([a, , , z, e]) => [a, z, e])) });
  const treme = (t, ...l) => l.reduce((s, [t0, f, dur = 0.5]) => s + (t >= t0 && t < t0 + dur ? f * (1 - (t - t0) / dur) ** 2 : 0), 0);
  const FOGUINHOS = [[560, -60, 46], [820, 70, 60], [1240, -70, 52], [1430, 60, 64], [1700, -30, 50], [2050, 90, 58]];
  const flechasNoDragao = (q, n) => { for (let i = 0; i < n; i++) P.fx(-40 + i, (c) => F.flecha(c, [q.peito[0] + 10 + i * 34, q.peito[1] - 20 + i * 62], 0.12 - i * 0.2, 130, { fincada: 1 })); };
  const abrir = (c, t, tg, cm, o = {}) => { P.comecar(c, cm, tg, { ...FRIO, ...o.luz }); C.fundo(P, tg, { calor: o.calor ?? 0 }); if (o.brasido) P.fx(-60, (k) => F.brasido(k, FOGUINHOS, tg, o.brasido)); };
  const fechar = (tg, o = {}) => { P.render(); o.sobre?.(P.ctx); C.primeiro(P, tg, { brasas: o.brasas ?? 0, vento: o.vento ?? 0 }); o.frente?.(P.ctx); P.acabamento(o); };

  const planos = [];
  const plano = (nome, dur, f, sons = []) => planos.push({ nome, dur, f, sons });

  // ================================================================ 1. CAMINHADA
  const FILA = [['aerendir', 1180, -30], ['amom', 960, 60], ['khaeron', 760, -44], ['ceelyn', 575, 40], ['bromm', 385, -20], ['kiran', 190, 66], ['iris', 690, -70]];
  plano('caminhada', 5.4, (c, t, tg) => {
    const an = t < 3.5 ? t * 250 : 875 + 125 * E.out(entre(t, 3.5, 4.4)) * 1.0, f = 1 - E.io(entre(t, 3.6, 4.3)), ol = E.io(entre(t, 4.2, 4.8)); armar(false);
    abrir(c, t, tg, cam(t, [[0, 420, -560, 0.7], [3.6, 1240, -420, 0.92, 'io'], [5.4, 1330, -450, 0.98, 'io']]));
    for (const [id, x, y] of FILA) { const X = x - 300 + an; heroi(id, { x: X, y, voo: id === 'iris' ? 190 + 26 * Math.sin(tg * 2.2) : 0, resp: 0.4, pose: mist(id === 'iris' ? { ...G.iris, tronco: 8, ombroR: -20, itR: 60 } : anda(id, X, { f }), { ...PE[id], ...OLHA, ...(id === 'iris' && { ...G.iris, tronco: -4, cabeca: -26 }), ...(id === 'amom' && { itR: undefined }) }, ol), pano: { vento: 9 * f + 3 + 26 * Math.exp(-((t - 4.5) ** 2) * 9), onda: 6 }, expr: t < 4.4 ? (id === 'ceelyn' || id === 'iris' ? 'alegria' : 'neutra') : 'surpresa' }); }
    const s = entre(t, 3.3, 5.0);
    fechar(tg, { preto: 1 - E.out(entre(t, 0, 1.1)), faixa: 1, sobre: (k) => { if (s <= 0 || s >= 1) return; P.tela(k); const x = lerp(2900, -1100, s); k.save(); k.translate(x, P.CY + 100); k.scale(1.7, P.vert ? 1.7 : 1); const g = k.createRadialGradient(0, 0, 100, 0, 0, 720); g.addColorStop(0, 'rgba(5,2,18,.82)'); g.addColorStop(0.6, 'rgba(5,2,18,.6)'); g.addColorStop(1, 'rgba(5,2,18,0)'); k.fillStyle = g; k.fillRect(-900, -900, 1800, 1800); k.restore(); } });
  }, [[0, 'ambiente'], [3.2, 'sombra'], ...Array.from({ length: 10 }, (_, i) => [0.4 + i * 0.32, 'passo'])]);

  // ================================================================ 2. ROSTOS
  plano('rostos', 2.3, (c, t, tg) => {
    abrir(c, t, tg, { ...cam(t, [[0, 1160, -440, 1.95], [0.55, 1180, -440, 2.0], [0.8, 850, -430, 2.0, 'io'], [1.35, 835, -430, 2.05], [1.6, 520, -430, 2.0, 'io'], [2.3, 505, -430, 2.1]]), treme: 3 + 9 * entre(t, 1.2, 2.3) });
    const l = [['aerendir', 1150, 0], ['khaeron', 840, 10], ['amom', 1010, 30], ['ceelyn', 500, 10], ['kiran', 660, -10], ['bromm', 330, 30]];
    for (const [id, x, y] of l) heroi(id, { x, y, ocultar: id === 'ceelyn' || id === 'bromm' ? ['mao-R'] : undefined, pose: { ...PE[id], ...OLHA, cabeca: -16, ...(id === 'ceelyn' && { ombroR: -44, itR: 20 }), ...(id === 'amom' && { itR: undefined }) }, expr: { aerendir: 'desconfianca', khaeron: 'raiva', ceelyn: 'surpresa' }[id] ?? 'surpresa', pano: { vento: 12 + 20 * t, onda: 8 }, luz: { rim: '#ff8a5c', rimF: 0.65 * entre(t, 0.8, 2.2) + 0.3, dir: 1 } });
    fechar(tg, { faixa: 1, sobre: (k) => { P.camera(k); for (let i = 0; i < 26; i++) { const y = -1100 + ((F.h01(i, 1) * 1100 + t * (900 + 500 * F.h01(i, 2))) % 1200), x = 250 + F.h01(i, 3) * 1200, r = 4 + 9 * F.h01(i, 4); k.fillStyle = '#7a72b8'; k.strokeStyle = '#1a1024'; k.lineWidth = 2.5; k.beginPath(); k.rect(x, y, r * 1.5, r); k.fill(); k.stroke(); } } });
  }, [[0.55, 'zunido'], [1.35, 'zunido'], [0.9, 'tremor']]);

  // ================================================================ 3. QUEDA E RUGIDO
  plano('queda', 4.7, (c, t, tg) => {
    const q = 0.8, cai = E.in(entre(t, 0, q)), pou = entre(t, q, q + 0.9), amassa = Math.exp(-Math.max(0, t - q) * 5) * (t > q ? 1 : 0), rug = E.io(entre(t, 2.05, 2.4)) * (1 - E.io(entre(t, 4.35, 4.7)));
    let p = mist({ ...D.voando, asa: -30 }, D.alerta, E.volta(pou)); p = mist(p, D.rugindo, rug); if (t < q) p.dy = -3.4 * (1 - cai) - 0.25; else p.dy = (p.dy ?? 0) + 0.24 * amassa; if (rug > 0) { p.mandibula += Math.sin(t * 60) * 2.4 * rug; p.cabeca += Math.sin(t * 47) * 1.6 * rug; }
    abrir(c, t, tg, { ...cam(t, [[0, 2050, -880, 0.5], [q, 2050, -760, 0.5], [1.9, 2050, -780, 0.52, 'out'], [2.5, 1700, -1230, 0.9, 'forte'], [4.7, 1640, -1240, 0.98, 'lin']]), treme: treme(t, [q, 62, 1.1]) + 15 * rug, rot: rug * 0.012 * Math.sin(t * 30) }, { luz: { quente: { p: [1400, -1100], r: 700, cor: '#ff7a2c', f: 0.25 * rug } } });
    const Q = dragao(t, p, { vida: t < q ? 0 : 1, sombra: t < q ? cai : 1 });
    FILA.forEach(([id, x, y], i) => { const X = 180 + i * 150, k = E.out(entre(t, q, q + 0.3)); heroi(id, { x: X - 60 * k, y, voo: id === 'iris' ? 260 + 20 * Math.sin(tg * 2) : 0, pose: mist({ ...PE[id], ...OLHA, ...(id === 'iris' && G.iris), ...(id === 'amom' && { itR: undefined }) }, { ...G[id], tronco: -8, ombroR: -112, cotoveloR: -60, ...(id === 'amom' && { itR: undefined }) }, k), pano: { vento: 6 + 58 * Math.exp(-Math.max(0, t - q) * 1.4) * (t > q), onda: 10, freq: 2 }, expr: t < q ? 'surpresa' : 'medo' }); });
    P.fx(200, (k) => { F.poeira(k, [DX - 250, 40], entre(t, q, q + 1.5), 1700, 34); F.poeira(k, [DX - 250, 60], entre(t, q + 0.05, q + 1.0), 1000, 20, '#a9a1dc', 7); F.pedras(k, [DX - 300, 20], t - q, 26, 1500); });
    P.fx(210, (k) => F.ondas(k, Q.boca, PI * 0.96, t, rug > 0 ? entre(t, 2.05, 4.7) : 0));
    fechar(tg, { faixa: 1, clarao: t > q && t < q + 0.12 ? 0.5 : 0, frente: () => F.foco(P, Q.boca, t, rug * 0.55, '#ffe2c0') });
  }, [[0, 'mergulho'], [0.8, 'queda'], [2.05, 'rugido']]);

  // ================================================================ 4. GUARDA
  const LINHA = [['aerendir', 300, -40], ['ceelyn', 520, 30], ['khaeron', 760, -36], ['bromm', 960, 64], ['kiran', 1190, -24], ['amom', 1430, 50], ['iris', 640, -60]];
  plano('guarda', 3.2, (c, t, tg) => {
    armar(t > 0.7); const v = 62 * (1 - E.io(entre(t, 0.2, 1.4)));
    abrir(c, t, tg, { ...cam(t, [[0, 640, -340, 1.12], [1.5, 1000, -350, 1.12, 'io'], [3.2, 900, -430, 0.94, 'io']]), treme: 10 * (1 - entre(t, 0, 1)) }, { luz: { rim: '#ff9a6a', dir: 1, rimF: 0.45 } });
    LINHA.forEach(([id, x, y], i) => { const t0 = 0.55 + [5, 3, 4, 2, 1, 0, 6][i] * 0.17, k = E.volta(entre(t, t0, t0 + 0.32)); heroi(id, { x: x - 40 * (1 - k), y, voo: id === 'iris' ? 330 + 20 * Math.sin(tg * 2.3) : 0, pose: mist({ ...G[id], tronco: -10, cabeca: 8, ombroR: -118, cotoveloR: -58, ombroL: -96, cotoveloL: -70, ...(id === 'amom' && t < 0.7 && { itR: undefined }) }, G[id], k), pano: { vento: 6 + v, onda: 5 + v * 0.16, freq: 1 + v / 40 }, expr: k < 0.4 ? 'dor' : { khaeron: 'raiva', ceelyn: 'alegria', kiran: 'concentracao', iris: 'alegria' }[id] ?? 'determinacao', magia: k > 0.6 && id === 'ceelyn' ? 'mao-L' : null }); if (id === 'amom' && k > 0) { const q = el.ancoras('amom', { x, y, pose: G.amom }); P.fx(300, (c2) => F.impacto(c2, q.ponta('R', 45), entre(t, t0 + 0.12, t0 + 0.5), 70, '#dff2ff')); } });
    fechar(tg, { faixa: 1 - E.io(entre(t, 2.4, 3.1)), vento: v / 80 });
  }, [[0, 'vento'], [0.62, 'espada'], [0.9, 'pose'], [1.25, 'feitico']]);

  // ================================================================ 5. AERENDIR
  const MIRA = { ombroL: -88, cotoveloL: -2, itL: 0, ombroR: 84, cotoveloR: -164, tronco: 0, cabeca: 0, pR: 0.34, pL: -0.34, ag: 0.08 };
  plano('marca', 1.7, (c, t, tg) => {
    abrir(c, t, tg, cam(t, [[0, 2420, -900, 0.78], [1.7, 2520, -860, 0.95, 'io']])); armar(true);
    const Q = dragao(t, D.alerta); P.fx(10, (k) => F.marca(k, [Q.peito[0] - 30, Q.peito[1]], tg, entre(t, 0.25, 0.85), 130)); fechar(tg);
  }, [[0.25, 'marca']]);
  plano('mira', 2.6, (c, t, tg) => {
    const k = E.io(entre(t, 0.1, 1.5)), solto = t > 2.05, r = E.out(entre(t, 2.05, 2.3));
    abrir(c, t, tg, { ...cam(t, [[0, 640, -330, 1.25], [2.05, 660, -380, 1.75, 'io'], [2.6, 700, -380, 1.7, 'out']]), treme: treme(t, [2.05, 14, 0.4]) }, { luz: { rim: '#a8ffcf', rimF: 0.4 + 0.4 * k, dir: 1 } });
    const pose = mist({ ...G.aerendir, itL: 4 }, { ...MIRA, tronco: -3 * k + 3 * r }, k); pose.puxada = solto ? 0 : 62 * k; if (solto) { pose.ombroR = lerp(84, 112, r); pose.cotoveloR = lerp(-164, -60, r); pose.tronco = 5 * r; }
    const o = { x: 620, y: 0, pose, expr: 'concentracao', resp: solto ? 1 : 0.3, pano: { vento: 14 + 26 * k + 30 * (solto ? 1 - entre(t, 2.05, 2.6) : 0), onda: 11, freq: 1.8 } }; P.fx(-5, (q) => F.espiral(q, [620, 0], tg, k * (1 - entre(t, 2.1, 2.5)), { R: 175, n: 4 })); const a = heroi('aerendir', o); P.fx(5, (q) => { F.espiral(q, [620, 0], tg + 0.33, k * (1 - entre(t, 2.1, 2.5)), { R: 175, n: 4 }); if (solto) { const s = entre(t, 2.05, 2.25); F.flecha(q, [a.maoL[0] + 1500 * s, a.maoL[1]], -0.05, 160, { rastro: 700 }); F.impacto(q, a.maoL, entre(t, 2.05, 2.4), 110, '#c9ffe0'); } else if (k > 0.9) F.brilho(q, [a.maoL[0] + 45, a.maoL[1]], 70 + 14 * Math.sin(t * 30), '#8fe0a8', 0.9); });
    fechar(tg, { vento: -0.2 * k });
  }, [[0.1, 'corda'], [0.6, 'vento'], [2.05, 'flecha']]);
  plano('voo da flecha', 1.9, (c, t, tg) => {
    const u = E.in(entre(t, 0, 0.75)) * 0.5 + entre(t, 0, 0.75) * 0.5, bate = t >= 0.75;
    const alvo = [2690, -930], x = lerp(900, alvo[0], u), y = lerp(-420, alvo[1], u);
    abrir(c, t, tg, { x: bate ? trilha(t, [[0.75, 2560], [1.9, 2420, 'out']]) : x + 120, y: bate ? trilha(t, [[0.75, -930], [1.9, -900, 'out']]) : y, z: trilha(t, [[0, 1.5], [0.75, 1.25], [1.1, 0.74, 'out'], [1.9, 0.66]]), treme: treme(t, [0.75, 42, 0.6]), rot: bate ? 0 : -0.06 });
    const Q = dragao(t, mist(D.alerta, { ...D.rugindo, pescocoA: -78 }, bate ? E.out(entre(t, 0.75, 0.95)) * (1 - entre(t, 1.5, 1.9)) : 0), { golpes: [[0.75, 1.2]] });
    P.fx(5, (k) => { F.marca(k, [Q.peito[0] - 30, Q.peito[1]], tg, 1, 130 * (1 + 0.4 * Math.exp(-Math.max(0, t - 0.75) * 6) * bate)); if (!bate) F.flecha(k, [x, y], Math.atan2(alvo[1] + 420, 1790), 170, { rastro: 760 }); else { F.flecha(k, [Q.peito[0] - 10, Q.peito[1]], -0.25, 150, { fincada: 1 }); F.impacto(k, [Q.peito[0] - 20, Q.peito[1]], entre(t, 0.75, 1.25), 330, '#c9ffe0'); F.espiral(k, [Q.peito[0] - 20, Q.peito[1] + 260], tg, 1 - entre(t, 0.8, 1.5), { R: 240, alt: 520, n: 7 }); } });
    fechar(tg, { frente: () => F.velocidade(P, t, bate ? 0 : 0.9, -0.28, '#d8ffe8'), clarao: bate && t < 0.83 ? 0.55 : 0 });
  }, [[0, 'zunido'], [0.75, 'cravada'], [0.95, 'dor']]);

  // ================================================================ 6. KIRAN
  const kEst = (t) => { // estado de Kiran na investida
    const x = trilha(t, [[0, 700], [1.0, 1880, 'lin'], [1.62, 2420, 'lin']]), ar = entre(t, 1.0, 1.62); if (t < 1.0) { const p = corre('kiran', x, { ombroR: 58, cotoveloR: -20, ombroL: 66, cotoveloL: -16, tronco: 34 }); return { x, pose: p, voo: salto(p) }; }
    return { x, voo: Math.sin(ar * PI) * 470, pose: mist({ tronco: 30, cabeca: -10, pR: 0.3, pL: 0.1, eR: 0.45, eL: 0.42, ag: 0.05, ombroR: -60, cotoveloR: -100, ombroL: -60, cotoveloL: -100, rot: 0 }, { tronco: 10, pR: 0.3, pL: -0.2, eR: 0.2, eL: 0.1, ombroR: -40, cotoveloR: -90, ombroL: -40, cotoveloL: -90, rot: 360 }, E.io(ar)) };
  };
  plano('kiran corre', 1.7, (c, t, tg) => {
    const e = kEst(t), g = E.forte(entre(t, 0.75, 1.2));
    abrir(c, t, tg, { x: lerp(e.x + 260, 2050, 0.35 + 0.4 * entre(t, 0.6, 1.4)), y: -480 - 200 * entre(t, 0.7, 1.3), z: lerp(0.98, 0.68, E.io(entre(t, 0.4, 1.2))), treme: treme(t, [1.15, 34, 0.5]) }, { luz: { rim: '#b9a8ff', rimF: 0.6, dir: -1 } });
    dragao(t, mist({ ...D.garra, dpY: -0.75, dpX: 0.95 }, { ...D.garra, dpX: 1.25, dpY: 0, corpo: 3 }, g));
    for (let i = 5; i > 0; i--) { const p = kEst(Math.max(0, t - i * 0.045)); P.ator('kiran', { ...p, y: 20, z: 19 - i * 0.1, eco: '#6a55c8', alfa: 0.34 - i * 0.05 }); }
    heroi('kiran', { ...e, y: 20, z: 20, resp: 0, expr: 'concentracao', pano: { vento: 48, onda: 14, freq: 3 } });
    P.fx(18, (k) => { F.poeira(k, [2080, 10], entre(t, 1.12, 1.7), 420, 16); if (t < 1) F.poeira(k, [e.x - 70, 24], (t * 5) % 1, 90, 6, '#8f86c4', Math.floor(t * 5)); });
    P.fx(22, (k) => { F.corte(k, [2380, -300], 620, -2.6, -4.3, entre(t, 0.85, 1.25), '#ffd0c0', 0.2); F.pedras(k, [2080, 10], t - 1.15, 12, 800); });
    fechar(tg, { frente: () => F.velocidade(P, t, t < 1 ? 0.9 : 0.25, 0, '#d8ccff') });
  }, [[0, 'corrida'], [0.85, 'garra'], [1.0, 'salto'], [1.15, 'baque']]);
  const SOCOS = [0.12, 0.3, 0.46, 0.6, 0.74, 0.88, 1.0];
  plano('rajada de golpes', 3.0, (c, t, tg) => {
    const chute = 1.62; let pose = G.kiran; SOCOS.forEach((s, i) => { const k = trilha(t, [[s - 0.09, 0], [s, 1, 'in'], [s + 0.1, 0, 'out']]); const L = i % 2 ? 'L' : 'R', O = i % 2 ? 'R' : 'L'; if (k > 0) pose = mist(pose, { ...G.kiran, tronco: 22, pR: 0.5, ag: 0.2, ['ombro' + L]: -112 + (i % 3) * 14, ['cotovelo' + L]: -4, ['ombro' + O]: 24, ['cotovelo' + O]: -118 }, k); });
    const pr = E.io(entre(t, 1.15, 1.45)), ch = E.forte(entre(t, 1.45, chute)), desce = E.io(entre(t, 1.95, 2.5)); let voo = 0, x = 2440, rot = 0;
    if (t > 1.15) { pose = mist(pose, { ...G.kiran, ag: 0.42, tronco: 30, ombroR: 40, ombroL: 40 }, pr); pose = mist(pose, { tronco: -34, cabeca: 24, pR: 0.92, eR: 0.98, aR: -70, pL: -0.12, eL: 0, aL: 40, ag: 0.03, ombroR: 60, cotoveloR: -30, ombroL: 40, cotoveloL: -50 }, ch); pose = mist(pose, { ...G.kiran, ag: 0.3 }, desce); voo = 560 * E.out(entre(t, 1.45, 1.72)) * (1 - E.in(entre(t, 1.95, 2.45))); x = 2440 - 70 * E.out(entre(t, 1.4, 1.62)) - 190 * E.io(entre(t, 1.8, 2.5)); }
    const golpes = [...SOCOS.map((s) => [s, 0.3]), [chute, 2]];
    abrir(c, t, tg, { ...cam(t, [[0, 2430, -430, 1.25], [1.1, 2470, -430, 1.4], [1.4, 2430, -470, 1.2], [1.7, 2240, -860, 0.82, 'out'], [3.0, 2120, -860, 0.68, 'io']]), treme: treme(t, ...SOCOS.map((s) => [s, 13, 0.14]), [chute, 58, 0.7]) }, { luz: { rim: '#b9a8ff', rimF: 0.6 } });
    const baixa = { ...D.alerta, dpX: 0.62 };
    const Q = dragao(t, mist(baixa, { ...D.recuo, olho: 0.2 }, E.forte(entre(t, chute, chute + 0.3)) * (1 - E.io(entre(t, 2.4, 3.0)) * 0.8)), { golpes });
    const a = heroi('kiran', { x, y: 20, z: 20, voo, pose, rot, resp: 0, expr: ch > 0 && t < 2.3 ? 'raiva' : 'determinacao', pano: { vento: 10 + 30 * ch, onda: 12, freq: 3 } });
    P.fx(30, (k) => { SOCOS.forEach((s, i) => { const m = i % 2 ? a.maoL : a.maoR; F.impacto(k, [2640 + (i % 3) * 16, -330 - ((i * 53) % 130)], entre(t, s, s + 0.28), 118, i % 2 ? '#ffe9a8' : '#cdb9ff', i + 1); void m; }); F.impacto(k, [a.pontaR[0] + 20, a.pontaR[1]], entre(t, chute, chute + 0.5), 330, '#e8dcff', 3); F.corte(k, [x, -480], 420, 1.2, -1.0, entre(t, 1.47, 1.85), '#cdb9ff', 0.3); F.poeira(k, [x, 24], entre(t, 2.42, 2.95), 190, 10); });
    void Q; fechar(tg, { clarao: t >= chute && t < chute + 0.09 ? 0.7 : 0, frente: () => F.foco(P, [2590, -820], t, t > chute && t < chute + 0.3 ? 0.8 : 0) });
  }, [...SOCOS.map((s) => [s, 'soco']), [1.45, 'salto'], [1.62, 'chute'], [1.8, 'dor']]);

  // ================================================================ 7. AMOM
  plano('amom', 4.0, (c, t, tg) => {
    const x = trilha(t, [[0, 1500], [0.62, 2270, 'lin'], [1.7, 2330, 'out'], [1.98, 2330], [2.5, 1560, 'out'], [3.0, 1430, 'out']]), GA = G.amom, cor = [0.7, 1.05, 1.42], tapa = 1.98; let pose, voo = 0;
    const alto = { ...GA, tronco: -6, pR: 0.3, ombroR: -178, cotoveloR: -30, itR: -34, ombroL: -50 }, baixo = { ...GA, tronco: 34, pR: 0.6, ag: 0.24, ombroR: -62, cotoveloR: -6, itR: 128, ombroL: 50 }, sobe = { ...GA, tronco: -4, pR: 0.5, ombroR: -140, cotoveloR: -4, itR: 34, ombroL: 40 }, fura = { ...GA, tronco: 36, pR: 0.74, pL: -0.6, ag: 0.28, ombroR: -118, cotoveloR: 0, itR: 88, ombroL: 70, cotoveloL: -20 };
    if (t < 0.62) { pose = corre('amom', x, { itR: 118, ombroR: 40, cotoveloR: -30 }); voo = salto(pose); } else pose = trilha(t, [[0.62, alto], [0.76, baixo, 'forte'], [0.95, baixo], [1.12, sobe, 'forte'], [1.28, { ...GA, tronco: 0, ombroR: 20, cotoveloR: -120, itR: 86 }], [1.46, fura, 'forte'], [1.8, fura], [1.96, { ...GA, tronco: -10, ombroR: -90, itR: 0 }]]);
    if (t > tapa) { const u = entre(t, tapa, 2.55); voo = Math.sin(u * PI) * 330; pose = mist({ tronco: -20, cabeca: 24, pR: 0.5, pL: 0.2, eR: 0.3, eL: 0.2, ombroR: -110, cotoveloR: -20, ombroL: -120, cotoveloL: -20, itR: -60, rot: -40 }, { tronco: 40, cabeca: -26, pR: 0.42, pL: -0.62, aL: 50, ag: 0.5, ombroR: -30, cotoveloR: -50, itR: 100, ombroL: -78, cotoveloL: -8, rot: 0 }, E.io(entre(t, 2.25, 2.6))); }
    const gp = E.in(entre(t, 1.72, tapa)), volta = E.io(entre(t, 2.2, 3.2));
    abrir(c, t, tg, { ...cam(t, [[0, 1800, -400, 0.98], [0.62, 2320, -430, 1.12, 'lin'], [1.8, 2330, -430, 1.18], [2.4, 1820, -520, 0.82, 'out'], [4.0, 1560, -380, 1.12, 'io']]), treme: treme(t, ...cor.map((q) => [q, 18, 0.25]), [tapa, 52, 0.6]) });
    let dpz = mist({ ...D.alerta, corpo: 1 }, { ...D.garra, dpX: 0.75, dpY: -0.8 }, E.io(entre(t, 1.45, 1.72))); dpz = mist(dpz, { ...D.garra, dpX: 1.32, dpY: -0.22 }, gp); dpz = mist(dpz, D.alerta, volta); dragao(t, dpz, { golpes: cor.map((q) => [q + 0.03, 0.6]) });
    const a = heroi('amom', { x, y: 30, z: 30, voo, pose, resp: 0, expr: t > tapa ? 'surpresa' : 'raiva', pano: { vento: t < 0.62 ? 40 : t > tapa && t < 2.6 ? -30 : 8, onda: 10, freq: 2.4 } });
    P.fx(40, (k) => { F.corte(k, [2340, -290], 330, -2.3, 0.7, entre(t, 0.64, 0.98), '#e4ecff'); F.corte(k, [2340, -270], 330, 1.1, -1.5, entre(t, 0.98, 1.32), '#cdb9ff'); cor.forEach((q, i) => F.impacto(k, [2590, [-300, -420, -330][i]], entre(t, q, q + 0.36), 170, i === 2 ? '#fff' : '#ffd0b0', i + 5)); if (t > 1.42 && t < 1.7) { k.globalAlpha = 1 - entre(t, 1.42, 1.7); k.fillStyle = '#fff'; k.beginPath(); k.moveTo(2250, -330); k.lineTo(2720, -326); k.lineTo(2250, -316); k.fill(); k.globalAlpha = 1; } F.corte(k, [2500, -330], 640, -1.2, -3.6, entre(t, 1.8, 2.2), '#ff9a7a', 0.24); F.poeira(k, [2330, 30], entre(t, tapa, tapa + 0.8), 420, 18); if (t > 2.5) F.poeira(k, [a.calcL[0], 30], entre(t, 2.5, 3.3), 260, 14); });
    fechar(tg, { frente: () => F.velocidade(P, t, t < 0.6 ? 0.7 : t > tapa && t < 2.4 ? 0.6 : 0), });
  }, [[0, 'corrida'], [0.7, 'corte'], [1.05, 'corte'], [1.42, 'estocada'], [1.8, 'garra'], [1.98, 'baque'], [2.5, 'arrasta']]);

  // ================================================================ 8. BROMM -> URSO (Forma Selvagem: mesma pessoa, mesmo lugar)
  const UE = 1.3, galope = (x) => { const f = x / 620 * PI * 2; return { ombroR: -6 - 38 * Math.sin(f), cotoveloR: 14 + 22 * Math.cos(f), ombroL: -6 - 38 * Math.sin(f - 0.7), cotoveloL: 14 + 22 * Math.cos(f - 0.7), quadrilR: 12 + 34 * Math.sin(f + 0.5), jarreteR: -24 - 22 * Math.cos(f + 0.5), quadrilL: 12 + 34 * Math.sin(f - 0.2), jarreteL: -24 - 22 * Math.cos(f - 0.2), raizDy: -0.05 - 0.07 * Math.sin(f + 0.8), raizRot: 5 * Math.sin(f), pescoco: 8 - 8 * Math.sin(f), cabeca: -5 }; };
  const troca = 1.25;
  plano('forma selvagem', 3.1, (c, t, tg) => {
    const g = E.io(entre(t, 0.1, 0.5)), v = entre(t, 0.35, 0.8) * (1 - entre(t, 1.9, 2.4)), rug = E.io(entre(t, 1.75, 1.95)) * (1 - E.io(entre(t, 2.75, 3.1)));
    abrir(c, t, tg, { ...cam(t, [[0, 1000, -260, 1.55], [1.1, 1000, -270, 1.75, 'io'], [1.7, 1060, -300, 1.32, 'out'], [3.1, 1090, -290, 1.42]]), treme: treme(t, [troca, 26, 0.4]) + 9 * rug }, { luz: { rim: '#b6ff9a', rimF: 0.4 + 0.5 * v, dir: 1, quente: { p: [1000, -200], r: 520, cor: '#7adf5a', f: 0.5 * v } } });
    P.fx(-5, (k) => F.folhas(k, [1000, 10], tg, v, { n: 46, R: 230, alt: 470 }));
    if (t < troca) { const k = E.in(entre(t, 0.95, troca)); heroi('bromm', { x: 1000, pose: mist(G.bromm, { ...G.bromm, tronco: 46 * k, cabeca: lerp(6, -18, k), ag: 0.1 + 0.4 * k, itR: 0, ombroR: -62, cotoveloR: -30, ombroL: -40 - 50 * k }, g), expr: t < 0.8 ? 'olhos-fechados' : 'raiva', branco: k, corBranco: '#d8ffb8', ex: 1 + 0.35 * k, ey: 1 - 0.1 * k, pano: { vento: 10 + 30 * v, onda: 14, freq: 2.4 } }); } else { const k = E.mola(entre(t, troca, troca + 0.6)); P.ator(UR, { x: 1000 + 40 * k, esc: UE * lerp(0.62, 1, k), branco: 1 - entre(t, troca, troca + 0.25), corBranco: '#d8ffb8', pose: { raizRot: -13 * rug, pescoco: -16 * rug, cabeca: -20 * rug + Math.sin(t * 50) * 1.2 * rug, boca: 34 * rug, ombroR: -10 * rug, ombroL: 8, quadrilR: 14, quadrilL: 4, raizDy: 0.01 * Math.sin(t * 5) } }); }
    P.fx(5, (k) => { F.folhas(k, [1000, 20], tg + 1.7, v, { n: 60, R: 210, alt: 450, abre: entre(t, 1.5, 2.4) }); F.brilho(k, [1000, -200], 620, '#c8ff9a', Math.exp(-Math.abs(t - troca) * 9)); F.ondas(k, [1270, -400], -0.1, t, entre(t, 1.75, 3.1), '#d8ffc0'); });
    fechar(tg, { clarao: 0.65 * Math.exp(-Math.abs(t - troca) * 22), corClarao: '#ecffd8' });
  }, [[0.3, 'folhas'], [1.25, 'transforma'], [1.75, 'urso']]);
  plano('urso ataca', 3.3, (c, t, tg) => {
    const x = trilha(t, [[0, 1250], [0.85, 2120, 'lin'], [1.1, 2290, 'out'], [3.3, 2310]]), GO = [1.12, 1.55, 2.1], er = trilha(t, [[0.8, 0], [1.05, 1, 'out'], [1.85, 1], [2.1, 0.15, 'in'], [3.3, 0.1]]); let p = t < 0.9 ? { ...galope(x), boca: 16 } : { raizRot: -34 * er, raizDy: -0.14 * er, quadrilR: 34 * er + 6, jarreteR: -10, quadrilL: 26 * er - 4, jarreteL: -8, pescoco: 22 * er, boca: 26, cabeca: 0, ombroR: 0, ombroL: 0, cotoveloR: 0, cotoveloL: 0 };
    if (t >= 0.9) { p.ombroR = trilha(t, [[0.9, -40], [1.05, -118, 'out'], [1.16, -20, 'in'], [1.4, -30], [1.8, -20], [2.1, 0]]); p.ombroL = trilha(t, [[0.9, -30], [1.35, -30], [1.48, -122, 'out'], [1.6, -14, 'in'], [2.1, 0]]); p.cotoveloR = -14; p.cotoveloL = -14; const m = E.in(entre(t, 1.9, 2.1)); p.pescoco = lerp(p.pescoco, -4, m); p.boca = t < 2.1 ? 40 : 10; if (t > 2.1) { p.cabeca = Math.sin(t * 24) * 13 * (1 - entre(t, 2.9, 3.3)); p.raizRot += Math.sin(t * 24) * 2.4; } }
    abrir(c, t, tg, { ...cam(t, [[0, 1650, -380, 1.0], [0.85, 2280, -430, 1.02, 'lin'], [3.3, 2380, -460, 1.12, 'io']]), treme: treme(t, ...GO.map((q) => [q, 32, 0.4])) + (t > 2.1 && t < 3 ? 7 : 0) + (t < 0.85 ? 5 : 0) });
    const sac = t > 2.1 ? Math.sin(t * 24) * (1 - entre(t, 2.7, 3.2)) : 0;
    dragao(t, soma(mist(D.alerta, D.recuo, E.out(entre(t, 1.12, 1.4)) * (1 - 0.5 * entre(t, 2.7, 3.3))), { dx: 0.012 * sac, corpo: 1.4 * sac, dpY: 0 }), { golpes: GO.map((q) => [q, 0.9]) });
    P.ator(UR, { x, y: 24, z: 24, esc: UE, pose: p }); P.fx(23, (k) => { if (t < 0.9) F.poeira(k, [x - 230, 30], (t * 4) % 1, 170, 8, '#8f86c4', Math.floor(t * 4)); });
    P.fx(40, (k) => { for (const [q, yy, a0, a1] of [[1.08, -520, -2.2, 0.9], [1.5, -430, -2.0, 1.0]]) for (let i = 0; i < 3; i++) F.corte(k, [2400 + i * 34, yy + i * 44], 250, a0, a1, entre(t, q, q + 0.36), '#ffe8c8', 0.14); GO.forEach((q, i) => F.impacto(k, [2730, [-540, -450, -420][i]], entre(t, q, q + 0.42), 200, '#ffd08a', i + 11)); });
    fechar(tg, { frente: () => F.velocidade(P, t, t < 0.8 ? 0.6 : 0) });
  }, [[0, 'galope'], [1.1, 'garrada'], [1.53, 'garrada'], [2.1, 'mordida'], [1.3, 'dor']]);

  // ================================================================ 9. KHAERON
  plano('khaeron', 2.7, (c, t, tg) => {
    const k = E.io(entre(t, 0.1, 0.5)), b = E.volta(entre(t, 0.95, 1.2)), dis = t > 1.5;
    abrir(c, t, tg, { ...cam(t, [[0, 900, -330, 1.55], [1.4, 930, -350, 1.75, 'io'], [2.7, 1060, -370, 1.25, 'out']]), treme: treme(t, [1.5, 28, 0.8]) }, { luz: { rim: '#ff7a6a', rimF: 0.75, dir: 1, quente: { p: [1100, -360], r: 520, cor: '#ff4a3d', f: 0.55 * k } } });
    const p1 = { ...G.khaeron, ombroL: -112, cotoveloL: -28, tronco: 2, cabeca: 0 }, p2 = { ...G.khaeron, tronco: 14 - (dis ? 12 * Math.exp(-(t - 1.5) * 5) : 0), pR: 0.46, pL: -0.46, ag: 0.17, ombroR: -104 - (dis ? 16 * Math.exp(-(t - 1.5) * 6) : 0), cotoveloR: 0, punhoR: -8, ombroL: 44, cotoveloL: -70 };
    const a = heroi('khaeron', { x: 880, pose: mist(mist(G.khaeron, p1, k), p2, b), expr: 'raiva', pano: { vento: 14 + 34 * (dis ? 1 - entre(t, 1.5, 2.6) : 0), onda: 12, freq: 2 } });
    P.fx(10, (q) => { if (b < 0.5) F.selo(q, [a.maoL[0] + 40, a.maoL[1] - 30], tg, k * (1 - b), 84); if (t > 1.0 && t < 1.55) { F.brilho(q, a.maoR, 60 + 260 * entre(t, 1.0, 1.5), '#ff4a3d', 1); F.motes(q, [a.maoR[0], a.maoR[1] + 90], tg * 2, 1, { cores: ['#ff4a3d', '#ffb08a', '#fff'], R: 100, alt: 180, n: 24 }); } F.rajada(q, [a.maoR[0] + 24, a.maoR[1]], [a.maoR[0] + 1700, a.maoR[1] - 620], tg, entre(t, 1.5, 2.6), '#ff4a3d'); F.impacto(q, [a.maoR[0] + 30, a.maoR[1]], entre(t, 1.5, 1.9), 150, '#ffd0c8', 2); });
    fechar(tg, { clarao: t >= 1.5 && t < 1.58 ? 0.4 : 0, corClarao: '#ff9a8a' });
  }, [[0.1, 'maldicao'], [1.0, 'carga'], [1.5, 'rajada']]);
  plano('rajada e gelo', 3.0, (c, t, tg) => {
    const gp = E.in(entre(t, 1.05, 1.35)), bat = 1.35;
    abrir(c, t, tg, { ...cam(t, [[0, 2380, -880, 0.86], [0.8, 2300, -820, 0.8], [1.3, 2080, -460, 1.0, 'io'], [3.0, 1960, -400, 1.12, 'io']]), treme: treme(t, [0.18, 40, 0.5], [bat, 44, 0.6]) });
    let p = mist(D.alerta, { ...D.garra, dpX: 0.8, dpY: -0.85 }, E.io(entre(t, 0.7, 1.05))); p = mist(p, { ...D.garra, dpX: 1.42, dpY: -0.26, corpo: 6 }, gp); p = mist(p, { ...D.rugindo, dpX: 0.8, dpY: -0.7, dpR: 40 }, E.forte(entre(t, bat, bat + 0.35)) * (1 - entre(t, 2.4, 3.0)));
    const Q = dragao(t, p, { golpes: [[0.18, 1.3], [bat, 1]], luz: t > bat ? { quente: { p: [2050, -300], r: 1000, cor: '#8fe4ff', f: 0.75 * (1 - entre(t, 1.4, 2.8)) } } : {} });
    const x = 1880 - 110 * E.forte(entre(t, bat, bat + 0.6)), a = heroi('khaeron', { x, y: 20, z: 20, pose: mist(G.khaeron, { ...G.khaeron, tronco: -8, ombroL: -112, cotoveloL: -66, ombroR: -88, cotoveloR: -92, ag: 0.24, pL: -0.5 }, E.out(entre(t, 0.95, 1.2))), expr: t > 1.9 ? 'desconfianca' : 'raiva', branco: 0.6 * pisca(t, bat), corBranco: '#c8f4ff', pano: { vento: 8 + 40 * Math.exp(-Math.max(0, t - bat) * 2) * (t > bat), onda: 10, freq: 2 }, aura: { cor: '#8fe4ff', f: 0.5 * entre(t, 0.8, 1.2) } });
    P.fx(5, (k) => { F.selo(k, [Q.dorso[0] - 420, Q.dorso[1] - 330], tg, 1 - entre(t, 0.7, 1.0), 170); if (t < 0.5) F.rajada(k, [1200, -420], [Q.peito[0], Q.peito[1]], tg, 0.32 + t * 1.36, '#ff4a3d'); F.impacto(k, Q.peito, entre(t, 0.18, 0.75), 330, '#ffb0a0', 4); });
    P.fx(40, (k) => { F.gelo(k, [x + 90, -260], entre(t, bat, bat + 1.3), 250, 18); F.impacto(k, [x + 110, -270], entre(t, bat, bat + 0.45), 260, '#d8f8ff', 6); F.motes(k, [x, 10], tg, entre(t, 1.5, 1.8) * (1 - entre(t, 2.5, 3)), { cores: ['#c8f4ff', '#fff'], R: 180, alt: 380 }); });
    void a; fechar(tg, { clarao: t >= bat && t < bat + 0.09 ? 0.6 : 0, corClarao: '#d8f6ff' });
  }, [[0.18, 'impacto'], [1.05, 'garra'], [1.35, 'gelo'], [1.6, 'dor']]);

  // ================================================================ 10. IRIS
  const IR = (t) => ({ x: 480 + 640 * E.io(entre(t, 0, 1.6)) + 90 * Math.sin(t * 2), voo: 380 + 620 * E.io(entre(t, 0, 1.7)) + 70 * Math.sin(t * 3.2) });
  plano('fogo das fadas', 3.2, (c, t, tg) => {
    const e = IR(t), k = entre(t, 1.55, 2.3), au = E.io(entre(t, 1.95, 2.4)) * (1 - E.forte(entre(t, 2.72, 2.95)));
    abrir(c, t, tg, { ...cam(t, [[0, 700, -720, 1.15], [1.5, 1330, -1130, 1.05, 'io'], [2.1, 2000, -930, 0.6, 'io'], [3.2, 2020, -920, 0.57]]) }, { luz: { rim: '#e0b8ff', rimF: 0.65, dir: 1 } });
    const Q = dragao(t, mist(D.alerta, D.alto, E.io(entre(t, 0.3, 1.2))), { aura: au > 0 ? { cor: '#b86bff', f: au } : null });
    const gir = E.io(entre(t, 0.95, 1.5)), a = heroi('iris', { ...e, y: 0, z: 60, sombra: 0, pose: mist({ ...G.iris, tronco: 30, ombroR: 20 }, { ...G.iris, ombroR: -112, cotoveloR: -4, itR: 80, tronco: 6 }, E.volta(entre(t, 1.35, 1.6))), expr: t < 1.4 ? 'alegria' : 'determinacao', pano: { vento: 26 + 14 * Math.sin(t * 3), onda: 13, freq: 2 } }); void gir;
    P.fx(59, (q) => { for (let i = 1; i < 26; i++) { const w = IR(Math.max(0, t - i * 0.035)); F.brilho(q, [w.x - 20, -w.voo - 160 + 40 * Math.sin(i + t * 9)], 34 - i, i % 2 ? '#c79bff' : '#ff9ad5', 0.8 * (1 - i / 26)); } });
    P.fx(70, (q) => { F.po(q, a.ponta('R', 28), [Q.ombro[0] - 120, Q.ombro[1] - 160], tg, k * 1.35, { n: 200, abre: 480 }); F.impacto(q, a.ponta('R', 28), entre(t, 1.55, 1.95), 120, '#e9d3ff'); F.motes(q, [Q.dorso[0], 0], tg, au, { n: 70, R: 1100, alt: 1500, tam: 13 }); });
    P.fx(75, (q) => { F.impacto(q, Q.peito, entre(t, 2.78, 3.35), 620, '#ffd0a0', 12); F.pedras(q, Q.peito, t - 2.8, 26, 1500, '#c79bff'); });
    fechar(tg, { clarao: t > 2.8 && t < 2.9 ? 0.45 : 0, corClarao: '#ffb060' });
  }, [[0.1, 'asas'], [1.55, 'brilho'], [2.0, 'fadas'], [2.8, 'rugido']]);
  plano('orbe cromática', 2.6, (c, t, tg) => {
    const la = 0.85, u = E.in(entre(t, la, 1.35)), bat = 1.35;
    const Io = { x: 1080 + 20 * Math.sin(t * 2), voo: 960 + 24 * Math.sin(t * 3) };
    abrir(c, t, tg, { ...cam(t, [[0, 1160, -1180, 1.35], [la, 1200, -1200, 1.25], [1.4, 1800, -1180, 0.78, 'io'], [2.6, 1900, -1000, 0.6, 'out']]), treme: treme(t, [bat, 46, 0.7]) }, { luz: { rim: '#c8f0ff', rimF: 0.6, dir: 1 } });
    const Q = dragao(t, mist(D.alto, { ...D.recuo, olho: 0.15 }, E.forte(entre(t, bat, bat + 0.2)) * (1 - entre(t, 2.0, 2.6))), { golpes: [[bat, 1.4]] });
    const a = heroi('iris', { ...Io, y: 0, z: 60, sombra: 0, pose: trilha(t, [[0, { ...G.iris, ombroR: -165, cotoveloR: -20, itR: 10, tronco: -6 }], [la - 0.15, { ...G.iris, ombroR: -185, cotoveloR: -30, itR: -14, tronco: -14 }, 'io'], [la + 0.1, { ...G.iris, ombroR: -104, cotoveloR: 0, itR: 96, tronco: 30 }, 'forte'], [2.6, G.iris]]), expr: 'concentracao', pano: { vento: 18, onda: 12, freq: 2 } });
    const src = a.ponta('R', 40), alvo = [Q.testa[0], Q.testa[1]], pp = t < la ? [src[0], src[1] - 40] : [lerp(src[0], alvo[0], u), lerp(src[1] - 40, alvo[1], u) - Math.sin(u * PI) * 130];
    P.fx(70, (q) => { if (t < bat) F.orbe(q, pp, tg, 20 + 34 * E.out(entre(t, 0.05, la)), '#8fe4ff'); F.gelo(q, alvo, entre(t, bat, bat + 1.2), 320, 20, 4); F.impacto(q, alvo, entre(t, bat, bat + 0.5), 360, '#d8f8ff', 8); });
    fechar(tg, { clarao: t >= bat && t < bat + 0.09 ? 0.6 : 0, corClarao: '#d8f6ff' });
  }, [[0.05, 'orbe'], [0.85, 'zunido'], [1.35, 'gelo'], [1.6, 'dor']]);

  // ================================================================ 11. SOPRO DE FOGO
  const GRUPO = [['kiran', 420, 50], ['amom', 610, -10]];
  const JOELHO = { tronco: 34, cabeca: 16, pR: 0.34, pL: -0.42, aL: 55, ag: 0.55, ombroR: -30, cotoveloR: -30, itR: 100, ombroL: -58, cotoveloL: -26 }; // Amom com 1 PV, sem cair
  plano('inspira', 2.4, (c, t, tg) => {
    const k = E.io(entre(t, 0.1, 1.7));
    abrir(c, t, tg, { ...cam(t, [[0, 2150, -1000, 0.6], [2.4, 1960, -1400, 0.98, 'io']]), treme: 3 + 16 * k * k }, { calor: 0.35 * k, luz: { rim: '#ff9a4a', rimF: 0.4 + 0.4 * k, dir: 1 } });
    const Q = dragao(t, { ...mist(D.rugindo, D.inspirando, k), brilho: k * (0.85 + 0.15 * Math.sin(t * 30)), mandibula: 8 + 10 * k }, { vida: 0.5, luz: { quente: { p: [1800, -1400], r: 800, cor: '#ff7a1c', f: 0.4 * k } } });
    P.fx(20, (q) => { F.brilho(q, Q.boca, 420 * k, '#ff8a2a', k); q.save(); q.globalCompositeOperation = 'screen'; for (let i = 0; i < 70; i++) { const s = (F.h01(i, 81) + t * 1.2) % 1, a = F.h01(i, 82) * 6.28, r = 760 * (1 - s) ** 1.4; q.globalAlpha = k * s; q.fillStyle = i % 2 ? '#ffb04a' : '#ff6a2c'; q.beginPath(); q.arc(Q.boca[0] + Math.cos(a) * r, Q.boca[1] + Math.sin(a) * r * 0.7, 5 + 6 * F.h01(i, 83), 0, 7); q.fill(); } q.restore(); });
    fechar(tg, { brasas: 0.9, vento: -0.35 * k, faixa: E.io(entre(t, 0, 0.6)) });
  }, [[0.1, 'inspira']]);
  const S0 = 0.55, S1 = 2.75, REV = 2.95, BX = 1000; // início/fim do jato, volta à forma, posição do urso
  plano('sopro', 5.0, (c, t, tg) => {
    const fogo = entre(t, S0, S0 + 0.25) * (1 - entre(t, S1, S1 + 0.5)), bx = trilha(t, [[0, 300], [0.5, BX, 'out'], [REV, BX - 70, 'lin']]);
    abrir(c, t, tg, { ...cam(t, [[0, 1080, -560, 0.7], [0.6, 1220, -590, 0.68, 'io'], [2.7, 1120, -540, 0.74, 'io'], [3.6, 760, -260, 1.2, 'io'], [5.0, 760, -240, 1.3]]), treme: 24 * fogo + treme(t, [0.5, 24, 0.3]) }, { calor: 0.35 + 0.65 * fogo - 0.2 * entre(t, 3, 4), brasido: entre(t, 1.0, 2.0), luz: { rim: '#ffb060', rimF: 0.45 + 0.5 * fogo, dir: 1, quente: { p: [1600, -420], r: 1250, cor: '#ff7a2c', f: 0.38 * fogo } } });
    const Q = dragao(t, { ...mist(D.inspirando, D.sopro, E.volta(entre(t, 0.3, S0 + 0.05))), brilho: 0.25 + 0.75 * fogo, ...(t > S1 && mist(D.sopro, { ...D.alerta, brilho: 0.1 }, E.io(entre(t, S1, S1 + 0.8)))) }, { x: DX + 560, vida: 0.4 });
    const alvo = [bx + 90, -230], g = Math.atan2(alvo[1] - Q.boca[1], alvo[0] - Q.boca[0]);
    GRUPO.forEach(([id, x, y], i) => { const k = E.in(entre(t, 2.1 + i * 0.25, 2.9 + i * 0.25)); heroi(id, { x: x - 120 * k, y, resp: 1 - k, pose: (id === 'amom' ? (_, de, u) => mist(de, JOELHO, u) : deita)(id, mist(G[id], { ...G[id], tronco: 24, ag: 0.34, cabeca: 6, ombroL: -128, cotoveloL: -64, pL: -0.42 }, E.out(entre(t, 0.3, 0.6))), k), expr: k > 0.6 && id !== 'amom' ? 'olhos-fechados' : t < 2 ? 'medo' : 'dor', pano: { vento: 6 + 40 * fogo, onda: 12, freq: 2.6 } }); });
    if (t < REV) { const pul = entre(t, 0, 0.5), q = entre(t, REV - 0.35, REV); P.ator(UR, { x: bx, y: 20, z: 71, esc: UE, branco: 0.12 * fogo * (0.5 + 0.5 * Math.sin(t * 40)) + 0.9 * q, corBranco: q > 0 ? '#ffe2b0' : '#ffb060', pose: pul < 1 ? { ...galope(bx * 1.2), raizDy: -0.5 * Math.sin(pul * PI), boca: 20 } : { ombroR: -20, cotoveloR: 12, ombroL: 8, quadrilR: 26, quadrilL: 10, raizRot: -3 + Math.sin(t * 34) * 0.7, raizDy: 0.06, pescoco: 20, cabeca: 14, boca: 24 + 5 * Math.sin(t * 20) } }); }
    else { const k = E.in(entre(t, REV + 0.25, REV + 1.1)); heroi('bromm', { x: bx - 40, y: 40, z: 71, resp: 1 - k, branco: 1 - entre(t, REV, REV + 0.3), corBranco: '#ffe2b0', pose: deita('bromm', { ...G.bromm, tronco: 34, cabeca: 20, ag: 0.4, itR: 40 }, k), expr: k > 0.5 ? 'olhos-fechados' : 'dor' }); }
    P.fx(90, (z) => { F.sopro(z, Q.boca, g, t, S0, S1, { alc: 2700, abre: 0.16, escudo: { c: alvo, R: 450 }, chao: 90 }); if (t > REV - 0.3 && t < REV + 1.2) F.folhas(z, [bx, 30], tg, 1 - entre(t, REV, REV + 1.1), { n: 60, R: 240, alt: 380, abre: entre(t, REV, REV + 1.1) }); });
    fechar(tg, { brasas: 0.85, faixa: 1 - E.io(entre(t, 0, 0.5)), clarao: 0.05 * fogo * (0.6 + 0.4 * Math.sin(t * 50)) + 0.5 * Math.exp(-Math.abs(t - REV) * 24), corClarao: '#ffb060', frente: () => F.velocidade(P, t, 0.4 * fogo, 0.3, '#ffe0a0') });
  }, [[0, 'galope'], [0.55, 'fogo'], [2.95, 'transforma'], [3.6, 'baque'], [4.0, 'baque']]);
  plano('medicina', 4.6, (c, t, tg) => {
    abrir(c, t, tg, cam(t, [[0, 330, -210, 1.35], [4.6, 300, -190, 1.6, 'io']]), { calor: 0.25, brasido: 1, luz: { rim: '#ffb060', rimF: 0.5, dir: 1 } });
    const chega = E.io(entre(t, 0, 0.5)), m = t > 0.5 && t < 2.3 ? Math.sin(t * 15) * 13 : 0, desiste = E.io(entre(t, 2.4, 2.9)); // massagem apressada, depois desiste
    const k = heroi('kiran', { x: 130, y: 6, resp: 0.1, pose: { ...CAIDO, raizDy: (CAIDO.raizDy ?? 0) + (m > 6 ? 0.012 : 0) }, expr: 'olhos-fechados' });
    heroi('amom', { x: lerp(520, 330, chega), y: 40, z: 40, vista: 'lado-esq', ocultar: ['mao-R'], pose: { ...JOELHO, tronco: 40 - 26 * desiste, cabeca: 16 - 26 * desiste, ombroR: lerp(-66 + m, -96, desiste), cotoveloR: lerp(-10, -100, desiste), ombroL: lerp(-58 + m, -20, desiste) }, expr: t < 0.6 ? 'preocupacao' : t < 2.4 ? 'determinacao' : 'medo', pano: { vento: 6 } });
    heroi('bromm', { x: 700, y: 26, resp: 0.1, pose: CAIDO, expr: 'olhos-fechados' });
    void k; fechar(tg, { brasas: 0.6 });
  }, [[0.1, 'passo'], [2.4, 'baque']]);
  plano('cura amom', 6.4, (c, t, tg) => {
    const ajo = { tronco: 46, cabeca: 14, pR: 0.34, pL: -0.42, aL: 55, ag: 0.55, ombroR: -40, cotoveloR: -30, itR: 20, ombroL: -74, cotoveloL: -26 };
    const fruto = entre(t, 0.35, 0.95), acorda = E.io(entre(t, 1.05, 1.6)), cura = E.io(entre(t, 2.0, 2.4)), sobe = E.io(entre(t, 2.9, 3.7)), fruto2 = entre(t, 3.95, 4.55), sobeK = E.io(entre(t, 4.7, 5.6));
    abrir(c, t, tg, cam(t, [[0, 620, -220, 1.4], [1.6, 600, -240, 1.35, 'io'], [2.6, 480, -270, 1.2, 'io'], [6.4, 440, -290, 1.17, 'io']]), { calor: 0.2, brasido: 1, luz: { rim: '#c8ff9a', rimF: 0.5, dir: 1 } });
    const a = heroi('ceelyn', { x: 830, y: 34, vista: 'lado-esq', ocultar: ['mao-R'], pose: ajo, expr: acorda > 0.5 ? 'alegria' : 'preocupacao', pano: { vento: 6 } });
    const br = heroi('bromm', { x: 640, y: 26, resp: acorda, pose: deita('bromm', { tronco: 30, cabeca: 4, pR: 0.36, pL: -0.42, aL: 55, ag: 0.5, ombroR: -50, cotoveloR: -20, itR: 6, ombroL: mistN(-20, -100, cura), cotoveloL: -20 }, 1 - acorda), expr: acorda < 0.6 ? 'olhos-fechados' : 'determinacao' });
    const am = heroi('amom', { x: 330, y: 40, z: 24, vista: t < 2.8 ? 'lado-esq' : 'lado-dir', resp: 1, ocultar: t < 2.8 ? ['mao-R'] : undefined, pose: mist(JOELHO, G.amom, sobe), expr: t < 2.8 ? 'preocupacao' : 'determinacao', pano: { vento: 8 } });
    const ki = heroi('kiran', { x: 130, y: 6, resp: sobeK, pose: deita('kiran', G.kiran, 1 - sobeK), expr: sobeK < 0.3 ? 'olhos-fechados' : 'determinacao', pano: { vento: 8 } });
    P.fx(61, (z) => { if (fruto2 > 0 && fruto2 < 1) { const u = E.io(fruto2), p = [lerp(br.maoL[0], ki.boca[0], u), lerp(br.maoL[1], ki.boca[1], u) - Math.sin(fruto2 * PI) * 330]; F.brilho(z, p, 60, '#ff7ab0', 1); z.fillStyle = '#e0437a'; z.beginPath(); z.arc(p[0], p[1], 11, 0, 7); z.fill(); } const k = Math.sin(entre(t, 4.5, 5.2) * PI); if (k > 0) F.brilho(z, ki.boca, 130 * k, '#c8ff8a', k); });
    P.fx(60, (z) => { if (fruto > 0 && fruto < 1) { const p = [lerp(a.maoL[0], br.boca[0], E.io(fruto)), lerp(a.maoL[1], br.boca[1], E.io(fruto)) - Math.sin(fruto * PI) * 60]; F.brilho(z, p, 60, '#ff7ab0', 1); z.fillStyle = '#e0437a'; z.beginPath(); z.arc(p[0], p[1], 11, 0, 7); z.fill(); } F.brilho(z, br.boca, 130 * Math.sin(entre(t, 0.95, 1.6) * PI), '#c8ff8a', Math.sin(entre(t, 0.95, 1.6) * PI)); for (let i = 0; i < 26; i++) { const u = clamp(entre(t, 2.2, 2.8) * 1.5 - F.h01(i, 91) * 0.5); if (u > 0 && u < 1) F.brilho(z, [lerp(br.maoL[0], am.peito[0], u), lerp(br.maoL[1], am.peito[1], u) - Math.sin(u * PI) * (60 + 110 * F.h01(i, 92))], 30, i % 2 ? '#c8ff8a' : '#ffffff', 1); } F.motes(z, [330, 0], tg, entre(t, 2.6, 2.9) * (1 - entre(t, 3.7, 4.3)), { cores: ['#8fdc6a', '#f4ffb0', '#fff'], n: 60, R: 140, alt: 480, tam: 9 }); });
    fechar(tg, { brasas: 0.5 });
  }, [[0.4, 'folhas'], [1.05, 'cura'], [2.1, 'cura'], [3.6, 'espada'], [4.55, 'cura']]);

  // ================================================================ 12. CEELYN E O d100
  const DADO = ['00', '10', '20', '30', '40', '50', '60', '70', '80', '90'], UNI = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
  const rotulos = (l, v) => [l[v], ...l.filter((_, i) => i !== v)];
  const dados = (k, [x, y], t, t0, dez, uni, R = 74) => { const u = entre(t, t0, t0 + 1.0); if (u <= 0) return; const g = (1 - E.out(u)) * 17, ap = E.volta(entre(t, t0, t0 + 0.25)), f = t > t0 + 1.0 ? 0.55 + 0.45 * Math.sin((t - t0) * 9) : 0; for (const s of [-1, 1]) { const px = x + s * R * 1.18, py = y - Math.abs(Math.sin(u * PI * 2.5)) * 90 * (1 - u); F.d10(k, [px, py], R * ap, [g * 0.9 * s, g, g * 0.4 * (1 + s * 0.3)], s < 0 ? rotulos(DADO, dez) : rotulos(UNI, uni), s < 0 ? '#3d4fc4' : '#7a4fd0', f); } };
  plano('magias de ceelyn', 4.8, (c, t, tg) => {
    const f0 = 0.5, f1 = 0.95, m0 = 2.75;
    const k1 = E.io(entre(t, 0.05, 0.4)), sol = E.out(entre(t, f0, f0 + 0.2)), k2 = E.io(entre(t, 2.3, 2.65)), sol2 = E.out(entre(t, m0, m0 + 0.2));
    abrir(c, t, tg, { ...cam(t, [[0, 940, -360, 1.45], [f0, 960, -370, 1.5], [f1, 2150, -850, 0.72, 'io'], [1.7, 2150, -850, 0.74], [2.3, 1000, -380, 1.35, 'io'], [m0, 1020, -390, 1.4], [3.35, 2150, -830, 0.68, 'io'], [4.8, 2150, -830, 0.72]]), treme: treme(t, [f1, 14, 0.3], [3.35, 30, 0.5]) }, { calor: 0.1, brasido: 1, luz: { rim: '#a8ccff', rimF: 0.7, dir: 1 } });
    const Q = dragao(t, soma(mist(D.alerta, { ...D.alto, olho: 1 }, E.io(entre(t, f1 + 0.1, f1 + 0.5)) * (1 - entre(t, 2.0, 2.5))), {}), { golpes: [[3.35, 0.7], [3.47, 0.5], [3.59, 0.5]] });
    const pose = mist(mist(G.ceelyn, { ...G.ceelyn, tronco: 8, ombroR: -30, cotoveloR: -70, itR: -12, ombroL: -102, cotoveloL: -4, pR: 0.4, pL: -0.42, ag: 0.1 }, t < 2 ? sol : sol2), { ...G.ceelyn, ombroL: -60, cotoveloL: -110, tronco: -6 }, t < 2 ? k1 * (1 - sol) : k2 * (1 - sol2));
    const a = heroi('ceelyn', { x: 860, y: 10, z: 10, pose, expr: t < 1.5 ? 'raiva' : t < 2.4 ? 'surpresa' : 'determinacao', pano: { vento: 14, onda: 12, freq: 2 } });
    heroi('khaeron', { x: 560, y: -40, expr: 'desconfianca' });
    P.fx(20, (z) => {
      const al = [Q.peito[0] - 30, Q.peito[1]];
      if (t > 0.15 && t < f0) F.brilho(z, a.maoL, 40 + 120 * entre(t, 0.15, f0), '#ff8a2a', 1);
      if (t >= f0 && t < f1) { const u = entre(t, f0, f1), p = [lerp(a.maoL[0], al[0], u), lerp(a.maoL[1], al[1], u)]; for (let i = 7; i >= 0; i--) { const v = Math.max(0, u - i * 0.035); F.brilho(z, [lerp(a.maoL[0], al[0], v), lerp(a.maoL[1], al[1], v)], 90 - i * 9, i ? '#ff5a1c' : '#ffd070', 1 - i * 0.1); } z.fillStyle = '#fff2c0'; z.beginPath(); z.arc(p[0], p[1], 24, 0, 7); z.fill(); }
      F.impacto(z, al, entre(t, f1, f1 + 0.5), 190, '#ff9a4a', 4); F.fumaca(z, al, tg, entre(t, f1 + 0.1, f1 + 0.3) * (1 - entre(t, 1.5, 2.0)), { n: 8, alt: 220, R: 40, cor: '#4a3a60' });
      if (t > 2.3 && t < m0) F.brilho(z, a.maoL, 150 * k2, '#e58cff', 1);
      for (let d = 0; d < 3; d++) { const s0 = m0 + 0.04 + d * 0.12, u = E.in(entre(t, s0, s0 + 0.56)); if (u <= 0 || u >= 1) continue; const arco = [-420, -130, 260][d]; const pt = (v) => [lerp(a.maoL[0], al[0] + d * 30, v), lerp(a.maoL[1], al[1] - 90 + d * 90, v) + Math.sin(v * PI) * arco]; for (let i = 9; i >= 0; i--) { const p = pt(Math.max(0, u - i * 0.03)); F.brilho(z, p, 74 - i * 6, i ? '#b86bff' : '#ffb0f0', 1 - i * 0.08); } const p = pt(u); z.fillStyle = '#fff'; z.beginPath(); z.arc(p[0], p[1], 16, 0, 7); z.fill(); }
      for (let d = 0; d < 3; d++) F.impacto(z, [al[0] + d * 30, al[1] - 90 + d * 90], entre(t, m0 + 0.6 + d * 0.12, m0 + 1.05 + d * 0.12), 170, '#e9b0ff', 30 + d);
    });
    fechar(tg, { brasas: 0.4 });
  }, [[0.15, 'carga'], [0.5, 'flecha'], [0.95, 'impacto'], [2.35, 'maldicao'], [2.75, 'brilho'], [3.35, 'impacto'], [3.47, 'impacto'], [3.59, 'impacto']]);
  plano('surto 17', 3.4, (c, t, tg) => {
    const cresce = entre(t, 1.75, 2.25);
    abrir(c, t, tg, { ...cam(t, [[0, 890, -520, 1.35], [1.5, 890, -530, 1.42, 'io'], [2.2, 890, -440, 1.9, 'out'], [3.4, 890, -440, 2.0]]), treme: treme(t, [1.35, 14, 0.3], [1.75, 16, 0.4]) }, { calor: 0.1, brasido: 1, luz: { rim: '#d8b8ff', rimF: 0.7, dir: 1, quente: { p: [880, -720], r: 520, cor: '#8f8aff', f: 0.5 } } });
    const esp = entre(t, 2.7, 3.4);
    const a = heroi('ceelyn', { x: 860, y: 10, z: 10, pose: trilha(t, [[0, { ...G.ceelyn, cabeca: -20, tronco: -4 }], [1.6, { ...G.ceelyn, cabeca: -22, tronco: -5, ombroL: -120, cotoveloL: -60 }], [1.95, { ...G.ceelyn, cabeca: 0, tronco: 0, ombroL: -40, cotoveloL: -100 }, 'out'], [2.6, { ...G.ceelyn, cabeca: 4, tronco: 2, ombroL: -40, cotoveloL: -100 }], [3.4, { ...G.ceelyn, cabeca: -24, tronco: -14, ombroL: -50, cotoveloL: -90 }, 'io']]), expr: t < 1.6 ? 'preocupacao' : t < 2.6 ? 'surpresa' : 'olhos-fechados', pano: { vento: 10 + 26 * Math.exp(-Math.max(0, t - 1.75) * 3) * (t > 1.75), onda: 12, freq: 2 } });
    P.fx(30, (z) => { F.barbaPenas(z, a, cresce, tg); if (t < 1.9) dados(z, [905, -735], t, 0.15, 1, 7, 100); F.surto(z, [860, -330], tg, entre(t, 1.65, 2.6), 420); if (esp > 0) F.brilho(z, a.boca, 70 * esp, '#ffd0f0', esp); });
    fechar(tg, { brasas: 0.3, clarao: 0.3 * Math.exp(-Math.abs(t - 1.75) * 16), corClarao: '#f4d8ff' });
  }, [[0.15, 'dados'], [1.15, 'dado'], [1.7, 'surto'], [2.65, 'prende']]);
  plano('espirro', 2.8, (c, t, tg) => {
    const e = 0.28, u = entre(t, e, 1.9);
    abrir(c, t, tg, { ...cam(t, [[0, 940, -440, 1.5], [e, 960, -440, 1.5], [0.8, 1420, -800, 0.74, 'out'], [2.8, 1540, -820, 0.76]]), treme: treme(t, [e, 46, 0.6]) }, { calor: 0.1, brasido: 1 });
    const atch = entre(t, 1.75, 2.05), Q = dragao(t, soma(trilha(t, [[0.5, D.alerta], [0.8, { ...D.alerta, pescocoA: -62, pescocoB: -4, cabeca: 2, olho: 0.1, mandibula: 16 }, 'out'], [1.55, { ...D.alerta, pescocoA: -70, pescocoB: -18, cabeca: -10, olho: 0.1, mandibula: 22 }], [1.8, { ...D.alerta, pescocoA: -50, pescocoB: 14, cabeca: 20, mandibula: 36, olho: 0.05 }, 'in'], [2.8, { ...D.alerta, olho: 0.5 }]]), { cabeca: t < 1.6 && t > 0.7 ? Math.sin(t * 26) * 5 : 0 }));
    const a = heroi('ceelyn', { x: 860, y: 10, z: 10, pose: trilha(t, [[0, { ...G.ceelyn, cabeca: -26, tronco: -16, ombroL: -50, cotoveloL: -90 }], [e, { ...G.ceelyn, cabeca: 20, tronco: 34, ag: 0.16, ombroL: 40, cotoveloL: -30, pL: -0.42 }, 'in'], [1.0, { ...G.ceelyn, cabeca: 6, tronco: 10 }]]), expr: t < 0.8 ? { ...d.expressoes['olhos-fechados'], boca: { forma: 'aberta', abertura: 0.9 } } : 'vergonha', pano: { vento: t < e ? 6 : -34 * Math.exp(-(t - e) * 2.4) + 6, onda: 12, freq: 2 } });
    P.fx(30, (z) => { if (t < e) F.barbaPenas(z, a, 1, tg); F.explosaoPenas(z, [a.boca[0], a.boca[1]], Math.atan2(-560, 700), u, { n: 130, alc: 1500, abre: 0.5, L: 105, chao: 100 }); F.impacto(z, a.boca, entre(t, e, e + 0.4), 190, '#ffd0f0'); if (atch > 0) { F.brilho(z, Q.boca, 260, '#ff9a4a', 1 - entre(t, 1.9, 2.3)); F.fumaca(z, Q.boca, tg, 1 - entre(t, 2.2, 2.8), { cor: '#4a3a60', alt: 260 }); F.explosaoPenas(z, Q.boca, 2.7, entre(t, 1.8, 2.8), { n: 26, alc: 700, L: 100 }); } });
    fechar(tg, { brasas: 0.3, clarao: t >= e && t < e + 0.08 ? 0.4 : 0, corClarao: '#ffe0f8' });
  }, [[0.26, 'espirro'], [0.35, 'penas'], [1.78, 'espirrao']]);
  plano('surto 95', 2.9, (c, t, tg) => {
    const v = entre(t, 1.5, 2.0);
    abrir(c, t, tg, { ...cam(t, [[0, 900, -520, 1.35], [1.35, 900, -530, 1.42], [1.75, 2250, -900, 0.7, 'io'], [2.9, 2350, -900, 0.78]]), treme: treme(t, [1.6, 26, 0.6]) }, { calor: 0.1, brasido: 1, luz: { rim: '#d8b8ff', rimF: 0.7, dir: 1 } });
    const Q = dragao(t, mist(D.alerta, { ...D.rugindo, pescocoA: -72, olho: 0.6 }, E.out(entre(t, 1.65, 1.95))), { aura: v > 0 ? { cor: '#ff3d6a', f: v } : null });
    heroi('ceelyn', { x: 860, y: 10, z: 10, pose: { ...G.ceelyn, cabeca: -18, tronco: -4, ombroL: -132, cotoveloL: -30 }, magia: 'mao-L', expr: t < 1.15 ? 'concentracao' : 'alegria', pano: { vento: 14, onda: 12, freq: 1.6 } });
    P.fx(30, (z) => { if (t < 1.75) dados(z, [905, -735], t, 0.05, 9, 5, 100); F.surto(z, [860, -330], tg, entre(t, 1.15, 1.9), 460); if (v > 0) { F.marca(z, [Q.peito[0] - 30, Q.peito[1]], tg * 1.6, v, 170, '#ff5a7a'); z.save(); z.strokeStyle = '#ff9ab0'; z.lineCap = 'round'; for (let i = 0; i < 9; i++) { const g = i / 9 * 6.28 + 0.3; let r = 150, px = Q.peito[0] - 30 + Math.cos(g) * r, py = Q.peito[1] + Math.sin(g) * r; z.lineWidth = 8; z.globalAlpha = v; z.beginPath(); z.moveTo(px, py); for (let j = 1; j < 5; j++) { r += 60 * v; const h = g + (F.h01(i, j) - 0.5) * 0.5; z.lineTo(Q.peito[0] - 30 + Math.cos(h) * r, Q.peito[1] + Math.sin(h) * r); } z.stroke(); } z.restore(); } });
    fechar(tg, { brasas: 0.3 });
  }, [[0.05, 'dados'], [1.05, 'dado'], [1.2, 'surto'], [1.55, 'trinca']]);

  // ================================================================ 13. GOLPE FINAL
  plano('todos juntos', 3.0, (c, t, tg) => {
    const G1 = [0.75, 1.15, 1.5, 1.85, 2.2];
    abrir(c, t, tg, { ...cam(t, [[0, 1600, -740, 0.58], [3.0, 1880, -800, 0.6, 'io']]), treme: treme(t, ...G1.map((q) => [q, 30, 0.35])) }, { calor: 0.12, brasido: 1, luz: { rim: '#ffd0a0', dir: 1, rimF: 0.5 } });
    const Q = dragao(t, soma(mist(D.alerta, { ...D.rugindo, pescocoA: -74 }, E.io(entre(t, 0.6, 1.2))), { corpo: -4 * entre(t, 1, 3) }), { aura: { cor: '#ff3d6a', f: 0.7 }, golpes: G1.map((q) => [q, 0.8]) });
    const pu = (0.62 + 0) * 100 * entre(t, 0, 0.5), so = t > 0.55; const ae = heroi('aerendir', { x: 420, y: -30, pose: { ...MIRA, itL: -20, ombroL: -108, ombroR: 66, puxada: so ? 0 : pu, ...(so && { cotoveloR: -70, ombroR: 100 }) }, expr: 'concentracao', pano: { vento: 22, onda: 12 } });
    const kh = heroi('khaeron', { x: 840, y: 84, pose: { ...G.khaeron, ombroR: -120, cotoveloR: 0, pR: 0.44, pL: -0.44, ag: 0.15 }, expr: 'raiva', pano: { vento: 20, onda: 12 } });
    const ce = heroi('ceelyn', { x: 640, y: -20, pose: { ...G.ceelyn, ombroL: -118, cotoveloL: -2, tronco: 8, pR: 0.36, pL: -0.4, ag: 0.1 }, expr: 'raiva', pano: { vento: 22, onda: 13 } });
    const ir = heroi('iris', { x: 1000, y: 0, z: -30, voo: 760 + 20 * Math.sin(tg * 3), sombra: 0, pose: { ...G.iris, ombroR: -104, cotoveloR: 0, itR: 84 }, pano: { vento: 22, onda: 12 } });
    const br = heroi('bromm', { x: 1090, y: 70, pose: { ...G.bromm, ombroR: -140, cotoveloR: -20, itR: 0, ombroL: -110, cotoveloL: -10 }, expr: 'raiva' });
    heroi('kiran', { x: 260, y: 60, pose: { ...G.kiran, tronco: 14, ag: 0.2 }, expr: 'raiva', pano: { vento: 14, onda: 12 } }); heroi('amom', { x: 1260, y: 40, pose: G.amom, expr: 'raiva', pano: { vento: 12 } });
    P.fx(80, (z) => { const al = [Q.peito[0] - 20, Q.peito[1]]; if (so && t < 0.76) { const s = entre(t, 0.55, 0.75); F.flecha(z, [lerp(ae.maoL[0], al[0], s), lerp(ae.maoL[1], al[1], s)], Math.atan2(al[1] - ae.maoL[1], al[0] - ae.maoL[0]), 160, { rastro: 700 }); } F.rajada(z, kh.maoR, [al[0], al[1] + 120], tg, entre(t, 1.05, 1.75)); if (t > 1.7) F.raio(z, ce.maoL, [al[0], al[1] + 40], tg, { f: 0.85 + 0.15 * Math.sin(t * 47), w: 17, amp: 120, ramos: 6 }); for (let i = 0; i < 3; i++) { const s = E.in(entre(t, 1.4 + i * 0.12, 1.95 + i * 0.12)), o = ir.ponta('R', 28); if (s > 0 && s < 1) { const m = [lerp(o[0], al[0], s), lerp(o[1], al[1] - 160, s) - Math.sin(s * PI) * (160 - i * 160)]; F.brilho(z, m, 120, '#c79bff', 1); z.fillStyle = '#fff'; z.beginPath(); z.arc(m[0], m[1], 15, 0, 7); z.fill(); } } F.motes(z, [br.maoL[0], br.maoL[1] + 60], tg, 0.9, { cores: ['#8fdc6a', '#fff'], R: 60, alt: 160, n: 18 }); G1.forEach((q, i) => F.impacto(z, [[al[0], al[1]], [al[0], al[1] + 120], [2600, -350], [al[0], al[1] + 20], [al[0] + 20, al[1] - 150]][i], entre(t, q, q + 0.45), 280, ['#c9ffe0', '#ffb0a0', '#cdb9ff', '#a8ccff', '#e9d3ff'][i], i + 2)); });
    P.fx(82, (z) => { const k = Math.sin(entre(t, 0.05, 1.3) * PI); if (k > 0) for (const x of [420, 840, 1260]) { F.brilho(z, [x, -330], 210 * k, '#ffe9a0', 0.7 * k); F.motes(z, [x, 0], tg, k, { cores: ['#ffe9a0', '#fff', '#a6f07c'], n: 26, R: 110, alt: 460, tam: 9 }); } }); // Bênção do Bromm
    flechasNoDragao(Q, t > 0.75 ? 2 : 1); fechar(tg, { brasas: 0.4 });
  }, [[0.55, 'flecha'], [0.75, 'cravada'], [1.05, 'rajada'], [1.15, 'impacto'], [1.5, 'chute'], [1.7, 'raio'], [1.85, 'impacto'], [2.0, 'dor'], [2.2, 'impacto']]);
  plano('estocada final', 3.3, (c, t, tg) => {
    // tempo dilatado no alto do salto
    const s = trilha(t, [[0, 0], [0.7, 0.42, 'lin'], [1.75, 0.6, 'lin'], [2.0, 1, 'in']]), bat = 2.0, x = lerp(1500, 2420, s), voo = Math.sin(Math.min(1, s * 0.86) * PI) * 900 * (s < 0.58 ? 1 : 1) , lento = entre(t, 0.6, 0.8) * (1 - entre(t, 1.75, 1.95)), hs = t >= bat && t < bat + 0.29;
    const alto = { tronco: -16, cabeca: 4, pR: 0.42, pL: -0.12, eR: 0.42, eL: 0.2, aL: 40, ombroR: 36, cotoveloR: -120, itR: 96, ombroL: -110, cotoveloL: -10 }, fura = { tronco: 40, cabeca: -20, pR: 0.2, pL: -0.6, eR: 0.3, eL: 0.35, aL: 60, aR: 20, ombroR: -140, cotoveloR: 0, itR: 104, ombroL: 40, cotoveloL: -30 };
    const vf = t < bat ? voo : lerp(Math.sin(0.86 * PI) * 900, 330, 0) ;
    abrir(c, t, tg, { ...cam(t, [[0, 1750, -560, 0.8], [0.7, 1930, -1010, 1.15, 'out'], [1.75, 2010, -1020, 1.3, 'lin'], [2.0, 2480, -760, 1.1, 'in'], [2.3, 2480, -760, 1.12], [3.3, 2300, -780, 0.72, 'out']]), treme: hs ? 6 : treme(t, [bat + 0.29, 74, 0.9]), rot: -0.05 * lento }, { calor: 0.12, brasido: 1, luz: { rim: '#ffb0c0', dir: 1, rimF: 0.7 } });
    const Q = dragao(t, mist({ ...D.alto, pescocoA: -90, pescocoB: -40, mandibula: 26 }, { ...D.alto, olho: 0.7 }, E.forte(entre(t, bat, bat + 0.35))), { aura: { cor: '#ff3d6a', f: 0.8 }, golpes: [[bat + 0.29, 0.7]], vida: lento > 0.5 ? 0.3 : 1 });
    const est = t < bat ? { x, voo } : { x: 2470 - 40 * entre(t, bat, 2.3) * 0 - 260 * E.io(entre(t, 2.5, 3.1)), voo: 640 * (1 - E.in(entre(t, 2.5, 3.0))) }; if (t < bat) est.voo = lerp(voo, 640, E.in(entre(t, 1.75, bat))); void vf;
    const pose = t < 2.5 ? mist(mist(corre('amom', x, { itR: 120 }), alto, E.out(entre(t, 0.05, 0.3))), fura, E.in(entre(t, 1.7, bat))) : mist(fura, { ...G.amom, ag: 0.4 }, E.io(entre(t, 2.5, 3.0)));
    for (let i = 4; i > 0; i--) if (t < bat && t > 1.7) P.ator('amom', { x: est.x - i * 46, voo: est.voo + i * 26, pose, y: 30, z: 29, eco: '#ff5a7a', alfa: 0.3 - i * 0.05 });
    const a = heroi('amom', { ...est, y: 30, z: 30, pose, resp: 0, sombra: 0.5, expr: 'raiva', pano: { vento: 30, onda: 14, freq: lento > 0.3 ? 0.7 : 2.4 }, luz: { rim: '#ffd0e0', rimF: 0.9 } });
    P.fx(60, (z) => { F.marca(z, [Q.peito[0] - 30, Q.peito[1]], tg, 1 - entre(t, bat + 0.3, bat + 0.6), 170, '#ff5a7a'); if (lento > 0) { const p = a.ponta('R', 40); F.brilho(z, p, 130, '#ffffff', lento); } F.impacto(z, [Q.peito[0] - 30, Q.peito[1]], entre(t, bat + 0.04, bat + 0.8), 300, '#fff0f4', 21); F.impacto(z, [Q.peito[0] - 30, Q.peito[1]], entre(t, bat + 0.29, bat + 0.9), 480, '#ff9ab0', 5); F.pedras(z, [Q.peito[0], Q.peito[1]], t - bat - 0.29, 18, 1100, '#c4202b'); });
    flechasNoDragao(Q, 2);
    fechar(tg, { brasas: 0.4, faixa: E.io(entre(t, 0.4, 0.8)), clarao: hs ? 0.12 : t > bat + 0.29 ? 0.95 * (1 - entre(t, bat + 0.29, bat + 0.55)) : 0, frente: (k) => { F.velocidade(P, t, t > 1.75 && t < bat ? 1 : 0, 0.5); if (hs) { const c2 = P.ctx; c2.setTransform(1, 0, 0, 1, 0, 0); c2.globalCompositeOperation = 'saturation'; c2.fillStyle = '#808080'; c2.fillRect(0, 0, W, H); c2.globalCompositeOperation = 'source-over'; F.foco(P, [Q.peito[0] - 30, Q.peito[1]], t, 0.9); } void k; } });
  }, [[0.05, 'salto'], [0.65, 'lento'], [1.75, 'zunido'], [2.0, 'estocada'], [2.29, 'final']]);
  const CHAO = [['aerendir', 260, -40], ['khaeron', 800, -20], ['ceelyn', 640, 36], ['bromm', 470, 66], ['kiran', 120, 56]];
  plano('era só isso', 2.6, (c, t, tg) => {
    abrir(c, t, tg, cam(t, [[0, 2200, -900, 0.88], [2.6, 2130, -960, 0.98, 'io']]), { calor: 0.15, brasido: 0.8, luz: { rim: '#ff9a6a', rimF: 0.6, dir: 1 } });
    const Q = dragao(t, { ...mist(D.alto, D.alerta, E.io(entre(t, 0, 1.0))), olho: t < 0.7 ? 0.25 : 1 }, { vida: 0.6 }); flechasNoDragao(Q, 2);
    fechar(tg, { faixa: 1 });
  }, [[0.15, 'tremor']]);
  plano('massacre', 7.6, (c, t, tg) => {
    const morde = 1.0, cauda = 2.55, asas = 4.1;
    abrir(c, t, tg, { ...cam(t, [[0, 2100, -640, 0.66], [morde, 2250, -460, 0.88, 'io'], [1.8, 1900, -500, 0.7, 'io'], [cauda, 1250, -420, 0.82, 'io'], [3.4, 1500, -640, 0.6, 'io'], [asas, 1250, -600, 0.62, 'io'], [7.6, 900, -420, 0.8, 'io']]), treme: treme(t, [morde, 52, 0.7], [cauda, 48, 0.7], [asas, 70, 1.2], [asas + 0.6, 40, 0.8]) }, { calor: 0.2, brasido: 1, luz: { rim: '#ff9a6a', rimF: 0.6, dir: 1 } });
    const lunge = E.forte(entre(t, morde - 0.25, morde)) * (1 - E.io(entre(t, morde + 0.3, morde + 0.9))), buf = E.io(entre(t, asas - 0.5, asas - 0.1)) * (1 - E.io(entre(t, asas + 1.4, asas + 2.0)));
    let p = mist(D.alerta, { ...D.garra, dpX: 0.8, dpY: -0.3, corpo: 8, pescocoA: -24, pescocoB: 24, cabeca: 16, mandibula: 34 }, lunge); p = mist(p, { ...D.rugindo, asaAbre: 1.1, asa: -20 + 40 * Math.sin((t - asas) * 9) }, buf);
    const Q = dragao(t, p, { x: DX - 220 * lunge }); flechasNoDragao(Q, 2);
    const cai = (q, d = 0.45) => E.in(entre(t, q, q + d));
    const am = cai(morde, 0.35); heroi('amom', { x: 2320 - 260 * am, y: 30, voo: 180 * Math.sin(am * PI), resp: 1 - am, pose: deita('amom', G.amom, am), branco: pisca(t, morde), expr: am > 0.6 ? 'olhos-fechados' : 'medo' });
    const quando = { khaeron: cauda, ceelyn: asas + 0.1, bromm: asas + 0.2, kiran: asas + 0.15, aerendir: 99 };
    for (const [id, x, y] of CHAO) { const q = quando[id], k = cai(q), recuo = id === 'aerendir' ? E.out(entre(t, asas, asas + 0.5)) : 0; heroi(id, { x: x - 140 * k - 110 * recuo, y, voo: 130 * Math.sin(k * PI), resp: 1 - k, pose: k > 0 ? caido(id, k) : { ...G[id], tronco: (G[id].tronco ?? 0) - 16 * recuo, cabeca: -18 }, branco: pisca(t, q), expr: k > 0.6 ? 'olhos-fechados' : 'medo', pano: { vento: 8 + 50 * buf, onda: 11, freq: 2.4 } }); }
    const ir = cai(asas + 0.05, 0.8); heroi('iris', { x: 1120 - 300 * ir, y: 0, voo: (520 + 24 * Math.sin(tg * 3)) * (1 - ir), batida: ir > 0 ? 0 : undefined, resp: 1 - ir, sombra: ir, pose: deita('iris', G.iris, E.io(entre(t, asas + 0.25, asas + 0.85))), expr: ir > 0.6 ? 'olhos-fechados' : 'medo', pano: { vento: 14 + 30 * buf, onda: 12 } });
    P.fx(60, (z) => {
      F.impacto(z, [2180, -260], entre(t, morde, morde + 0.55), 360, '#ffb08a', 41);
      F.corte(z, [1500, -200], 900, 0.5, 3.4, entre(t, cauda - 0.25, cauda + 0.25), '#ffb0a0', 0.16); F.impacto(z, [760, -220], entre(t, cauda, cauda + 0.5), 280, '#ffd0c0', 42); F.poeira(z, [900, 30], entre(t, cauda, cauda + 1.0), 900, 22);
      for (let i = 0; i < 3; i++) F.ondas(z, [2300 - i * 120, -340], PI, t, entre(t, asas - 0.1 + i * 0.22, asas + 1.0 + i * 0.22), '#ffd9b0');
      F.poeira(z, [900, 40], entre(t, asas, asas + 1.8), 2100, 44); F.pedras(z, [1100, 20], t - asas, 34, 1300);
    });
    fechar(tg, { brasas: 0.6, faixa: 1, clarao: (t > morde && t < morde + 0.09) || (t > asas && t < asas + 0.09) ? 0.5 : 0, corClarao: '#ff9a7a', frente: () => F.velocidade(P, t, 0.8 * buf, PI, '#ffd9b0') });
  }, [[0.75, 'garra'], [1.0, 'mordida'], [1.1, 'dor'], [2.3, 'garra'], [2.55, 'baque'], [3.7, 'mergulho'], [4.1, 'queda'], [4.2, 'vento'], [4.9, 'tombo']]);
  plano('fuga', 5.6, (c, t, tg) => {
    const vira = t > 1.7, anda1 = E.io(entre(t, 2.1, 2.5)), x = 560 - 330 * Math.max(0, t - 2.3);
    abrir(c, t, tg, { ...cam(t, [[0, 620, -250, 1.5], [1.7, 600, -270, 1.6, 'io'], [2.6, 520, -300, 1.25, 'io'], [5.6, 180, -300, 1.1, 'io']]) }, { calor: 0.2, brasido: 1, luz: { rim: '#ffb060', rimF: 0.55, dir: 1 } });
    heroi('kiran', { x: 1180, y: 8, pose: CAIDO, resp: 0.15, expr: 'olhos-fechados' }); heroi('khaeron', { x: 760, y: 30, pose: CAIDO, resp: 0.15, expr: 'olhos-fechados' }); heroi('ceelyn', { x: 1050, y: 60, pose: CAIDO, resp: 0.15, expr: 'olhos-fechados' }); heroi('bromm', { x: 360, y: 80, pose: CAIDO, resp: 0.15, expr: 'olhos-fechados' });
    const pose = vira ? mist({ ...PE.aerendir, tronco: 6 }, anda('aerendir', -x, { f: 1 }), anda1) : { ...PE.aerendir, cabeca: t < 0.8 ? -20 : 14, tronco: 4 };
    heroi('aerendir', { x: vira ? Math.min(560, x) : 560, y: -20, vista: vira ? 'lado-esq' : 'lado-dir', pose, expr: t < 0.8 ? 'preocupacao' : 'desconfianca', pano: { vento: 10, onda: 8 } });
    P.fx(30, (z) => { F.fumaca(z, [900, 20], tg, 1, { n: 10, alt: 420, R: 46, cor: '#2a2240' }); F.brilho(z, [900, -30], 60 + 16 * Math.sin(tg * 5), '#ffd070', 0.9); z.fillStyle = '#ffd86a'; for (let i = 0; i < 6; i++) { z.beginPath(); z.ellipse(880 + i * 13, -10 - (i % 3) * 9, 14, 7, 0, 0, 7); z.fill(); } });
    fechar(tg, { faixa: 1, brasas: 0.6 });
  }, [[0.6, 'vento'], ...Array.from({ length: 7 }, (_, i) => [2.4 + i * 0.4, 'passo'])]);
  plano('fim', 8.4, (c, t, tg) => {
    const abre = t > 2.6, desce = E.io(entre(t, 3.0, 4.4)), X = 1300;
    const ca = el.ancoras('amom', { x: X, y: 30, pose: CAIDO }).cabeca;
    abrir(c, t, tg, { ...cam(t, [[0, ca[0] + 180, ca[1] - 190, 1.25], [2.4, ca[0] + 40, ca[1] - 30, 2.5, 'io'], [3.0, ca[0] + 40, ca[1] - 30, 2.55], [4.4, ca[0] + 260, ca[1] - 250, 1.22, 'io'], [8.4, ca[0] + 230, ca[1] - 230, 1.34, 'io']]) }, { calor: 0.1, brasido: 0.5, luz: { rim: '#ff8a5c', rimF: 0.3 + 0.5 * desce, dir: 1 } });
    const perto = { ...D.alerta, pescocoA: -8, pescocoB: 46, pescocoS: -20, cabeca: 14, mandibula: 8 }, pose = mist(D.alto, perto, desce);
    const boca = el.svg(DR, { vista: 'lado-esq', pose }).anat.pontos.boca;
    const Q = dragao(t, pose, { vida: 0.35, x: ca[0] + lerp(1500, 250, desce) + boca[0], z: -45, sombra: 0 });
    heroi('amom', { x: X, y: 30, pose: CAIDO, resp: abre ? 0.5 : 0.1, expr: abre ? 'surpresa' : 'olhos-fechados' });
    P.fx(30, (z) => { F.fumaca(z, Q.boca, tg, entre(t, 4.4, 4.8), { n: 6, alt: 120, R: 14, cor: '#8f86c4' }); if (abre) F.brilho(z, ca, 60 * (1 - entre(t, 2.6, 3.4)), '#ffd070', 1); });
    const preto = E.io(entre(t, 6.3, 6.45));
    fechar(tg, { faixa: 1, preto, frente: () => {} });
    if (preto > 0.99) { P.tela(c); c.save(); c.globalAlpha = E.io(entre(t, 6.7, 7.3)); c.textAlign = 'center'; c.fillStyle = '#e3bd6a'; c.font = '700 64px Cinzel, Georgia, serif'; if (P.vert) { c.fillText('Nem toda história', 540, 850); c.fillText('termina bem', 540, 930); } else c.fillText('Nem toda história termina bem', 960, 520); c.fillStyle = '#f6ead0'; c.font = '500 34px Alegreya, Georgia, serif'; c.fillText('continua?', P.CX, P.vert ? 1020 : 600); c.restore(); }
  }, [[0.3, 'fim'], [2.6, 'lento'], [3.2, 'inspira'], [6.3, 'final']]);

  // roteiro de mesa: falas em fila, plano esticado (quase parado no ponto "p") quando fala ou carta não cabem
  const falas = d.falas ?? {}, ev = { falas: [], cartas: [], pv: [], estados: [], caidos: [], visivel: [], urso: [0, 0] }, RAST = 0.05;
  let t0 = 0, livre = 0; const sons = [];
  for (const p of planos) {
    const R = PLANOS[p.nome] ?? {}, ini = t0 / FPS; let fim = p.dur, cursor = Math.max(0, livre - ini);
    const fs = (R.falas ?? []).map(([id, em]) => { const f = falas[id]; if (!f) return null; const a = Math.max(em, cursor); cursor = a + f.dur + 0.2; fim = Math.max(fim, a + f.dur + 0.3); return { id, a, ...f }; }).filter(Boolean);
    for (const k of R.cartas ?? []) fim = Math.max(fim, k.em + k.min);
    const extra = fim - p.dur, q = R.p ?? p.dur - 0.12, real = (a) => (a <= q ? a : a <= q + RAST * extra ? q + (a - q) / RAST : a + extra * (1 - RAST));
    p.real = real; p.anim = (t) => (t <= q ? t : t <= q + extra ? q + (t - q) * RAST : t - extra * (1 - RAST));
    p.total = p.dur + extra; p.n = Math.round(p.total * FPS); p.i = t0; t0 += p.n;
    for (const f of fs) { ev.falas.push({ id: f.id, t: ini + f.a, dur: f.dur, quem: f.quem, texto: f.texto, env: f.env }); livre = ini + f.a + f.dur + 0.15; }
    const k = R.cartas ?? [];
    k.forEach((c, i) => { const de = ini + real(c.em), seg = k.slice(i + 1), prox = seg.find((o) => o.lado === c.lado) ?? (P.vert ? seg.find((o) => real(o.em) - real(c.em) >= c.min - 0.1) : undefined); // na vertical há uma coluna só: a carta seguinte substitui a anterior, ou empilha se ela ainda não foi lida
      ev.cartas.push({ ...c, t: de, dur: (prox ? ini + real(prox.em) : ini + p.total) - de }); });
    for (const [a, id, dv, tipo, grande] of R.pv ?? []) ev.pv.push({ t: ini + real(a), id, d: dv, tipo, grande });
    for (const [a, e] of R.estados ?? []) ev.estados.push({ t: ini + real(a), ...e });
    for (const [a, id, sobe] of R.caidos ?? []) ev.caidos.push({ t: ini + real(a), id, sobe });
    for (const [a, s] of p.sons) sons.push({ t: +(ini + real(a)).toFixed(3), som: s });
  }
  ev.pv.sort((a, b) => a.t - b.t); ev.caidos.sort((a, b) => a.t - b.t);
  const em = (n) => planos.find((p) => p.nome === n).i / FPS;
  ev.visivel = [[em('queda') + 2.4, em('fuga') + 0.4]]; ev.urso = [em('forma selvagem') + 1.25, em('sopro') + 2.95];
  for (const k of ev.cartas) if (k.t + k.dur > em('fuga') && k.t < em('fuga')) k.dur = em('fuga') - k.t;
  const preto = em('fim') + planos.find((p) => p.nome === 'fim').real(6.3); // nenhuma carta sobre o título final
  for (const k of ev.cartas) if (k.t < preto && k.t + k.dur > preto) k.dur = preto - k.t;
  const fimLuta = em('fuga'); for (const e of ev.estados) e.fim = fimLuta;
  const hud = new Hud(el, ev);
  return {
    quadros: t0,
    planos: planos.map((p) => ({ nome: p.nome, t: +(p.i / FPS).toFixed(3), dur: +p.total.toFixed(3) })),
    sons,
    falas: ev.falas.map(({ id, t, quem, dur }) => ({ id, t: +t.toFixed(3), quem, dur })),
    quadro(c, n) {
      const p = planos.findLast((q) => n >= q.i), tg = n / FPS, f = hud.falando(tg); armar(n >= planos[4].i);
      P.boca = f ? { quem: f.quem, v: f.env?.[Math.floor((tg - f.t) * FPS)] ?? 0 } : null;
      P.plano = { nome: p.nome, t: p.anim((n - p.i) / FPS) }; p.f(c, P.plano.t, tg); hud.desenhar(P, tg);
    },
  };
}
