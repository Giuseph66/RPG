#!/usr/bin/env bash
# Renderiza SVG (400x640) em PNG 2x com Chromium headless. Uso: ./render.sh arquivo.svg [saida.png]
set -e
in="$1"; out="$(realpath -m "${2:-${1%.svg}.png}")"
chromium --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=2 \
  --default-background-color=00000000 --window-size=400,900 \
  --screenshot="$out" "file://$(realpath "$in")" >/dev/null 2>&1
magick "$out" -crop 800x1280+0+0 +repage "$out"
