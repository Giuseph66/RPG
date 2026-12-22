#!/usr/bin/env python3
"""Grava as falas de uma cena com as vozes do elenco e confere o texto (reconhecimento de fala) e o tom (Hz).
   Uso: gravar.py pasta_vozes_do_elenco pasta_vozes_da_cena [ids_de_fala]
   A cena traz falas.json: [[id, personagem, texto], ...]. Só regrava texto novo; até 3 tomadas, fica a melhor.
   Saída: pasta_vozes_da_cena/falas/<id>.wav e falas/falas.json (duração, envelope para a boca, nota, tom)."""
import json, os, sys, time
from difflib import SequenceMatcher
from pathlib import Path
import numpy as np, soundfile as sf, torch
from scipy.signal import resample_poly
from huggingface_hub import snapshot_download
from faster_whisper import WhisperModel
from qwen_tts import Qwen3TTSModel
from comum import aparar, envelope, limpo, tom
torch.set_num_threads(int(os.environ.get("FIOS", "4")))
P, C = Path(sys.argv[1]), Path(sys.argv[2]); E = {**json.loads((P / "vozes.json").read_text()), "falas": json.loads((C / "falas.json").read_text())}; A, S = P / "amostras", C / "falas"; S.mkdir(parents=True, exist_ok=True)
so = sys.argv[3].split(",") if len(sys.argv) > 3 else None
local = lambda r: snapshot_download(r, local_files_only=True)
tts = Qwen3TTSModel.from_pretrained(local("Qwen/Qwen3-TTS-12Hz-1.7B-Base"), device_map="cpu", dtype=torch.float32)
ouvido = WhisperModel(local("Systran/faster-whisper-small"), device="cpu", compute_type="int8", cpu_threads=4)
prompts, tons = {}, {}
def prompt(q):
    if q not in prompts:
        w, sr = sf.read(A / f"{q}-11.wav", dtype="float32")
        tons[q] = tom(w, sr); prompts[q] = tts.create_voice_clone_prompt(ref_audio=(w, sr), ref_text=E["vozes"][q]["amostra"])
    return prompts[q]
indice = S / "falas.json"; R = json.loads(indice.read_text()) if indice.exists() else {}
for fid, quem, texto in E["falas"]:
    if (so and fid not in so) or (not so and fid in R and R[fid]["texto"] == texto): continue
    melhor = None; t = time.time()
    for tomada in range(3):
        torch.manual_seed(100 + tomada)
        ws, sr = tts.generate_voice_clone(text=texto, language="Portuguese", voice_clone_prompt=prompt(quem), max_new_tokens=min(300, 40 + len(texto) * 2))
        w = aparar(np.asarray(ws[0], dtype="float32"), sr); seg, _ = ouvido.transcribe(resample_poly(w, 16000, sr).astype("float32"), language="pt", beam_size=5); txt = " ".join(x.text.strip() for x in seg)
        nota = SequenceMatcher(None, " ".join(limpo(texto)), " ".join(limpo(txt))).ratio()
        nota -= max(0, len(w) / sr - (1.2 + len(texto) * .085)) * .15  # arrastada ou com sobra: perde ponto
        hz = tom(w, sr); nota -= max(0, abs(np.log2(max(hz, 40) / tons[quem])) - .4) * .5  # voz fina ou grave demais para o personagem
        if melhor is None or nota > melhor[0]: melhor = (nota, w, sr, txt, tomada, hz)
        if nota >= .86: break
    nota, w, sr, txt, tomada, hz = melhor; sf.write(S / f"{fid}.wav", w, sr)
    R[fid] = {"env": envelope(w, sr), "quem": quem, "texto": texto, "dur": round(len(w) / sr, 3), "ouvido": txt, "nota": round(nota, 2), "tomada": tomada, "hz": round(hz)}
    indice.write_text(json.dumps(R, ensure_ascii=False, indent=1))
    print(f"{fid} [{quem[:6]}] {len(w)/sr:.1f}s nota {nota:.2f} t{tomada} {hz:.0f}Hz ({time.time()-t:.0f}s): {txt}", flush=True)
