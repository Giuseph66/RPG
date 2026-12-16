// Renderização SVG -> PNG/WebP com Chromium headless (sem dependências npm).
// Por que Chromium: é o motor que vai exibir os SVGs (web/Remotion), suporta
// mix-blend-mode, filtros e máscaras; resvg/cairosvg ignoram parte disso.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

export function acharChromium() {
  const cands = [process.env.RVS_CHROMIUM, 'chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable'].filter(Boolean);
  for (const c of cands) {
    try { execFileSync('which', [c], { stdio: 'pipe' }); return c; } catch { /* próximo */ }
  }
  return null;
}

export function temMagick() {
  try { execFileSync('magick', ['-version'], { stdio: 'pipe' }); return true; } catch { return false; }
}

export function dimensoesSvg(svg) {
  const w = svg.match(/<svg[^>]*\swidth="([\d.]+)"/), h = svg.match(/<svg[^>]*\sheight="([\d.]+)"/);
  if (!w || !h) throw new Error('SVG sem width/height na raiz');
  return { w: Math.round(+w[1]), h: Math.round(+h[1]) };
}

/**
 * Renderiza um arquivo SVG em PNG. fundo: null = transparente, ou cor CSS.
 * escala: fator de pixels (2 = retina). Retorna o caminho de saída.
 */
export function renderPng(svgPath, outPath, { escala = 1, fundo = null } = {}) {
  const chrome = acharChromium();
  if (!chrome) throw new Error('Chromium não encontrado (defina RVS_CHROMIUM)');
  const svg = readFileSync(svgPath, 'utf8');
  const { w, h } = dimensoesSvg(svg);
  const dir = mkdtempSync(join(tmpdir(), 'rvs-'));
  try {
    const html = join(dir, 'p.html');
    writeFileSync(html, `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:${fundo ?? 'transparent'};overflow:hidden}img{display:block}</style><img src="file://${resolve(svgPath)}" width="${w}" height="${h}">`);
    const shot = join(dir, 's.png');
    execFileSync(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-sandbox', '--allow-file-access-from-files',
      `--force-device-scale-factor=${escala}`, '--default-background-color=00000000', `--window-size=${w},${h + 240}`,
      `--screenshot=${shot}`, `file://${html}`], { stdio: 'pipe', timeout: 120000 });
    if (!existsSync(shot)) throw new Error('Chromium não gerou screenshot');
    if (!temMagick()) throw new Error('ImageMagick (magick) é necessário para recortar a captura');
    execFileSync('magick', [shot, '-crop', `${w * escala}x${h * escala}+0+0`, '+repage', resolve(outPath)], { stdio: 'pipe' });
    return outPath;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function converter(entrada, saida, args = []) {
  execFileSync('magick', [entrada, ...args, saida], { stdio: 'pipe' });
  return saida;
}

/** Diferença de pixels entre duas imagens. Retorna { rmse, diffPath } */
export function compararImagens(a, b, diffPath) {
  let out = '';
  try {
    execFileSync('magick', ['compare', '-metric', 'RMSE', a, b, diffPath], { stdio: 'pipe' });
  } catch (e) {
    out = String(e.stderr ?? '');
    if (!/\(/.test(out)) throw e; // compare sai com código 1 quando há diferença
  }
  const m = out.match(/\(([\d.e-]+)\)/);
  return { rmse: m ? Number(m[1]) : 0, diffPath };
}

/** Lê a imagem e devolve { w, h, alpha } */
export function infoImagem(p) {
  const s = execFileSync('magick', ['identify', '-format', '%w %h %A', p], { stdio: 'pipe' }).toString().trim().split(' ');
  return { w: +s[0], h: +s[1], alpha: /true|blend/i.test(s[2]) };
}
