"""Original score and sound effects for the Eggcade launch film, synthesized with numpy.

120 BPM in C major, following the film: a light intro while the TV comes on, a groove while friends
join, one bar of build, a drop on beat 20 when the games start, and a final chord on the end card. Every UI sound is placed so
its own measured peak lands on the cue time exported from the film (out/cues.json).

  python3 tools/launch/audio.py      -> out/score.wav, out/sfx.wav, out/mix.wav
"""
import json, wave
from pathlib import Path
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve, hilbert, resample_poly

OUT = Path(__file__).resolve().parent / "out"
SR = 48000
rng = np.random.default_rng(7)
cfg = json.loads((OUT / "cues.json").read_text())
DUR, BEAT = cfg["dur"] + 0.5, cfg["beat"]
N = int(DUR * SR)
B = lambda b: b * BEAT


def hz(m): return 440.0 * 2 ** ((m - 69) / 12)
def tt(d): return np.arange(int(d * SR)) / SR
def lp(x, f, o=2): return sosfilt(butter(o, f, "low", fs=SR, output="sos"), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, "high", fs=SR, output="sos"), x)
def bp(x, a, b, o=2): return sosfilt(butter(o, [a, b], "band", fs=SR, output="sos"), x)
def saw(f, t): return 2 * ((f * t) % 1) - 1
def env(t, a, d): return np.minimum(1, t / max(a, 1e-4)) * np.exp(-np.maximum(0, t - a) / d)


def add(buf, x, t0, gain=1.0):
    i = int(round(t0 * SR))
    if i < 0: x, i = x[-i:], 0
    j = min(len(buf), i + len(x))
    if j > i: buf[i:j] += gain * x[: j - i]


# ---------- instruments ----------
def kick(g=1.0):
    t = tt(0.45); f = 48 + 110 * np.exp(-t / 0.035)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(t, 0.002, 0.16)
    click = hp(rng.standard_normal(len(t)), 2500) * env(t, 0.0005, 0.006) * 0.35
    return g * (body + click)

def snare(g=1.0, d=0.13):
    t = tt(0.3)
    return g * (bp(rng.standard_normal(len(t)), 1200, 7000) * env(t, 0.001, d) * 0.7 + np.sin(2 * np.pi * 190 * t) * env(t, 0.001, 0.05) * 0.5)

def clap(g=1.0):
    t = tt(0.3); n = bp(rng.standard_normal(len(t)), 900, 5000)
    e = sum(env(np.maximum(t - k * 0.011, 0), 0.0005, 0.008) * (t >= k * 0.011) for k in range(3)) + env(t, 0.03, 0.09) * 0.8
    return g * n * e

def hat(g=1.0, d=0.035):
    t = tt(0.12); return g * hp(rng.standard_normal(len(t)), 7000) * env(t, 0.0005, d)

def crash(g=1.0, d=1.4):
    t = tt(d * 3); return g * hp(rng.standard_normal(len(t)), 4000) * env(t, 0.002, d)

def pluck(m, d=0.22, g=1.0, bright=4000):
    t = tt(d * 4); f = hz(m)
    x = (saw(f, t) * 0.6 + np.sign(np.sin(2 * np.pi * f * t)) * 0.4) * env(t, 0.002, d)
    return g * lp(x, bright)

def pad(notes, d, g=1.0, cut=2500, a=0.05):
    t = tt(d); x = np.zeros(len(t))
    for m in notes:
        for det in (-0.09, 0.0, 0.11):
            x += saw(hz(m + det), t + rng.random())
    x *= np.minimum(1, t / a) * np.minimum(1, (d - t) / 0.06).clip(0)
    return g * lp(x / (3 * len(notes)), cut)

def bass(m, d, g=1.0):
    t = tt(d); f = hz(m)
    x = saw(f, t) * 0.7 + np.sin(2 * np.pi * f * t) * 0.6
    return g * lp(x, 900) * np.minimum(1, t / 0.004) * np.minimum(1, (d - t) / 0.02).clip(0)


# ---------- song ----------
CH = {"C": ([60, 64, 67], 36), "G": ([59, 62, 67], 43), "Am": ([57, 60, 64], 45), "F": ([57, 60, 65], 41)}
BARS = ["C", "G", "Am", "F", "G", "C", "G", "Am", "F", "C", "G", "Am", "F", "C"]   # bar k starts at beat 4k
BUILD, DROP, END = 4, range(5, 13), 13
song = np.zeros(N); side = np.ones(N)
kicks = []
for k, name in enumerate(BARS):
    notes, root = CH[name]; b0 = 4 * k
    intro, verse, build, drop, stab, end = k in (0, 1), k in (2, 3), k == BUILD, k in DROP, False, k == END
    if end:
        add(song, pad(notes + [72, 76], 4.6, 0.5, 3200, 0.01), B(b0)); add(song, bass(root, 3.4, 0.55), B(b0))
        add(song, kick(1.2), B(b0)); add(song, crash(0.32, 1.6), B(b0)); kicks.append(B(b0))
        for i, m in enumerate([72, 76, 79, 84]): add(song, pluck(m, 0.5, 0.18, 6000), B(b0) + i * 0.0625)
        continue
    # drums
    for b in range(4):
        tb = B(b0 + b)
        if intro and b % 2 == 0 or verse or drop or stab:
            add(song, kick(0.9 if not drop else 1.0), tb); kicks.append(tb)
        if (verse and k > 1 or drop) and b % 2 == 1: add(song, clap(0.42), tb)
        if verse and k > 1: add(song, hat(0.12), tb + BEAT / 2)
        if drop:
            for s in range(4): add(song, hat(0.09 if s % 2 else 0.05), tb + s * BEAT / 4)
    if build:                                    # accelerating snare roll and a rising noise sweep
        steps = [2, 2, 4, 4]
        for b, n in enumerate(steps):
            for s in range(n):
                q = (b + s / n) / 4
                add(song, snare(0.16 + 0.26 * q), B(b0 + b) + s * BEAT / n)
        if True:
            t = tt(B(4)); f0 = 300 * (30 ** (t / t[-1]))
            sweep = bp(rng.standard_normal(len(t)), 200, 9000) * (t / t[-1]) ** 2 * 0.22
            sweep *= 0.6 + 0.4 * np.sin(2 * np.pi * np.cumsum(f0) / SR / 40)
            sweep[-int(0.12 * SR):] *= np.linspace(1, 0, int(0.12 * SR))
            add(song, sweep, B(b0))
    # harmony
    if stab:
        for b in range(4): add(song, pad(notes + [notes[0] + 12], 0.28, 0.75, 4000, 0.004), B(b0 + b)); add(song, bass(root, 0.3, 0.6), B(b0 + b))
    else:
        cut = 1400 if intro or verse else (2600 if build else 4200)
        add(song, pad(notes, B(4), 0.45 if drop else 0.3, cut), B(b0))
    if verse or drop:
        for e in range(8):
            if drop or k > 2 or e % 2 == 0: add(song, bass(root + (12 if drop and e % 2 else 0), BEAT / 2 * 0.9, 0.5), B(b0) + e * BEAT / 2)
    if intro or verse or build:                  # arpeggio on 8ths
        arp = [notes[0] + 12, notes[1] + 12, notes[2] + 12, notes[1] + 12]
        for e in range(8): add(song, pluck(arp[e % 4], 0.16, 0.16, 2500 + 400 * k), B(b0) + e * BEAT / 2)
LINES = {"C": [76, 79, 81, 79, 76, 74, 72, 74], "G": [74, 79, 81, 79, 74, 74, 71, 74], "Am": [76, 81, 79, 76, 72, 74, 76, 79], "F": [72, 77, 81, 79, 77, 76, 74, 72]}
LEAD = {k: LINES[BARS[k]] for k in DROP}
for k, line in LEAD.items():
    for e, m in enumerate(line): add(song, pluck(m, 0.2, 0.26, 5000), B(4 * k) + e * BEAT / 2)
for tk in kicks:                                 # sidechain pump on everything but the kick itself
    i = int(tk * SR); t = tt(0.4)
    seg = side[i:i + len(t)]; seg[:] = np.minimum(seg, 1 - 0.55 * np.exp(-t / 0.11))
kick_track = np.zeros(N)
for tk in kicks: add(kick_track, kick(1.0), tk)
song = song * side

# ---------- sound effects, each placed by its own peak ----------
PENTA = [72, 74, 76, 79, 81, 84, 86, 88, 91, 93]
def fx_pop(p):   t = tt(0.12); f = 700 + 600 * np.exp(-t / 0.02); return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(t, 0.002, 0.04) * 0.5
def fx_click(p):
    t = tt(0.05); hi = 3200 if p != 2 else 4200
    return (hp(rng.standard_normal(len(t)), 2000) * env(t, 0.0004, 0.004) * 0.6 + np.sin(2 * np.pi * hi * t) * env(t, 0.0005, 0.012) * 0.25) * (0.8 if p == 2 else 1)
def fx_whoosh(p):
    t = tt(0.42); f = 500 * (8 ** (t / t[-1])); n = rng.standard_normal(len(t))
    x = np.zeros(len(t)); w = 2048
    for i in range(0, len(t), w // 2):
        seg = n[i:i + w]
        if len(seg) < 64: break
        x[i:i + len(seg)] += bp(seg, f[i] * 0.6, min(f[i] * 1.6, 20000)) * np.hanning(len(seg))
    return x * np.sin(np.pi * t / t[-1]) ** 2 * 0.5
def fx_swoosh(p): return fx_whoosh(p)[::2] * 0.6
def fx_slam(p):
    t = tt(0.35); f = 45 + 80 * np.exp(-t / 0.04)
    thump = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(t, 0.001, 0.09)
    crack = bp(rng.standard_normal(len(t)), 1500, 8000) * env(t, 0.0005, 0.015) * 0.4
    note = pluck(PENTA[p % 10] - (12 if p >= 20 else 0), 0.12, 0.35, 6000)[: len(t)]
    return (thump * 0.8 + crack + note) * 0.7
def fx_key(p):   t = tt(0.04); return bp(rng.standard_normal(len(t)), 2500 + 150 * (p % 7), 7000) * env(t, 0.0004, 0.006) * 0.45
def fx_chime(p):
    t = tt(1.6); base = 84 if p == 0 else 79
    return sum(np.sin(2 * np.pi * hz(base + d) * t) * env(t, 0.002, 0.5 / (1 + i * 0.6)) * g for i, (d, g) in enumerate([(0, .5), (7, .3), (12, .22), (16, .14)])) * 0.5
def fx_thump(p):
    t = tt(0.3); f = 90 + 120 * np.exp(-t / 0.03)
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * env(t, 0.001, 0.07) * 0.6 + pluck(PENTA[p], 0.14, 0.4, 5000)[: len(t)]) * 0.75
def fx_tick(p):
    t = tt(0.25); f = hz(PENTA[p + 2])
    return (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(2 * np.pi * 4 * f * t) * np.exp(-t / 0.01)) * env(t, 0.001, 0.07) * 0.32
def fx_tvon(p):
    t = tt(0.3); f = 180 * (7 ** (t / t[-1]))
    rise = np.sin(2 * np.pi * np.cumsum(f) / SR) * (t / t[-1]) ** 1.5 * np.exp(-np.maximum(0, t - 0.26) / 0.02) * 0.35
    return rise + np.concatenate([np.zeros(int(0.27 * SR)), fx_pop(0)])[: len(t)] * 1.2
def fx_boom(p):
    t = tt(2.0); f = 34 + 40 * np.exp(-t / 0.08)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(t, 0.002, 0.6) * 0.9
FX = {"pop": fx_pop, "click": fx_click, "whoosh": fx_whoosh, "swoosh": fx_swoosh, "slam": fx_slam, "key": fx_key,
      "chime": fx_chime, "thump": fx_thump, "tick": fx_tick, "boom": fx_boom, "tvon": fx_tvon}

sfx = np.zeros(N)
for t0, name, p in cfg["cues"]:
    x = FX[name](int(p))
    peak = int(np.argmax(np.abs(lp(x, 4000)) if name in ("whoosh", "swoosh") else np.abs(x)))
    add(sfx, x, t0 - peak / SR)

# ---------- room, stereo, mix ----------
ir_t = tt(1.1)
def verb(x, seed):
    r = np.random.default_rng(seed).standard_normal(len(ir_t)) * np.exp(-ir_t / 0.28)
    return lp(fftconvolve(x, r)[: len(x)] * 0.012, 6000)
music = song + kick_track * 0.85
score = music.copy()                                             # undiminished, for the beat check below

# ---------- voiceover (out/vo from voice.py), with the music and effects ducked under it ----------
vo = np.zeros(N)
lines = json.loads((OUT / "vo" / "lines.json").read_text()) if (OUT / "vo" / "lines.json").exists() else []
for ln in lines:
    with wave.open(str(OUT / "vo" / ln["file"])) as w:      # 16-bit mono from voice.py
        sr, a = w.getframerate(), np.frombuffer(w.readframes(w.getnframes()), "<i2") / 32768
    a = resample_poly(a, SR, sr)
    a = hp(a, 90) + 0.35 * bp(a, 2500, 6000)                  # clear the rumble, a touch of presence
    a /= np.abs(a).max()
    add(vo, a, ln["t"])
if lines:
    e = np.abs(hilbert(lp(vo, 50, 1)))                           # how loud the voice is, smoothed
    e = np.convolve(e, np.ones(int(0.06 * SR)) / int(0.06 * SR), "same")
    on = (e > 0.03).astype(float)
    k = int(0.25 * SR); on = np.convolve(on, np.ones(k) / k, "same").clip(0, 1)   # ease in and out over 1/4 s
    duck_m, duck_s = 1 - 0.6 * on, 1 - 0.35 * on                 # music about -8 dB, effects about -4 dB
    music, song, sfx = music * duck_m, song * duck_m, sfx * duck_s
L = music * 0.5 + verb(song, 1) * 0.35 + sfx * 0.62 + verb(sfx, 3) * 0.2 + vo * 0.8 + verb(vo, 5) * 0.08
R = music * 0.5 + verb(song, 2) * 0.35 + sfx * 0.62 + verb(sfx, 4) * 0.2 + vo * 0.8 + verb(vo, 6) * 0.08
L, R = hp(L, 28), hp(R, 28)
fade = np.ones(N); fade[-int(0.4 * SR):] = np.linspace(1, 0, int(0.4 * SR)); L *= fade; R *= fade
g = 0.93 / max(np.abs(L).max(), np.abs(R).max())


def write(path, l, r, gain):
    data = (np.stack([l, r], 1) * gain * 32767).clip(-32768, 32767).astype("<i2")
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(data.tobytes())


write(OUT / "mix.wav", L, R, g)
write(OUT / "score.wav", score, score, 0.93 / np.abs(score).max())
write(OUT / "vo.wav", vo, vo, 0.93 / max(1e-9, np.abs(vo).max()))
write(OUT / "sfx.wav", sfx, sfx, 0.93 / np.abs(sfx).max())

# ---------- check: do the kicks in the finished score sit on the beat grid? ----------
def onsets_of(x, floor=0.3):
    """Rising edges of the low-band envelope: where it first passes `floor` of the loudest kick."""
    e = np.abs(hilbert(lp(x, 160, 2))); thr = e.max() * floor        # amplitude envelope of the low band
    up = np.flatnonzero((e[1:] >= thr) & (e[:-1] < thr)) / SR
    out = []
    for t in up:
        if not out or t - out[-1] > 0.3: out.append(t)
    return out
onsets = onsets_of(score)
offs = [(o - B(round(o / BEAT))) * 1000 for o in onsets]
print(f"kick onsets found in the score: {len(onsets)} (kicks written: {len(kicks)}); distance from the 120 BPM grid: median {np.median(np.abs(offs)):.1f} ms, worst {max(np.abs(offs)):.1f} ms")
print(f"cues placed: {len(cfg['cues'])}, length {DUR:.1f} s")
