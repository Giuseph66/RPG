#!/usr/bin/env python3
"""Passo 1 (atual): cria a voz-base de cada personagem com o Kokoro-82M (Apache-2.0), sintético e treinado em português do Brasil.
   O tom é ajustado por personagem no ffmpeg; falar.py clona o resultado. Nenhuma voz real é copiada pela mesa.
   Uso (venv do Kokoro, na pasta dos modelos): referencias.py pasta_saida [ids]"""
import json, subprocess, sys
from pathlib import Path
import soundfile as sf
from kokoro_onnx import Kokoro
AQUI = Path(__file__).parent; S = Path(sys.argv[1]); S.mkdir(parents=True, exist_ok=True)
E = json.loads((AQUI / "elenco.json").read_text())["vozes"]
# voz brasileira do Kokoro, fator de tom, velocidade
BASE = {"aerendir": ("pm_alex", .90, .98), "amom": ("pm_alex", 1.10, 1.08), "bromm": ("pm_santa", .78, .95), "ceelyn": ("pf_dora", .97, 1.05),
        "iris": ("pf_dora", 1.30, 1.10), "khaeron": ("pm_alex", .80, .90), "kiran": ("pm_santa", .95, .90), "dragao-vermelho-escarlate": ("pm_santa", .72, .85)}
k = Kokoro("kokoro-v1.0.onnx", "voices-v1.0.bin")
for i in (sys.argv[2].split(",") if len(sys.argv) > 2 else BASE):
    v, tom, vel = BASE[i]; w, sr = k.create(E[i]["amostra"], voice=v, speed=vel, lang="pt-br"); bruto = S / f"{i}-bruto.wav"; sf.write(bruto, w, sr)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(bruto), "-af", f"rubberband=pitch={tom}:formant=shifted", "-ar", "24000", "-ac", "1", str(S / f"{i}-11.wav")], check=True); bruto.unlink(); print(i, v, f"{len(w)/sr:.1f}s", flush=True)
