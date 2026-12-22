#!/usr/bin/env python3
"""Passo 1: cria a voz-base de cada personagem a partir da descrição escrita (nenhuma voz real é copiada).
   Uso: desenhar.py pasta_saida id1,id2 [semente]"""
import json, sys, time
from pathlib import Path
import torch, soundfile as sf
from huggingface_hub import snapshot_download
from qwen_tts import Qwen3TTSModel
torch.set_num_threads(int(__import__("os").environ.get("FIOS", "4")))
E = json.loads((Path(__file__).parent / "elenco.json").read_text()); S = Path(sys.argv[1]); S.mkdir(parents=True, exist_ok=True)
ids = sys.argv[2].split(",") if len(sys.argv) > 2 else list(E["vozes"]); sem = int(sys.argv[3]) if len(sys.argv) > 3 else 11
t = time.time(); m = Qwen3TTSModel.from_pretrained(snapshot_download("Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign", local_files_only=True), device_map="cpu", dtype=torch.float32); print(f"modelo em {time.time()-t:.0f}s", flush=True)
for i in ids:
    v = E["vozes"][i]; torch.manual_seed(sem); t = time.time()
    w, sr = m.generate_voice_design(text=v["amostra"], language="Portuguese", instruct=v["descricao"], max_new_tokens=400)
    sf.write(S / f"{i}-{sem}.wav", w[0], sr); print(f"{i}: {len(w[0])/sr:.1f}s de voz em {time.time()-t:.0f}s", flush=True)
