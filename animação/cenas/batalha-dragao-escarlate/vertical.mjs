// Enquadramento 1080×1920 (Reels). Ação em cima, cartas sobre o chão, fala e grupo abaixo, tudo fora dos botões do aplicativo.
import { trilha } from '/skill/rpg-visual-studio/scripts/lib/anima.mjs';

export const MESA = { barra: 285, carta: 1285, fala: 1365, grupo: [1492, 1576], esq: 60, larg: 880 };

// Por plano: k = zoom em relação à câmera horizontal, dx/dy = desvio no mundo, cy = altura do foco na tela,
// ou ks = câmera própria [t, x, y, z, suavização].
const PLANOS = {
  caminhada: { k: 0.88, cy: 860 }, rostos: { cy: 740 }, guarda: { cy: 780 }, mira: { k: 0.8 },
  'rajada de golpes': { cy: 620, ks: [[0, 2430, -170, 0.95], [1.1, 2470, -170, 1.05], [1.4, 2430, -200, 0.9], [1.7, 2300, -380, 0.6, 'out'], [3.0, 2200, -410, 0.49, 'io']] },
  amom: { cy: 640, ks: [[0, 1800, -330, 0.8], [0.62, 2330, -350, 0.82, 'lin'], [1.8, 2340, -350, 0.85], [2.4, 1850, -150, 0.62, 'out'], [4.0, 1600, -90, 0.8, 'io']] },
  'forma selvagem': { k: 0.68, dx: 60 }, 'urso ataca': { k: 0.68, dy: 240 },
  khaeron: { k: 0.72, dy: 130 }, 'rajada e gelo': { k: 0.6, dy: 80 }, 'fogo das fadas': { dy: 100 }, 'orbe cromática': { ks: [[0, 1160, -1080, 1.0], [0.85, 1200, -1090, 0.95], [1.4, 1800, -1330, 0.58, 'io'], [2.6, 1900, -1180, 0.45, 'out']] },
  sopro: { k: 0.7, dy: 230 }, medicina: { dy: 45 }, 'cura amom': { dy: 40 },
  'surto 17': { cy: 640, ks: [[0, 890, -430, 0.72], [1.5, 890, -420, 0.76, 'io'], [2.2, 890, -330, 1.25, 'out'], [3.4, 890, -330, 1.3]] },
  espirro: { k: 0.65, dx: 80, cy: 780 },
  'surto 95': { cy: 640, ks: [[0, 900, -430, 0.72], [1.35, 900, -420, 0.76], [1.75, 2250, -880, 0.52, 'io'], [2.9, 2330, -880, 0.58]] },
  'estocada final': { k: 0.64, dy: 150 }, 'todos juntos': { k: 0.69, dx: -280, dy: 460 }, 'era só isso': { dx: -60 }, massacre: { dy: 70 },
  fuga: { cy: 860 }, fim: { dy: 40 },
};
const PADRAO = { k: 0.75, dx: 0, dy: 0, cy: 720 };

export function enquadrar(nome, t, cam) {
  const v = { ...PADRAO, ...PLANOS[nome] };
  if (v.ks) { const e = (i) => trilha(t, v.ks.map((q) => [q[0], q[i], q[4]])); return { ...cam, x: e(1), y: e(2), z: e(3), cy: v.cy }; }
  return { ...cam, x: cam.x + v.dx, y: cam.y + v.dy, z: cam.z * v.k, cy: v.cy };
}
