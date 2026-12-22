"""Funções comuns às duas gravações de voz: conferir texto, aparar, medir tom e envelope da boca."""
import re, unicodedata
import librosa, numpy as np
from scipy.signal import resample_poly
def limpo(s):
    s = unicodedata.normalize("NFD", s.lower()); s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    s = s.replace("17", "dezessete").replace("95", "noventa e cinco"); return re.sub(r"[^a-z0-9 ]+", " ", s).split()
def aparar(w, sr):  # tira silêncio das pontas e normaliza
    n = int(sr * .01); e = np.array([np.sqrt(np.mean(w[i:i + n] ** 2)) for i in range(0, len(w) - n, n)])
    v = np.where(e > max(.006, e.max() * .045))[0]
    if len(v): w = w[max(0, v[0] - 4) * n:min(len(w), (v[-1] + 14) * n)]
    w = w * min(.89 / (np.abs(w).max() + 1e-9), .11 / (np.sqrt(np.mean(w ** 2)) + 1e-9))
    f = int(sr * .012); w[:f] *= np.linspace(0, 1, f); w[-f:] *= np.linspace(1, 0, f); return w
def tom(w, sr):  # altura média da voz, em Hz
    f, _, _ = librosa.pyin(resample_poly(w, 16000, sr).astype("float32"), fmin=55, fmax=500, sr=16000); m = np.nanmedian(f) if np.isfinite(f).any() else 0; return float(m)
def envelope(w, sr, fps=24):  # abertura da boca, um valor por quadro
    passo = sr / fps; env = np.array([np.sqrt(np.mean(w[int(i * passo):int((i + 1) * passo)] ** 2)) for i in range(int(len(w) / passo))])
    return [round(float(x), 2) for x in np.clip(env / (np.percentile(env, 92) + 1e-9), 0, 1)]
