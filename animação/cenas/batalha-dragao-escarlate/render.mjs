#!/usr/bin/env node
// Renderiza a cena: servidor local + N Chromium sem janela, cada um com uma faixa de quadros.
//   node render.mjs --quadros 0,24,48 [--esc 0.5] [--saida pasta]     quadros avulsos
//   node render.mjs --folha 1.0 [--esc 0.25]                          folha de contato (a cada N s)
//   ... --vertical                                                   1080×1920 (Reels), câmera em vertical.mjs
//   node render.mjs --tudo [--trab 5] [--video saida.mp4]             filme inteiro
import http from 'node:http';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync, rmSync, mkdtempSync } from 'node:fs';
import { join, resolve, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const AQUI = dirname(fileURLToPath(import.meta.url)), RAIZ = resolve(AQUI, '../..');
const LIB = join(RAIZ, 'skill/rpg-visual-studio/scripts/lib');
const { carregarBibliotecas, carregarPersonagem, lerJson } = await import(join(LIB, 'data.mjs'));
const { acharChromium } = await import(join(LIB, 'render.mjs'));
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : (process.argv[i + 1]?.startsWith('--') || process.argv[i + 1] === undefined ? true : process.argv[i + 1]); };

const lib = carregarBibliotecas(RAIZ), entidades = {};
for (const id of ['aerendir', 'amom', 'bromm', 'ceelyn', 'iris', 'khaeron', 'kiran']) entidades[id] = carregarPersonagem(join(RAIZ, 'personagens', id) + '@1.1.0').dados;
for (const id of ['dragao-vermelho-escarlate', 'urso-marrom']) entidades[id] = lerJson(join(RAIZ, 'criaturas', id, 'v1.0.0/criatura.json'));
const vozes = arg('falas', 'falas'), linha = vozes === 'falas' ? 'linha-do-tempo.json' : `linha-do-tempo-${vozes}.json`; // --falas falas-eleven: outra gravação, mesma cena
const indice = join(AQUI, 'vozes', vozes, 'falas.json'), falas = existsSync(indice) ? lerJson(indice) : {};
const dados = JSON.stringify({ entidades, equipamentos: lib.equipamentos, expressoes: lib.expressoes, poses: lib.poses, estilo: lib.estilos['B-illustrated'], falas });

const saida = resolve(arg('saida', join(tmpdir(), 'rvs-cena'))), esc = +arg('esc', 1), trab = +arg('trab', 5);
mkdirSync(saida, { recursive: true });
const TIPOS = { '.html': 'text/html', '.mjs': 'text/javascript', '.js': 'text/javascript', '.json': 'application/json' };
let info = null, feitos = 0; const erros = [], resolvidos = new Map();
const srv = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  if (q.method === 'POST') {
    const b = []; q.on('data', (d) => b.push(d)); q.on('end', () => {
      const corpo = Buffer.concat(b);
      if (u.pathname === '/quadro') { writeFileSync(join(saida, `q${u.searchParams.get('n').padStart(5, '0')}.jpg`), corpo); feitos++; if (feitos % 100 === 0) console.log(`${feitos} quadros`); }
      else if (u.pathname === '/info') info = JSON.parse(corpo);
      else if (u.pathname === '/erro') { erros.push(corpo.toString()); console.error('ERRO', corpo.toString()); }
      else if (u.pathname === '/fim') resolvidos.get(u.searchParams.get('w'))?.();
      r.end('ok');
    });
    return;
  }
  if (u.pathname === '/dados.json') { r.writeHead(200, { 'content-type': 'application/json' }); r.end(dados); return; }
  const p = resolve(RAIZ, '.' + decodeURIComponent(u.pathname));
  if (!p.startsWith(RAIZ) || !existsSync(p)) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': TIPOS[extname(p)] ?? 'application/octet-stream' }); r.end(readFileSync(p));
});
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const porta = srv.address().port, bin = acharChromium();
function trabalhador(w, params) {
  const perfil = mkdtempSync(join(tmpdir(), 'rvs-cr-'));
  const url = `http://127.0.0.1:${porta}/cenas/batalha-dragao-escarlate/cena.html?w=${w}&esc=${esc}&cena=${arg("cena", "cena")}${arg('vertical') ? '&vert=1' : ''}&${params}`;
  const pr = spawn(bin, ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', `--user-data-dir=${perfil}`, '--remote-debugging-port=0', url], { stdio: 'ignore' });
  return new Promise((ok) => {
    const fim = () => { resolvidos.delete(String(w)); pr.once('exit', () => { try { rmSync(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch {} ok(); }); pr.kill(); };
    resolvidos.set(String(w), fim);
    pr.on('exit', () => ok());
  });
}
const t0 = Date.now();
await trabalhador('info', 'info=1');
if (!info) { console.error('a cena não carregou'); srv.close(); process.exit(1); }
const { quadros: N, fps } = info;
if (arg('info')) { writeFileSync(join(AQUI, linha), JSON.stringify(info, null, 1) + '\n'); console.log(N, 'quadros', (N / fps).toFixed(1), 's'); srv.close(); process.exit(0); }
let lista;
if (arg('quadros')) lista = arg('quadros').split(',').map((x) => (x.endsWith('s') ? Math.round(parseFloat(x) * fps) : +x));
else if (arg('folha')) { lista = []; const [a, b] = String(arg('de', `0-${N / fps}`)).split('-').map(Number); for (let t = a; t < b; t += +arg('folha')) lista.push(Math.round(t * fps)); } else lista = Array.from({ length: N }, (_, i) => i);
const nw = Math.min(trab, lista.length), blocos = Array.from({ length: nw }, () => []);
const TAM = Math.max(1, Math.min(12, Math.ceil(lista.length / nw / 6)));
lista.forEach((q, i) => blocos[Math.floor(i / TAM) % nw].push(q));
await Promise.all(blocos.map((b, w) => { return trabalhador(w, `lista=${b.join(',')}`); }));
console.log(`${feitos}/${lista.length} quadros em ${((Date.now() - t0) / 1000).toFixed(1)} s, ${erros.length} erros -> ${saida}`);
srv.close();
if (arg('folha')) {
  const fs = lista.map((q) => join(saida, `q${String(q).padStart(5, '0')}.jpg`));
  execFileSync('magick', ['montage', ...fs.flatMap((f, i) => ['-label', (lista[i] / fps).toFixed(1) + 's', f]), '-tile', String(arg('col', 4)) + 'x', '-geometry', '+3+3', '-background', '#222', '-fill', '#fff', join(saida, 'folha.jpg')]);
  console.log(join(saida, 'folha.jpg'));
}
if (arg('video')) {
  const som = arg('som');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', join(saida, 'q%05d.jpg'), ...(som ? ['-i', som, '-c:a', 'aac', '-b:a', '192k', '-shortest'] : []), '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', resolve(arg('video'))]);
  console.log(resolve(arg('video')));
}
process.exit(erros.length || feitos < lista.length ? 1 : 0);
