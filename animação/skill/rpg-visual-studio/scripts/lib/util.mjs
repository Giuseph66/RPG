// Utilidades geométricas e de cor. Sem dependências: roda no Node e no navegador.

export const PX_POR_CM = 480 / 175; // humano de 175 cm = 480 px na escala 1

export function hex(c) {
  let s = String(c).trim().replace('#', '');
  if (s.length === 3) s = s.split('').map((ch) => ch + ch).join('');
  if (!/^[0-9a-fA-F]{6}$/.test(s)) throw new Error(`cor inválida: ${c}`);
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16));
}

export function mix(a, b, t) {
  const A = hex(a), B = hex(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

export const darken = (c, t) => mix(c, '#000000', t);
export const lighten = (c, t) => mix(c, '#ffffff', t);

export function luminance(c) {
  const [r, g, b] = hex(c).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export const n = (v) => {
  if (!Number.isFinite(v)) throw new Error(`número inválido na geometria: ${v}`);
  return Math.round(v * 100) / 100;
};

// retângulo arredondado como path
export function rr(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  return `M${n(x + r)},${n(y)} H${n(x + w - r)} A${n(r)},${n(r)} 0 0 1 ${n(x + w)},${n(y + r)} V${n(y + h - r)} A${n(r)},${n(r)} 0 0 1 ${n(x + w - r)},${n(y + h)} H${n(x + r)} A${n(r)},${n(r)} 0 0 1 ${n(x)},${n(y + h - r)} V${n(y + r)} A${n(r)},${n(r)} 0 0 1 ${n(x + r)},${n(y)} Z`;
}

export function ell(cx, cy, rx, ry = rx) {
  return `M${n(cx - rx)},${n(cy)} A${n(rx)},${n(ry)} 0 1 0 ${n(cx + rx)},${n(cy)} A${n(rx)},${n(ry)} 0 1 0 ${n(cx - rx)},${n(cy)} Z`;
}

// segmento cônico vertical (pivô em 0,0, aponta para +y), pontas arredondadas
export function capsule(len, w0, w1) {
  const a = w0 / 2, b = w1 / 2;
  return `M${n(-a)},0 A${n(a)},${n(a)} 0 0 1 ${n(a)},0 L${n(b)},${n(len)} A${n(b)},${n(b)} 0 0 1 ${n(-b)},${n(len)} Z`;
}

// polígono com pontos [[x,y],...]
export const poly = (pts) => 'M' + pts.map(([x, y]) => `${n(x)},${n(y)}`).join(' L') + ' Z';

// barra em zigue-zague entre (x0,y) e (x1,y); dentes para baixo
export function zigzag(x0, x1, y, dentes, prof, irregular = 0, seed = 1) {
  const rnd = rng(seed);
  const pts = [];
  const step = (x1 - x0) / (dentes * 2);
  for (let i = 0; i <= dentes * 2; i++) {
    const x = x0 + step * i;
    const down = i % 2 === 1 ? prof * (1 + (rnd() - 0.5) * irregular) : 0;
    pts.push(`${n(x)},${n(y + down)}`);
  }
  return pts.join(' L');
}

// gerador pseudoaleatório determinístico (mulberry32)
export function rng(seed = 1) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function deepMerge(base, over) {
  if (over === undefined) return base;
  if (Array.isArray(base) || Array.isArray(over) || typeof base !== 'object' || typeof over !== 'object' || !base || !over) return over;
  const out = { ...base };
  for (const k of Object.keys(over)) out[k] = deepMerge(base[k], over[k]);
  return out;
}

// Transforma um path absoluto (M L H V C S Q T A Z): escala, espelha e desloca.
// Permite desenhar formas em "unidades de cabeça" e converter para px.
const ARIDADE = { M: 2, L: 2, T: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, A: 7, Z: 0 };
export function tpath(d, { sx = 1, sy = sx, dx = 0, dy = 0 } = {}) {
  const tokens = d.match(/[MLHVCSQTAZmlhvcsqtaz]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
  let out = '';
  let cmd = null;
  let i = 0;
  while (i < tokens.length) {
    const t = tokens[i];
    if (/[A-Za-z]/.test(t)) {
      if (t !== t.toUpperCase()) throw new Error(`tpath só aceita comandos absolutos: ${t}`);
      cmd = t; out += ` ${t}`; i++;
      if (cmd === 'Z') continue;
    }
    const ar = ARIDADE[cmd];
    if (!ar) { i++; continue; }
    const v = tokens.slice(i, i + ar).map(Number);
    i += ar;
    let r;
    if (cmd === 'H') r = [v[0] * sx + dx];
    else if (cmd === 'V') r = [v[0] * sy + dy];
    else if (cmd === 'A') {
      const sweep = sx * sy < 0 ? 1 - v[4] : v[4];
      r = [Math.abs(v[0] * sx), Math.abs(v[1] * sy), v[2], v[3], sweep, v[5] * sx + dx, v[6] * sy + dy];
      out += ' ' + r.map((x, j) => (j >= 2 && j <= 4 ? x : n(x))).join(',');
      continue;
    } else r = v.map((x, j) => (j % 2 === 0 ? x * sx + dx : x * sy + dy));
    out += ' ' + r.map(n).join(',');
  }
  return out.trim();
}

export const deg = (r) => (r * 180) / Math.PI;
export const rad = (d) => (d * Math.PI) / 180;

/**
 * Aplica f(x, y) -> [x, y] a cada ponto absoluto de um path (H/V viram L).
 * Comandos relativos (minúsculos) passam intactos: servem a detalhes pequenos.
 */
export function mapPath(d, f) {
  const tokens = d.match(/[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
  let out = '', cmd = null, i = 0, cx = 0, cy = 0;
  while (i < tokens.length) {
    if (/[A-Za-z]/.test(tokens[i])) { cmd = tokens[i++]; if (cmd.toUpperCase() === 'Z') { out += ' Z'; continue; } }
    const ar = ARIDADE[cmd.toUpperCase()];
    if (!ar) { i++; continue; }
    const v = tokens.slice(i, i + ar).map(Number);
    i += ar;
    if (cmd !== cmd.toUpperCase()) { out += ` ${cmd}${v.join(',')}`; continue; }
    if (cmd === 'H' || cmd === 'V') {
      if (cmd === 'H') cx = v[0]; else cy = v[0];
      out += ` L${f(cx, cy).map(n).join(',')}`;
    } else if (cmd === 'A') {
      cx = v[5]; cy = v[6];
      out += ` A${v.slice(0, 5).join(',')},${f(cx, cy).map(n).join(',')}`;
    } else {
      const r = [];
      for (let j = 0; j < ar; j += 2) r.push(...f(v[j], v[j + 1]));
      cx = v[ar - 2]; cy = v[ar - 1];
      out += ` ${cmd}${r.map(n).join(',')}`;
    }
  }
  return out.trim();
}
