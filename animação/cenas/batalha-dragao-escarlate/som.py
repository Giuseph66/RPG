#!/usr/bin/env python3
"""Trilha e efeitos sintetizados (numpy/scipy), sincronizados com linha-do-tempo.json. Uso: som.py saida.wav"""
import json, subprocess, sys, wave
from pathlib import Path
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
SR = 44100; LT = json.loads((Path(__file__).parent / (f"linha-do-tempo-{sys.argv[2]}.json" if len(sys.argv) > 2 else "linha-do-tempo.json")).read_text())
DUR = LT["quadros"] / LT["fps"]; N = int(DUR * SR); R = np.random.default_rng(7)
P = {p["nome"]: p["t"] for p in LT["planos"]}
mus = np.zeros((N + SR * 4, 2)); efe = np.zeros_like(mus); rev = np.zeros_like(mus)
T = lambda d: np.arange(int(d * SR)) / SR
def filt(x, f, tipo="low", o=2): return sosfilt(butter(o, np.clip(np.array(f) / (SR / 2), 1e-4, .99), tipo, output="sos"), x)
def ruido(d): return R.standard_normal(int(d * SR))
def env(n, a, r):  # ataque/soltura em s
    t = np.arange(n) / SR; return np.minimum(1, t / max(a, 1e-4)) * np.minimum(1, np.maximum(0, (n / SR - t)) / max(r, 1e-4))
def poe(bus, x, t, g=1., pan=0., rv=.25):
    i = int(t * SR)
    if i < 0 or i >= N: return
    x = x[:len(bus) - i] * g; e = np.stack([x * np.cos((pan + 1) * np.pi / 4), x * np.sin((pan + 1) * np.pi / 4)], 1) * 1.2
    bus[i:i + len(x)] += e; rev[i:i + len(x)] += e * rv
def varre(f0, f1, d, k=1.): t = T(d) / d; return np.sin(2 * np.pi * np.cumsum(f0 * (f1 / f0) ** (t ** k)) / SR)
mid = lambda m: 440 * 2 ** ((m - 69) / 12)
# ------------------------------------------------ instrumentos
def cordas(m, d, br=1., a=.05, r=.12):
    t = T(d); x = 0
    for c in (-.08, 0, .07):
        f = mid(m + c); ph = 2 * np.pi * f * t + .012 * f / 5 * np.sin(2 * np.pi * 5.2 * t) + R.random() * 6
        for h in range(1, 13):
            if f * h < 9000: x = x + np.sin(ph * h) / h * np.exp(-h * .16 / br)
    return x * env(len(t), a, r) * .3
def metal(m, d, a=.04):
    t = T(d); f = mid(m); e = env(len(t), a, .14); x = 0
    for h in range(1, 14):
        if f * h < 8000: x = x + np.sin(2 * np.pi * f * h * t + .3 * h) / h ** .75 * np.clip(e * 1.7 - h * .07, 0, 1)
    return x * e * .26
def coro(m, d):
    t = T(d); x = 0
    for c in (-.12, -.04, .05, .13):
        f = mid(m + c); ph = 2 * np.pi * f * t + .35 * np.sin(2 * np.pi * (4.6 + c * 3) * t + c * 20)
        for h in range(1, 18):
            w = np.exp(-((f * h - 620) / 260) ** 2) + .6 * np.exp(-((f * h - 1080) / 300) ** 2) + .22 / h; x = x + np.sin(ph * h) * w
    return x * env(len(t), .35, .5) * .11
def sino(m, d=2.2, g=1.):
    t = T(d); f = mid(m); return (np.sin(2 * np.pi * f * t + 2.2 * np.exp(-t * 5) * np.sin(2 * np.pi * f * 3.01 * t)) * np.exp(-t * 2.4) + .3 * np.sin(2 * np.pi * f * 2 * t) * np.exp(-t * 5)) * .4 * g
def belisco(m, d=.5): t = T(d); f = mid(m); return sum(np.sin(2 * np.pi * f * h * t) / h * np.exp(-t * (7 + 5 * h)) for h in range(1, 8)) * .5
def tambor(f=62, d=.7, p=1.): t = T(d); return np.sin(2 * np.pi * np.cumsum(f * (1 + 1.6 * np.exp(-t * 26))) / SR) * np.exp(-t * 6.5) * p + filt(ruido(d), 900) * np.exp(-t * 42) * .7 * p
def caixa(d=.18): t = T(d); return filt(ruido(d), [900, 6500], "band") * np.exp(-t * 26)
def prato(d=2.4): t = T(d); return filt(ruido(d), 4200, "high") * np.exp(-t * 2.1) * .4
def subida(d): t = T(d); return filt(ruido(d), [600, 7000], "band") * (t / d) ** 2.6 * .5 + varre(110, 880, d, 2) * (t / d) ** 3 * .12
# ------------------------------------------------ música (batida = 10 quadros = 144 bpm)
B = 10 / 24; ini = P["guarda"] + .0
def nota(f, m, t, d, g, pan=0, rv=.35): poe(mus, f(m, d), t, g, pan, rv)
for m, pan in ((26, 0), (38, -.3), (45, .3)): nota(lambda q, d: cordas(q, d, .5, 1.5, 1.2), m, 0, P["queda"] + .6, .34, pan)
for i, m in enumerate([74, 77, 81, 79, 77, 76, 74, 69]): poe(mus, sino(m), .5 + i * .52, .2, .3 * (-1) ** i, .7)
for i in range(18): poe(mus, cordas(62 + i // 3, .13, .8, .01, .05), P["caminhada"] + 3.4 + i * .125, .08 + .012 * i, .2, .4)
for i, t in enumerate(np.arange(P["rostos"] + .1, P["queda"], .55)): poe(mus, tambor(50, .6), t, .34 + .1 * i)
poe(mus, subida(1.0), P["queda"] - .2, .8)
prog = [(38, (62, 65, 69)), (34, (58, 62, 65)), (36, (60, 64, 67)), (33, (57, 61, 64))]
def batalha(t0, t1, f=1., tema=False, coral=False):
    n = int(round((t1 - t0) / B)); mel = [(0, 74, 3), (3, 77, 1), (4, 76, 2), (6, 74, 2), (8, 72, 3), (11, 70, 1), (12, 69, 4)]
    for b in range(n):
        bx, ac = prog[(b // 4) % 4]; t = t0 + b * B
        for k, o in enumerate((0, 12, 7, 12)[:2] if b % 2 else (0, 0, 12, 7)[:2]): poe(mus, cordas(bx + o, B * .46, 1.1, .008, .05), t + k * B / 2, .42 * f, -.25, .15)
        poe(mus, cordas(bx + 24 + (0, 3, 7, 12)[b % 4], B * .4, .9, .008, .05), t + B / 2, .16 * f, .4, .25)
        if b % 4 in (0, 3): poe(mus, tambor(58, .7), t, .72 * f)
        if b % 4 == 2: poe(mus, tambor(78, .5), t, .5 * f, .15)
        poe(mus, tambor(110, .22), t + B * .5, .2 * f, -.3); poe(mus, tambor(120, .2), t + B * .75, .14 * f, .3)
        if b % 2: poe(mus, caixa(), t, .16 * f, .1)
        if b % 4 == 0:
            for m in ac: nota(metal, m - 12, t, B * 3.4, .2 * f, .15)
            if coral:
                for m in ac: nota(coro, m, t, B * 4.1, .5 * f, 0, .6)
        if b % 16 == 0: poe(mus, prato(), t, .3 * f, .2)
        if tema:
            for (p, m, d) in mel:
                if p == b % 16: nota(metal, m, t, B * d * .95, .34 * f, -.1, .45); nota(cordas, m + 12, t, B * d * .95, .2 * f, .2, .45)
t_ruge = P["queda"] + 2.05
batalha(ini + B * 2, P["marca"], .7); batalha(P["marca"], P["forma selvagem"], .82, True); batalha(P["forma selvagem"], P["inspira"], .92, True, True)
poe(mus, subida(2.6), P["inspira"], .9)
for m in (26, 33, 38, 41): nota(lambda q, d: cordas(q, d, 1.2, 1.2, .1), m, P["inspira"], 2.9, .3)
batalha(P["sopro"] + .55, P["sopro"] + 2.95, 1.05, False, True)
for i, ac in enumerate([(38, 50, 53, 57), (34, 46, 53, 58)]):  # o grupo caído: acordes menores, lentos
    for m in ac: nota(lambda q, d: cordas(q, d, .5, .6, .8), m, P["sopro"] + 3.3 + i * 1.3, 1.7, .2, 0, .6)
for i, m in enumerate([65, 69, 72, 74, 77]): poe(mus, sino(m, 2.2), P["cura amom"] + 1.1 + i * .42, .18, .3 * (-1) ** i, .7)
batalha(P["magias de ceelyn"] + .3, P["surto 17"], .9)
for i, m in enumerate([62, 65, 68, 71, 74, 71, 68, 65] * 2): poe(mus, belisco(m), P["surto 17"] + .1 + i * B / 2, .34, .4 * (-1) ** i, .4)  # magia caótica: pizzicato torto
for i, m in enumerate([62, 63, 66, 69, 70, 69]): poe(mus, belisco(m, .7), P["surto 17"] + 2.25 + i * .19, .3, 0, .4)
for i, m in enumerate([74, 73, 72, 71, 70]): poe(mus, belisco(m), P["espirro"] + .9 + i * .16, .28, .2, .4)
for i, m in enumerate([62, 65, 68, 71, 74, 77, 80, 83]): poe(mus, belisco(m), P["surto 95"] + i * B / 3, .3, .3 * (-1) ** i, .4)
poe(mus, subida(1.4), P["todos juntos"] - 1.4, .7); batalha(P["todos juntos"], P["estocada final"] + .6, 1.12, True, True)
ts = P["estocada final"]
for m in (38, 50, 57, 62, 65, 69): nota(coro, m, ts + .6, 1.5, .5, 0, .9)
poe(mus, subida(1.2), ts + .85, .8)
for i in range(3): poe(mus, tambor(46, .5), ts + .8 + i * .42, .5)
for m in (26, 27, 38): nota(lambda q, d: cordas(q, d, .9, .8, .5), m, P["era só isso"], 2.7, .3)  # silêncio pesado: meio tom de choque
ms, fg, fm = P["massacre"], P["fuga"], P["fim"]
batalha(ms + .4, fg - .9, 1.15, False, True)
for t in (1.0, 2.55, 4.1): poe(mus, tambor(40, 1.4, 1.3), ms + t, 1.0, 0, .6)
for i, ac in enumerate([(38, 50, 53, 57), (36, 48, 52, 55), (34, 46, 50, 53)]):  # a fuga: lamento descendo
    for m in ac: nota(lambda q, d: cordas(q, d, .5, .7, .9), m, fg - .4 + i * 1.9, 2.5, .2, (m % 5 - 2) * .15, .6)
for i, m in enumerate([74, 72, 69, 70, 69, 65, 62]): poe(mus, sino(m, 2.6), fg + .6 + i * .7, .2, .3 * (-1) ** i, .8)
for m in (26, 33): nota(lambda q, d: cordas(q, d, .4, 2.0, .4), m, fm, 6.4, .3)
for k in range(5):  # coração no teste contra a morte
    poe(mus, tambor(48, .35, .9), fm + .5 + k * .72, .55); poe(mus, tambor(44, .3, .7), fm + .72 + k * .72, .35)
poe(mus, subida(2.4), fm + 3.9, .8)
for m in (26, 27, 38, 39): nota(lambda q, d: metal(q, d, .03), m, fm + 6.3, 2.0, .4, 0, .7)
# ------------------------------------------------ efeitos
def whoosh(d=.5, f0=400, f1=3200, g=1.):
    n = ruido(d); t = T(d) / d; b = np.zeros_like(n); K = 14
    for i in range(K):
        f = f0 * (f1 / f0) ** (np.sin(np.pi * (i + .5) / K)); s = slice(int(i * len(n) / K), int((i + 1) * len(n) / K) + 400); w = filt(n[s], [f * .6, min(f * 1.6, 19000)], "band"); w *= np.hanning(len(w)) ** .3; b[s] += w[:len(b[s])]
    return b * np.sin(np.pi * t) ** 1.5 * g
def pancada(f=55, d=.8, g=1.): t = T(d); return np.tanh((np.sin(2 * np.pi * np.cumsum(f * (1 + 2.5 * np.exp(-t * 30))) / SR) * np.exp(-t * 5) + filt(ruido(d), 1800) * np.exp(-t * 24) * .9) * 1.6) * g
def rugido(d=2.4, f=62, g=1., br=1.):
    t = T(d); fm = f * (1 + .35 * np.sin(np.pi * t / d) + .05 * np.sin(2 * np.pi * 7 * t)) * (1 + .03 * filt(ruido(d), 30) * 12); ph = 2 * np.pi * np.cumsum(fm) / SR
    x = np.tanh(2.6 * (np.sin(ph) + .7 * np.sin(ph * 2.01) + .5 * np.sin(ph * 3.02)) * (1 + .7 * np.sin(2 * np.pi * 31 * t))); x = x + filt(ruido(d), [180, 2400 * br], "band") * 1.5 * (.6 + .4 * np.sin(2 * np.pi * 27 * t))
    y = filt(x, [70, 2600 * br], "band") + .7 * filt(x, [420, 900], "band"); return np.tanh(y * 1.1) * env(len(t), .12, d * .45) * g
def aco(g=1., d=1.1, b=1900): t = T(d); return (sum(np.sin(2 * np.pi * b * k * t + k) * np.exp(-t * (4 + 2.5 * k)) / k for k in (1, 1.47, 2.09, 2.56, 3.4)) * .3 + filt(ruido(d), 5000, "high") * np.exp(-t * 40) * .6) * g
def cint(d=1.4, base=84, n=16, g=1., sobe=True):
    o = np.zeros(int((d + 1.2) * SR))
    for i in range(n):
        x = sino(base + (i * 5 % 24 if not sobe else i * 1.5) + R.integers(0, 3), 1., .5); j = int(i / n * d * SR); o[j:j + len(x)] += x[:len(o) - j]
    return o * g
def eletr(d=2., g=1.): t = T(d); x = ruido(d) * (R.random(len(t) // 180 + 1).repeat(180)[:len(t)] > .55); return np.tanh(filt(x, [900, 9000], "band") * 1.6 + .5 * np.sign(np.sin(2 * np.pi * 100 * t + 2 * np.sin(2 * np.pi * 7 * t)))) * env(len(t), .02, .25) * g * .6
def fogo(d=2.7, g=1.): t = T(d); return np.tanh(filt(ruido(d), 700) * 3.2 + filt(ruido(d), [900, 4500], "band") * .7 * (.7 + .3 * np.sin(2 * np.pi * 13 * t + np.sin(17 * t)))) * env(len(t), .12, .7) * g
def gelo(g=1.): d = 1.4; o = cint(.35, 90, 14, .5, False)[:int(d * SR)]; t = T(d)[:len(o)]; return (o + filt(ruido(d), 6000, "high")[:len(o)] * np.exp(-t * 9) * .7 + pancada(90, d, .5)[:len(o)]) * g
def som(nome):
    S = {
        "passo": lambda: filt(ruido(.09), 700) * np.exp(-T(.09) * 50) * .5, "sombra": lambda: whoosh(2.0, 60, 260, 2.2), "zunido": lambda: whoosh(.4, 500, 4000, .9), "tremor": lambda: filt(ruido(1.6), 110) * env(int(1.6 * SR), .5, .5) * 3,
        "mergulho": lambda: whoosh(.85, 150, 900, 1.8), "queda": lambda: np.tanh(np.concatenate([pancada(38, 2.2, 1.6)]) + filt(ruido(2.2), 300) * np.exp(-T(2.2) * 2) * 2.2), "rugido": lambda: rugido(2.6, 64, 1.5), "vento": lambda: whoosh(1.6, 250, 1100, 1.2),
        "espada": lambda: aco(.5, 1.2, 2300), "pose": lambda: whoosh(.3, 300, 1500, .6), "feitico": lambda: cint(.6, 80, 9, .5), "marca": lambda: cint(.5, 74, 7, .6) + 0, "corda": lambda: filt(ruido(1.2), [300, 900], "band") * env(int(1.2 * SR), .8, .2) * (np.sin(2 * np.pi * 24 * T(1.2)) > .6) * .8,
        "flecha": lambda: np.concatenate([belisco(45, .15) * 1.2, whoosh(.45, 1200, 6000, 1.1)]), "cravada": lambda: pancada(95, .5, 1.2), "dor": lambda: rugido(.9, 105, .75, 1.3), "corrida": lambda: np.concatenate([np.concatenate([filt(ruido(.07), 900) * np.exp(-T(.07) * 50), np.zeros(int(.12 * SR))]) for _ in range(5)]) * .8,
        "garra": lambda: whoosh(.45, 160, 1400, 1.8), "salto": lambda: whoosh(.4, 400, 2000, .8), "baque": lambda: pancada(48, .9, 1.4), "soco": lambda: pancada(110 + R.integers(0, 40), .25, .85), "chute": lambda: pancada(52, 1., 1.6), "corte": lambda: np.concatenate([whoosh(.12, 2000, 7000, .7), aco(.28, .5, 2700)]), "estocada": lambda: np.concatenate([aco(.6, .1, 3000), pancada(70, .8, 1.2)]),
        "arrasta": lambda: filt(ruido(.8), [300, 2500], "band") * env(int(.8 * SR), .02, .7) * .7, "folhas": lambda: filt(ruido(1.5), [2500, 9000], "band") * env(int(1.5 * SR), .7, .5) * (.6 + .4 * np.sin(2 * np.pi * 9 * T(1.5))) * .6 + cint(1.4, 70, 10, .25)[:int(1.5 * SR)], "transforma": lambda: pancada(60, 1.2, 1.1) + cint(.3, 66, 8, .5)[:int(1.2 * SR)],
        "urso": lambda: rugido(1.25, 92, 1.25, .8), "galope": lambda: np.concatenate([np.concatenate([pancada(75, .1, .8), np.zeros(int(.07 * SR))]) for _ in range(5)]), "garrada": lambda: np.concatenate([whoosh(.08, 900, 3000, .8), pancada(64, .7, 1.3)]), "mordida": lambda: pancada(80, .5, 1.3) + rugido(.5, 88, .5, .8),
        "maldicao": lambda: cint(.7, 52, 8, .5, False) + 0, "carga": lambda: varre(120, 900, .5) * T(.5) * 1.0, "rajada": lambda: np.tanh(varre(900, 90, .9) * 2 + filt(ruido(.9), [200, 3000], "band") * 1.2) * np.exp(-T(.9) * 3) * 1.1, "impacto": lambda: pancada(58, .9, 1.3), "gelo": lambda: gelo(1.2), "asas": lambda: filt(ruido(1.2), 1500) * (.5 + .5 * np.sin(2 * np.pi * 17 * T(1.2))) * env(int(1.2 * SR), .2, .4) * .5,
        "brilho": lambda: cint(.5, 86, 14, .6), "fadas": lambda: cint(1.0, 79, 18, .5, False), "orbe": lambda: cint(.8, 72, 12, .45) + 0, "inspira": lambda: filt(ruido(2.3), [120, 1300], "band") * (T(2.3) / 2.3) ** 1.6 * 2.4 + rugido(2.3, 40, .4, .5), "fogo": lambda: fogo(2.9, 1.5), "cura": lambda: cint(.9, 74, 12, .55), "raio": lambda: eletr(2.05, 1.0),
        "dados": lambda: np.concatenate([np.concatenate([aco(.12, .05, 3600) + filt(ruido(.05), 3500) * np.exp(-T(.05) * 90), np.zeros(int((.03 + .012 * i) * SR))]) for i in range(9)]) * 1.6, "dado": lambda: sino(86, 1.2, 1.1) + 0, "surto": lambda: cint(.7, 76, 22, .6, False) + 0, "prende": lambda: whoosh(.65, 500, 1500, .5) + varre(330, 620, .65) * T(.65) * .35,
        "espirro": lambda: np.tanh(filt(ruido(.42), [900, 7000], "band") * 2.2 * np.exp(-T(.42) * 8) + varre(900, 240, .42) * np.exp(-T(.42) * 9)) * 1.3, "espirrinho": lambda: np.tanh(filt(ruido(.3), [1200, 8000], "band") * 1.8 * np.exp(-T(.3) * 11) + varre(1100, 380, .3) * np.exp(-T(.3) * 11)) * .9, "penas": lambda: filt(ruido(1.3), [1800, 7000], "band") * np.exp(-T(1.3) * 2.5) * .5, "espirrao": lambda: np.tanh(rugido(.7, 120, 1.) * np.exp(-T(.7) * 4) + filt(ruido(.7), [300, 4000], "band") * 2 * np.exp(-T(.7) * 6)) * 1.3,
        "trinca": lambda: gelo(.8) + 0, "lento": lambda: varre(300, 60, 1.1) * env(int(1.1 * SR), .02, .8) * .5, "final": lambda: np.tanh(pancada(34, 3., 2.) + rugido(3., 75, .8) + prato(3.) * .8), "morte": lambda: rugido(1.6, 85, 1.1, .8) * np.linspace(1, .3, int(1.6 * SR)), "tombo": lambda: pancada(33, 2.4, 1.8) + filt(ruido(2.4), 260) * np.exp(-T(2.4) * 2.2) * 2, "pluma": lambda: sino(98, 1.6, .5),
    }; return S[nome]()
AMB = filt(ruido(DUR), 260) * .10 + filt(ruido(DUR), [500, 900], "band") * .012 * (1 + np.sin(2 * np.pi * .13 * T(DUR))); poe(efe, AMB, 0, 1, 0, 0)
for g in range(14): poe(efe, sino(96 + R.integers(0, 7), .5, .35), 1 + g * .5 + R.random() * .4, .12, R.uniform(-.8, .8), 1)  # gotas na caverna
ESQ = {"flecha", "folhas", "cura", "dados", "espirro", "maldicao", "corda"}; falta = []
for c in LT["sons"]:
    if c["som"] == "ambiente" or c["som"] == "fim": continue
    try: x = som(c["som"])
    except KeyError: falta.append(c["som"]); continue
    poe(efe, x, c["t"], .62, -.3 if c["som"] in ESQ else .12, .3)
if falta: sys.exit(f"sem som: {falta}")
# abaixa a música nos momentos de destaque
duck = np.ones(len(mus))
for t0, d, g in [(P["queda"] + .7, 1.6, .5), (P["espirro"] + .1, .9, .3), (ts + 1.95, .35, .05), (P["forma selvagem"] + 1.6, 1.3, .6), (P["sopro"] + .5, 2.4, .7), (P["era só isso"] - .2, .6, .1), (P["fim"] + 6.0, .35, .05)]:
    i, j = int(t0 * SR), int((t0 + d) * SR); duck[i:j] = np.minimum(duck[i:j], g)
duck = np.convolve(duck, np.ones(4000) / 4000, "same")[:, None]
tr = T(2.6); ir = np.stack([filt(R.standard_normal(len(tr)), 5200) * np.exp(-tr * 2.6) for _ in range(2)], 1); ir /= np.sqrt((ir ** 2).sum(0))
rv = np.stack([fftconvolve(rev[:, k], ir[:, k])[:len(rev)] for k in range(2)], 1)
mix = mus * duck * .55 + efe * .9 + rv * .42 * (.4 + .6 * duck); mix = mix[:N]
mix /= np.percentile(np.abs(mix), 99.7)
# ------------------------------------------------ dublagem (vozes/falas/*.wav), com a trilha abaixando por baixo
FALAS = Path(__file__).parent / "vozes" / (sys.argv[2] if len(sys.argv) > 2 else "falas"); voz = np.zeros((N, 2)); eco = np.zeros((N, 2))
PAN = {"aerendir": -.22, "amom": .12, "bromm": -.12, "ceelyn": -.18, "iris": .22, "khaeron": .06, "kiran": -.06, "dragao-vermelho-escarlate": .15}
def le(arq, filtro):  # decodifica, filtra e reamostra pelo ffmpeg
    p = subprocess.run(["ffmpeg", "-v", "error", "-i", str(arq), "-af", filtro, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True)
    return np.frombuffer(p.stdout, "<f4").astype(float)
for f in LT.get("falas", []):
    drag = f["quem"].startswith("dragao"); arq = FALAS / f"{f['id']}.wav"
    if not arq.exists(): sys.exit(f"falta a fala {arq.name}")
    x = le(arq, "rubberband=pitch=0.94:formant=shifted,bass=g=4:f=140,treble=g=3:f=2500,aecho=0.9:0.5:60:0.18" if drag else "highpass=f=70,acompressor=threshold=-18dB:ratio=2.5:attack=8:release=90")
    x = x / (np.sqrt(np.mean(x ** 2)) + 1e-9) * (.2 if drag else .17)
    i = int(f["t"] * SR); x = x[:N - i]; pan = PAN[f["quem"]]
    e = np.stack([x * np.cos((pan + 1) * np.pi / 4), x * np.sin((pan + 1) * np.pi / 4)], 1) * 1.41
    voz[i:i + len(x)] += e; eco[i:i + len(x)] += e * (.32 if drag else .1)
ativa = np.convolve((np.abs(voz).max(1) > .012).astype(float), np.ones(int(.25 * SR)) / int(.25 * SR), "same")
ativa = np.clip(ativa * 2.2, 0, 1)[:, None]
ev = np.stack([fftconvolve(eco[:, k], ir[:, k])[:N] for k in range(2)], 1)
mix = mix * (1 - .55 * ativa) * .72 + voz * 1.45 + ev * .5
mix = np.tanh(mix * .95) * .93
f = int(1.2 * SR); mix[-f:] *= np.linspace(1, 0, f)[:, None]; mix[:2000] *= np.linspace(0, 1, 2000)[:, None]
with wave.open(sys.argv[1], "wb") as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype("<i2").tobytes())
print(f"{DUR:.2f} s, pico {np.abs(mix).max():.2f}, rms {np.sqrt((mix**2).mean()):.3f}")
