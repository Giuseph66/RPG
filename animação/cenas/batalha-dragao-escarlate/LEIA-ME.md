# Batalha contra o Dragão Vermelho Escarlate

| Arquivo | O que é |
|---|---|
| `cena.mjs` | planos: câmera, atores, efeitos, sons |
| `combate.mjs` | o que acontece na mesa: falas, cartas de dados, PV, quem cai |
| `hud.mjs` | barra do dragão, retratos, cartas, legendas |
| `palco.mjs`, `cenario.mjs`, `fx.mjs` | câmera e luz, caverna, efeitos |
| `render.mjs` | quadros com Chromium sem janela e montagem com ffmpeg |
| `som.py` | música e efeitos sintetizados + mixagem das falas (numpy/scipy) |
| `vozes/` | `elenco.json` (vozes e falas), `referencias.py`, `falar.py`, `desenhar.py` (método antigo), `amostras/`, `falas/` |

## Refazer

```bash
# 1. vozes (só quando mudar elenco.json); ambiente Python em ~/.cache/rpg-vozes
V=~/.cache/rpg-vozes; export HF_HOME=$V/hf HF_HUB_OFFLINE=1
(R=$PWD; cd $V/kokoro && ./venv/bin/python $R/vozes/referencias.py $R/vozes/amostras)   # voz-base de cada personagem
$V/venv/bin/python vozes/falar.py vozes/amostras vozes/falas   # só regrava fala com texto novo

# 2. linha do tempo, som e vídeo
node render.mjs --info
python3 som.py /tmp/som.wav
node render.mjs --tudo --trab 6 --som /tmp/som.wav --video ../../renders/batalha-dragao-escarlate/filme.mp4
```

`cena.html` aberto por um servidor local toca a cena no navegador (sem áudio).

## Vozes

Qwen3-TTS 1.7B (Apache-2.0), rodando em CPU, sem serviço pago. A voz-base vem do Kokoro-82M (Apache-2.0), sintético e em português do Brasil, com o tom ajustado por personagem (`referencias.py`); o `Base` do Qwen grava as falas com ela. O método antigo (`desenhar.py`, `VoiceDesign`) saía com sotaque estrangeiro e vozes finas. `falar.py` também mede o tom de cada fala em Hz. O `faster-whisper` confere se o texto saiu certo.
