#!/usr/bin/env python3
"""Confere se cada fala é entendida no áudio FINAL do vídeo. Uso: conferir.py pasta_da_cena video.mp4 [prefixo_do_personagem]
   FALAS=falas-eleven no ambiente confere a gravação da ElevenLabs."""
import json, os, re, subprocess, sys, tempfile, unicodedata
from difflib import SequenceMatcher
from pathlib import Path
import soundfile as sf
from huggingface_hub import snapshot_download
from faster_whisper import WhisperModel

pasta = os.environ.get('FALAS', 'falas'); cena = Path(sys.argv[1]); tmp = tempfile.NamedTemporaryFile(suffix='.wav')
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', sys.argv[2], '-vn', '-ac', '1', '-ar', '16000', tmp.name], check=True)
lt = json.loads((cena / ('linha-do-tempo.json' if pasta == 'falas' else f'linha-do-tempo-{pasta}.json')).read_text())
textos = json.loads((cena / 'vozes' / pasta / 'falas.json').read_text())
audio, sr = sf.read(tmp.name, dtype='float32')
ouvido = WhisperModel(snapshot_download('Systran/faster-whisper-small', local_files_only=True), device='cpu', compute_type='int8', cpu_threads=4)
norm = lambda s: re.sub(r'[^a-z ]', '', unicodedata.normalize('NFD', s.lower())).strip()
notas = []
for f in [x for x in lt["falas"] if len(sys.argv) < 4 or x["quem"].startswith(sys.argv[3])]:
    t = textos[f['id']]
    trecho = audio[int(max(0, f['t'] - .15) * sr):int((f['t'] + f['dur'] + .25) * sr)]
    seg, _ = ouvido.transcribe(trecho, language='pt', beam_size=5, condition_on_previous_text=False)
    ouviu = ' '.join(x.text.strip() for x in seg)
    n = SequenceMatcher(None, norm(t['texto']), norm(ouviu)).ratio()
    notas.append(n)
    print(f"{f['t']:6.1f}s {n:.2f} {f['id']:5} {t['texto']}" + ('' if n > .9 else f"  || ouviu: {ouviu}"))
print(len(notas), 'falas;', sum(n > .9 for n in notas), 'claras (>0.9);', sum(n < .6 for n in notas), 'ruins (<0.6)')
