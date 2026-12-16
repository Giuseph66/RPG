# Ajustes por criatura

Cada criatura do projeto pode ter um módulo `<id>.mjs` aqui (registrado em `index.mjs`).
Ele exporta `default` um objeto com ganchos opcionais. Todos recebem `api`:
`{ ctx, Cr, pal, ang, f, u, geo, ...extra }`. `u` tem `{ rr, ell, capsule, tpath, mix, n, S, SOMBRA, rng }`.
Use `ctx.part(nome, d, cor, corSombra, opts)`, `ctx.stroke(d, largura, cor)` e `ctx.flat(d, cor)` para manter o estilo.

Quadrúpede (`geo`: Hc, Lc, D, topY, bellyY, legTop, legW, shX, hipX, corcova, nx, ny, hx, hy, hr, chest, rump):
- `corpo(api)` → string `d` que substitui o contorno do corpo
- `antesCorpo(api)` / `depoisCorpo(api)` → SVG extra atrás/na frente do corpo (antes das patas próximas)
- `cabeca(api)` → SVG que substitui a cabeça inteira (dentro do grupo com pivô); `cabecaExtra(api)` → acrescenta
- `pata(api)` → SVG extra dentro de cada pata (extra: nome, x, jy, pe, frontal, lado, legW)
- `final(api)` → SVG por cima de tudo

Aracnídeo (`geo`: L, H, cyBody, cefX, abdX, abdW, abdH, cw, ch, qx, qy, w, l1, l2):
- `abdomen(api)`, `cefalotorax(api)` → substituem as peças; `pata(api)` → extra por pata (nome, lado, i, ax, ay, kx, ky, fx, fy); `final(api)`

## Cauda (quadrúpede)
- `caudaRaiz(api) -> [x, y]`: ponto de encaixe (pivô) da cauda; use quando o `corpo` customizado muda a garupa. Padrão: dentro da garupa.
- `cauda(api)`: substitui a forma inteira (recebe `cx0`, `cy0`, `corCauda`).
- Tipos prontos: `peluda` (canídeo, fita com franja), `tufo` (suíno, rabo fino + pincel), `curta`, `branca`, `longa`.
- Ajustes em `forma`: `caudaEscala` (comprimento), `caudaLargura`, `caudaPelo` (tamanho dos tufos), `caudaSemente`. Em `paleta`: `caudaPonta` (ponta escura recortada).
- `u.fita(P, w, N)`: fita afunilada ao longo de uma cúbica `P` (4 pontos) com meia-largura `w(t)`; retorna `{ L, R, eixo, tan }`.
