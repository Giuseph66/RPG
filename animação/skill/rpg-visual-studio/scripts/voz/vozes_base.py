#!/usr/bin/env python3
"""Cria a voz-base de cada personagem com o Kokoro-82M (sintético, português do Brasil) e ajusta o tom no ffmpeg.
   Uso: vozes_base.py pasta_vozes [ids]     pasta_vozes tem vozes.json; o resultado vai para pasta_vozes/amostras"""
import json, os, subprocess, sys
from pathlib import Path
import soundfile as sf
from kokoro_onnx import Kokoro
P = Path(sys.argv[1]); S = P / "amostras"; S.mkdir(parents=True, exist_ok=True); V = json.loads((P / "vozes.json").read_text())["vozes"]
M = Path(os.environ.get("RPG_VOZES", Path.home() / ".cache/rpg-vozes")) / "kokoro"; k = Kokoro(str(M / "kokoro-v1.0.onnx"), str(M / "voices-v1.0.bin"))
for i in (sys.argv[2].split(",") if len(sys.argv) > 2 else V):
    b = V[i]["base"]; w, sr = k.create(V[i]["amostra"], voice=b["voz"], speed=b["velocidade"], lang="pt-br"); bruto = S / f"{i}-bruto.wav"; sf.write(bruto, w, sr)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(bruto), "-af", f"rubberband=pitch={b['tom']}:formant=shifted", "-ar", "24000", "-ac", "1", str(S / f"{i}-11.wav")], check=True); bruto.unlink(); print(i, b["voz"], f"{len(w)/sr:.1f}s", flush=True)
