#!/usr/bin/env python3
"""Audição de vozes na ElevenLabs: candidatos por personagem, para o usuário ouvir e escolher antes de gravar.
   audicao_eleven.py elenco/audicao.json pasta_saida [personagens]
   Custa 1 crédito por caractere, contando as marcas de emoção entre colchetes."""
import json, sys, time
from difflib import SequenceMatcher
from pathlib import Path
import soundfile as sf
from scipy.signal import resample_poly
from faster_whisper import WhisperModel
from huggingface_hub import snapshot_download
from comum import aparar, limpo, tom
from gravar_eleven import cliente, pcm
J = json.loads(Path(sys.argv[1]).read_text()); S = Path(sys.argv[2]); S.mkdir(parents=True, exist_ok=True); so = sys.argv[3].split(",") if len(sys.argv) > 3 else None
c = cliente(); ouvido = WhisperModel(snapshot_download("Systran/faster-whisper-small", local_files_only=True), device="cpu", compute_type="int8", cpu_threads=4)
idx = S / "resultado.json"; R = json.loads(idx.read_text()) if idx.exists() else []; usados = lambda: c.user.subscription.get().character_count
import re
for q, a in J.items():
    if so and q not in so: continue
    R = [r for r in R if r["quem"] != q]; ant = usados(); t = time.time(); itens = []
    try:
        for nome, vid in a["vozes"].items(): itens.append((nome, vid, b"".join(c.text_to_speech.convert(vid, text=a["texto"], model_id="eleven_v4", language_code="pt", output_format="mp3_44100_128", voice_settings={"stability": a.get("estabilidade", .35), "similarity_boost": .8}))))
    except Exception as e: print(q, "ERRO", str(e)[:400], flush=True)
    seg = time.time() - t; time.sleep(2); gasto = usados() - ant; alvo = " ".join(limpo(re.sub(r"\[[^\]]*\]", "", a["texto"])))
    for nome, vid, b in itens:
        w = aparar(pcm(b), 44100); arq = f"{q}-{nome.lower().replace('ç','c').replace('ã','a').replace(' ','-')}.wav"; sf.write(S / arq, w, 44100)
        g, _ = ouvido.transcribe(resample_poly(w, 16000, 44100).astype("float32"), language="pt"); txt = " ".join(x.text.strip() for x in g)
        R.append({"quem": q, "nome": nome, "id": vid, "arquivo": arq, "dur": round(len(w) / 44100, 1), "hz": round(tom(w, 44100)), "nota": round(SequenceMatcher(None, alvo, " ".join(limpo(txt))).ratio(), 2)}); print(q, nome, R[-1]["dur"], "s", R[-1]["hz"], "Hz nota", R[-1]["nota"], flush=True)
    print(f"  {q}: {len(a['texto'])} caracteres, {len(itens)} áudios, {gasto} créditos, {seg:.0f} s de geração", flush=True); idx.write_text(json.dumps(R, ensure_ascii=False, indent=1))
