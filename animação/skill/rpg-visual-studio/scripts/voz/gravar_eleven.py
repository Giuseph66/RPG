#!/usr/bin/env python3
"""Grava as falas de uma cena pela ElevenLabs, ao lado da gravação local (nada é substituído).
   gravar_eleven.py elenco cena --teste [personagens]     uma fala de cada um em cena/teste-eleven/, para ouvir antes
   gravar_eleven.py elenco cena --gravar [ids]            todas as falas em cena/falas-eleven/ (só texto ou direção nova)
   gravar_eleven.py elenco cena --conta                   créditos usados e vozes; não gera áudio
   elenco/elevenlabs.json: voz pronta da ElevenLabs de cada personagem ("voice_id"). O plano grátis não cria voz pela API.
   cena/direcao.json: {id da fala: "[marca]"}, a emoção pedida ao modelo. A chave vem de ELEVENLABS_API_KEY (ambiente ou .env do projeto)."""
import json, os, re, subprocess, sys
from difflib import SequenceMatcher
from pathlib import Path
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
from comum import aparar, envelope, limpo, tom

def chave():
    if os.environ.get("ELEVENLABS_API_KEY"): return os.environ["ELEVENLABS_API_KEY"]
    for d in Path(__file__).resolve().parents:
        m = (d / ".env").exists() and re.search(r"^\s*(?:export\s+)?ELEVENLABS_API_KEY\s*=\s*[\"']?([^\"'\s]+)", (d / ".env").read_text(), re.M)
        if m: return m[1]
    sys.exit("falta ELEVENLABS_API_KEY no ambiente ou no .env")
def cliente():
    from elevenlabs import ElevenLabs
    return ElevenLabs(api_key=chave())
def pcm(dados, grave=1, vel=1):  # qualquer formato -> mono 44,1 kHz; grave < 1 engrossa a voz; vel muda o ritmo sem mudar o tom
    p = subprocess.run(["ffmpeg", "-v", "error", "-i", "-", *(["-af", f"rubberband=pitch={grave}:tempo={vel}:formant=shifted"] if (grave, vel) != (1, 1) else []), "-ac", "1", "-ar", "44100", "-f", "f32le", "-"], input=dados, capture_output=True, check=True)
    return np.frombuffer(p.stdout, "<f4").copy()

def main(argv, c=None, ouvido=None):
    P, C, modo = Path(argv[0]), Path(argv[1]), argv[2]; so = argv[3].split(",") if len(argv) > 3 else None
    cfg = P / "elevenlabs.json"; E = json.loads(cfg.read_text()); c = c or cliente()
    if modo == "--conta":
        s = c.user.subscription.get(); print(f"{s.tier}: {s.character_count}/{s.character_limit} créditos, {s.voice_slots_used}/{s.voice_limit} vagas de voz"); return
    if modo not in ("--teste", "--gravar"): sys.exit(__doc__)
    if ouvido is None:
        from faster_whisper import WhisperModel
        from huggingface_hub import snapshot_download
        ouvido = WhisperModel(snapshot_download("Systran/faster-whisper-small", local_files_only=True), device="cpu", compute_type="int8", cpu_threads=4)
    def voz(q):
        v = E["vozes"][q]
        return v["voice_id"], v.get("estabilidade", .4), v.get("grave", 1), v.get("velocidade", 1)
    d = C / "direcao.json"; D = json.loads(d.read_text()) if d.exists() else {}
    falas = json.loads((C / "falas.json").read_text()); teste = modo == "--teste"
    if teste:
        falas = [next(f for f in falas if f[0] == E["vozes"][q]["teste"]) for q in E["vozes"] if not so or q in so]; so = None
    S = C / ("teste-eleven" if teste else "falas-eleven"); S.mkdir(parents=True, exist_ok=True); idx = S / "falas.json"
    R = json.loads(idx.read_text()) if idx.exists() else {}; gasto = 0
    for fid, quem, texto in falas:
        vid, est, grave, vel = voz(quem); pedido = f"{D[fid]} {texto}" if fid in D else texto; velho = R.get(fid, {})
        if (so and fid not in so) or (not so and velho.get("pedido") == pedido and velho.get("voz") == vid and velho.get("grave", 1) == grave and velho.get("velocidade", 1) == vel): continue
        melhor, ini = None, velho.get("tomada", -1) + 1 if so else 0  # pedir pelo id = tentar tomadas novas
        for tomada in range(ini, ini + (1 if teste else 3 if so else 2)):  # poucas repetições, para poupar créditos
            w = pcm(b"".join(c.text_to_speech.convert(vid, text=pedido, model_id=E["modelo"], language_code="pt", output_format="mp3_44100_128", seed=100 + tomada, voice_settings={"stability": est, "similarity_boost": .8})), grave, vel)
            gasto += len(pedido); w = aparar(w, 44100); seg, _ = ouvido.transcribe(resample_poly(w, 16000, 44100).astype("float32"), language="pt", beam_size=5); txt = " ".join(x.text.strip() for x in seg)
            nota = SequenceMatcher(None, " ".join(limpo(texto)), " ".join(limpo(txt))).ratio()
            if melhor is None or nota > melhor[0]: melhor = (nota, w, txt, tomada)
            if nota >= .9: break
        nota, w, txt, tomada = melhor; sf.write(S / f"{fid}.wav", w, 44100); hz = tom(w, 44100)
        R[fid] = {"env": envelope(w, 44100), "quem": quem, "texto": texto, "dur": round(len(w) / 44100, 3), "ouvido": txt, "nota": round(nota, 2), "tomada": tomada, "hz": round(hz), "pedido": pedido, "voz": vid, "grave": grave, "velocidade": vel}
        idx.write_text(json.dumps(R, ensure_ascii=False, indent=1)); print(f"{fid} [{quem[:8]}] {len(w)/44100:.1f}s nota {nota:.2f} {hz:.0f}Hz: {txt}", flush=True)
    print(f"cerca de {gasto} caracteres enviados")

if __name__ == "__main__": main(sys.argv[1:])
