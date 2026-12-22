# Batalha contra o Dragão Vermelho Escarlate

| Arquivo | O que é |
|---|---|
| `cena.mjs` | planos: câmera, atores, efeitos, sons |
| `combate.mjs` | o que acontece na mesa: falas, cartas de dados, PV, quem cai |
| `hud.mjs` | barra do dragão, retratos, cartas, legendas |
| `palco.mjs`, `cenario.mjs`, `fx.mjs` | câmera e luz, caverna, efeitos |
| `render.mjs` | quadros com Chromium sem janela e montagem com ffmpeg |
| `som.py` | música e efeitos sintetizados + mixagem das falas (numpy/scipy) |
| `vozes/` | `falas.json` (texto), `falas/` (gravações). Vozes do elenco: `../../personagens/vozes/` |

## Refazer

```bash
# 1. vozes (só quando mudar vozes/falas.json)
V=~/.cache/rpg-vozes; export HF_HOME=$V/hf HF_HUB_OFFLINE=1
$V/venv/bin/python ../../skill/rpg-visual-studio/scripts/voz/gravar.py ../../personagens/vozes vozes

# 2. linha do tempo, som e vídeo
node render.mjs --info
python3 som.py /tmp/som.wav
node render.mjs --tudo --trab 6 --som /tmp/som.wav --video ../../renders/batalha-dragao-escarlate/filme.mp4
```

Versão vertical (1080×1920, Reels): acrescente `--vertical` ao comando do vídeo. O som é o mesmo; câmera de cada plano e posições da tela ficam em `vertical.mjs`.

`cena.html` aberto por um servidor local toca a cena no navegador (sem áudio).

## Vozes

Método, instalação e cuidados: `.claude/skills/rpg-visual-studio/references/dublagem-e-cenas.md` (a partir de `animação/`).

Versão ElevenLabs: `gravar_eleven.py ../../personagens/vozes vozes --gravar` grava em `vozes/falas-eleven/`; depois use `--falas falas-eleven` no `render.mjs` e `python3 som.py saida.wav falas-eleven`. Elenco em `personagens/vozes/elevenlabs.json`, emoções em `vozes/direcao.json`.

Vozes da versão v4 geradas com ElevenLabs (elevenlabs.io), plano grátis: uso não comercial, com este crédito.
