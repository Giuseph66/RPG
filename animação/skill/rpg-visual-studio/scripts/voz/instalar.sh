#!/usr/bin/env bash
# Prepara as vozes locais e gratuitas em ~/.cache/rpg-vozes (cerca de 6 GB). Precisa de uv, ffmpeg e internet.
set -euo pipefail
V=${RPG_VOZES:-$HOME/.cache/rpg-vozes}; mkdir -p "$V/kokoro"; cd "$V"
[ -d venv ] || uv venv --python 3.12 venv
uv pip install --python venv/bin/python --extra-index-url https://download.pytorch.org/whl/cpu --index-strategy unsafe-best-match "torch==2.16.0+cpu" "torchaudio==2.11.1+cpu" qwen-tts==0.1.1 faster-whisper==1.2.1 elevenlabs==2.86.0 librosa==1.0.1 scipy soundfile
[ -d kokoro/venv ] || uv venv --python 3.12 kokoro/venv
uv pip install --python kokoro/venv/bin/python kokoro-onnx==0.6.1 soundfile
for f in kokoro-v1.0.onnx voices-v1.0.bin; do [ -s "kokoro/$f" ] || curl -fL -o "kokoro/$f" "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/$f"; done
HF_HOME="$V/hf" venv/bin/python -c "from huggingface_hub import snapshot_download as s; [s(r) for r in ('Qwen/Qwen3-TTS-12Hz-1.7B-Base', 'Systran/faster-whisper-small')]"
