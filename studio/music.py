"""Background music made in code for the music-only formats (and the quiet bed under Money Twins's narration).

Every track is synthesised here from a seed, so there is no licence to track and nothing for Content ID to match.
There are several styles (`STYLES`, 16 of them: electro-pop, trap, synthwave, cinematic,
disco-house, chiptune, rock, tension, phonk, drum-and-bass, reggaeton, tropical-house, big-room, playful, funk,
piano-pop). The seed picks the style (from the channel config's `music_styles` if set) and then key, tempo, chord
progression and melody. Each track is built in sections (intro, verse, chorus, break with a riser, chorus again),
so a long video does not sound like one loop.

If `assets/music/` holds tracks you added yourself (for example from the YouTube Audio Library), one of those is
used instead; list each in `assets/music/credits.json` as {"file": "...", "credit": "..."}.
"""
from __future__ import annotations

import hashlib
import json
import random
import subprocess
from pathlib import Path

import numpy as np
import soundfile as sf

from .config import CONFIG_DIR

SR = 44100
OWN_MUSIC = CONFIG_DIR.parent.parent / "assets" / "music"

SCALES = {"major": [0, 2, 4, 5, 7, 9, 11], "minor": [0, 2, 3, 5, 7, 8, 10]}
MAJOR_PROGS = [[5, 3, 0, 4], [0, 4, 5, 3], [0, 5, 3, 4], [3, 4, 5, 5], [0, 3, 4, 4]]
MINOR_PROGS = [[0, 5, 2, 6], [0, 3, 5, 4], [0, 6, 5, 6], [5, 6, 0, 0], [0, 5, 3, 4]]

# Each style: tempo choices, scale, drum steps (16ths in a bar), instruments per role, and effects.
STYLES: dict[str, dict] = {
    "electro-pop": dict(bpm=[112, 116, 120, 124], scale="major", kick=[0, 4, 8, 12], snare=[4, 12], snare_kind="clap",
                        hats=[2, 6, 10, 14], hat_kind="open", hats16=True, bass="saw", bass_steps=[0, 2, 4, 6, 8, 10, 12, 14],
                        bass_oct=True, chords="pad", lead="square", pump=0.55, verb=0.12),
    "trap": dict(bpm=[136, 140, 144], scale="minor", kick=[0, 7, 10], snare=[8], snare_kind="clap", hats=[0, 2, 4, 6, 8, 10, 12, 14],
                 hat_kind="closed", rolls=True, bass="808", bass_steps=[0, 7, 10], chords="pad_dark", lead="bell", pump=0.2, verb=0.2),
    "synthwave": dict(bpm=[96, 100, 104, 108], scale="minor", kick=[0, 4, 8, 12], snare=[4, 12], snare_kind="bigsnare",
                      hats=[2, 6, 10, 14], hat_kind="closed", bass="saw", bass_steps=[0, 2, 4, 6, 8, 10, 12, 14],
                      chords="pad", arp="saw", lead="saw", pump=0.35, verb=0.35),
    "cinematic": dict(bpm=[84, 88, 92], scale="minor", toms=[0, 3, 6, 8, 11, 14], bass="sub", bass_steps=[0],
                      chords="strings", ostinato=True, lead="brass", pump=0.0, verb=0.45),
    "disco-house": dict(bpm=[120, 122, 124], scale="major", kick=[0, 4, 8, 12], snare=[4, 12], snare_kind="clap",
                        hats=[2, 6, 10, 14], hat_kind="open", hats16=True, bass="saw", bass_steps=[0, 2, 4, 6, 8, 10, 12, 14],
                        bass_oct=True, chords="piano", stab_steps=[3, 6, 10, 14], lead="pluck", swing=0.12, pump=0.45, verb=0.18),
    "chiptune": dict(bpm=[140, 150, 160], scale="major", kick=[0, 8], snare=[4, 12], snare_kind="chip", hats=[2, 6, 10, 14],
                     hat_kind="chip", bass="triangle", bass_steps=[0, 2, 4, 6, 8, 10, 12, 14], bass_oct=True, arp="square",
                     lead="square", pump=0.0, verb=0.0),
    "rock": dict(bpm=[124, 132, 140], scale="minor", kick=[0, 6, 8], snare=[4, 12], snare_kind="snare", hats=[0, 2, 4, 6, 8, 10, 12, 14],
                 hat_kind="closed", bass="saw", bass_steps=[0, 2, 4, 6, 8, 10, 12, 14], chords="power", lead="saw", pump=0.0, verb=0.2),
    "tension": dict(bpm=[120, 126], scale="minor", progs=[[0, 0, 5, 6], [0, 5, 0, 6], [0, 1, 0, 6]], kick=[0, 8], toms=[10, 14],
                    hats=[0, 2, 4, 6, 8, 10, 12, 14], hat_kind="closed", bass="pulse",
                    bass_steps=list(range(16)), chords="strings", lead="bell", pump=0.3, verb=0.35),
    "phonk": dict(bpm=[130, 135, 140], scale="minor", kick=[0, 10], snare=[8], snare_kind="clap", hats=[0, 2, 4, 6, 8, 10, 12, 14],
                  hat_kind="closed", bass="808", bass_steps=[0, 10], chords="pad_dark", lead="cowbell", lead_gain=0.24,
                  pump=0.2, verb=0.15),
    "drum-and-bass": dict(bpm=[170, 174], scale="minor", kick=[0, 10], snare=[4, 12], snare_kind="snare", hats=[2, 6, 10, 14],
                          hat_kind="closed", hats16=True, bass="reese", bass_steps=[0, 8], chords="pad", lead="bell",
                          pump=0.3, verb=0.3),
    "reggaeton": dict(bpm=[90, 94, 96], scale="minor", kick=[0, 4, 8, 12], snare=[3, 6, 11, 14], snare_kind="snare",
                      hats=[2, 6, 10, 14], hat_kind="closed", bass="808", bass_steps=[0, 8], chords="piano",
                      stab_steps=[0, 3, 6, 8, 11, 14], stab_gain=0.11, lead="pluck", pump=0.2, verb=0.2),
    "tropical-house": dict(bpm=[100, 104, 108], scale="major", kick=[0, 4, 8, 12], snare=[4, 12], snare_kind="clap",
                           shaker=True, bass="sub", bass_steps=[0, 6, 8, 14], chords="pluck", stab_steps=[2, 6, 10, 14],
                           stab_gain=0.14, under="pad", lead="marimba", lead_gain=0.22, pump=0.5, verb=0.3),
    "big-room": dict(bpm=[126, 128], scale="minor", kick=[0, 4, 8, 12], snare=[4, 12], snare_kind="clap", hats=[2, 6, 10, 14],
                     hat_kind="open", hats16=True, bass="saw", bass_steps=[0, 2, 4, 6, 8, 10, 12, 14], bass_oct=True,
                     chords="pad", lead="saw", lead_gain=0.26, pump=0.7, verb=0.25),
    "playful": dict(bpm=[112, 116, 120], scale="major", kick=[0, 8], snare=[4, 12], snare_kind="clap", bass="pizz",
                    bass_steps=[0, 4, 8, 12], bass_fifth=True, chords="pizz", stab_steps=[2, 6, 10, 14], stab_gain=0.2,
                    lead="glock", lead_oct=36, pump=0.0, verb=0.25),
    "funk": dict(bpm=[100, 104, 108], scale="minor", swing=0.1, kick=[0, 3, 10], snare=[4, 12], snare_kind="snare",
                 hats=list(range(16)), hat_kind="closed", bass="saw", bass_steps=[0, 3, 6, 7, 10, 12, 14], bass_oct=True,
                 chords="clav", stab_steps=[2, 6, 9, 14], stab_gain=0.14, lead="brass", pump=0.0, verb=0.15),
    "piano-pop": dict(bpm=[116, 120, 124], scale="major", kick=[0, 8, 10], snare=[4, 12], snare_kind="clap", hats=[2, 6, 10, 14],
                      hat_kind="closed", bass="saw", bass_steps=[0, 6, 8, 14], chords="piano", stab_steps=list(range(0, 16, 2)),
                      stab_gain=0.11, lead="bell", pump=0.25, verb=0.25),
}
STAB_KINDS = ("piano", "clav", "pluck", "pizz")
SECTIONS = [("intro", 2), ("verse", 4), ("chorus", 8), ("break", 2), ("verse", 4), ("chorus", 8), ("break", 2), ("chorus", 8)]


def _midi(m: float) -> float:
    return 440.0 * 2 ** ((m - 69) / 12)


def _t(n: int) -> np.ndarray:
    return np.arange(n) / SR


def _harm(freq: float, n: int, amp) -> np.ndarray:
    """Additive synthesis: sum of harmonics k with amplitude amp(k) (band-limited)."""
    t = _t(n)
    out = np.zeros(n)
    for k in range(1, 60):
        if k * freq > 15000:
            break
        a = amp(k)
        if a:
            out += a * np.sin(2 * np.pi * k * freq * t)
    return out


def _saw(freq, n, bright=1.0):
    k_max = max(1, int(min(40, 7000 * bright / freq)))
    return _harm(freq, n, lambda k: (1 / k) * (1 - 0.5 * k / (k_max + 1)) if k <= k_max else 0) * 0.6


def _square(freq, n):
    return _harm(freq, n, lambda k: 1 / k if k % 2 and k < 14 else 0) * 0.7


def _triangle(freq, n):
    return _harm(freq, n, lambda k: (-1) ** ((k - 1) // 2) / k ** 2 if k % 2 and k < 12 else 0)


def _env(n, attack, decay, sustain=0.0):
    t = _t(n)
    e = sustain + (1 - sustain) * np.exp(-t / max(decay, 1e-3))
    a = min(n, max(1, int(attack * SR)))
    e[:a] *= np.linspace(0, 1, a)
    r = min(n, int(0.02 * SR))
    e[-r:] *= np.linspace(1, 0, r)
    return e


def _tone(kind: str, m: float, n: int) -> np.ndarray:
    f = _midi(m)
    if kind == "saw":
        return _saw(f, n, 0.12) * _env(n, 0.004, 0.16, 0.2)
    if kind == "808":
        t = _t(n)
        ph = 2 * np.pi * np.cumsum(f * (1 + 1.5 * np.exp(-t * 30))) / SR
        return np.tanh(np.sin(ph) * 2.2) * _env(n, 0.002, 0.9, 0.3) * 0.8
    if kind == "triangle":
        return _triangle(f, n) * _env(n, 0.003, 0.2, 0.5)
    if kind == "sub":
        return (np.sin(2 * np.pi * f * _t(n)) + 0.3 * _saw(f, n, 0.05)) * _env(n, 0.08, 2.0, 0.7)
    if kind == "pulse":
        return _saw(f, n, 0.2) * _env(n, 0.002, 0.07, 0.0)
    if kind == "square":
        return _square(f, n) * _env(n, 0.003, 0.12, 0.1) * 0.8
    if kind == "bell":
        t = _t(n)
        return sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t * d) for r, a, d in
                   ((1, 1, 2.5), (2.0, 0.4, 5), (3.0, 0.25, 8), (4.2, 0.15, 12))) * _env(n, 0.002, 10, 1) * 0.6
    if kind == "pluck":
        return _saw(f, n, 0.6) * _env(n, 0.002, 0.09, 0.0)
    if kind == "brass":
        return sum(_saw(f * (1 + d), n, 0.3) for d in (-0.004, 0.004)) * _env(n, 0.08, 0.5, 0.75) * 0.5
    if kind == "lead_saw":
        return sum(_saw(f * (1 + d), n, 0.7) for d in (-0.006, 0, 0.006)) * _env(n, 0.005, 0.2, 0.4) * 0.4
    if kind == "piano":
        t = _t(n)
        return sum(np.sin(2 * np.pi * f * k * t) * np.exp(-t * (3 + 2.5 * k)) / k for k in range(1, 7)) * _env(n, 0.002, 10, 1)
    if kind == "power":
        return np.tanh((_saw(f, n, 0.4) + _saw(f * 1.4983, n, 0.4) + 0.6 * _saw(f * 2, n, 0.4)) * 2.5) * _env(n, 0.003, 0.3, 0.5) * 0.45
    if kind == "cowbell":
        return (_square(f, n) + _square(f * 1.48, n)) * np.exp(-_t(n) * 9) * _env(n, 0.001, 10, 1) * 0.35
    if kind == "reese":
        return sum(_saw(f * (1 + d), n, 0.25) for d in (-0.012, 0.012)) * _env(n, 0.01, 1.0, 0.8) * 0.7
    if kind == "marimba":
        t = _t(n)
        return (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(2 * np.pi * f * 4 * t) * np.exp(-t * 30)) * np.exp(-t * 7) * _env(n, 0.001, 10, 1)
    if kind == "pizz":
        return _saw(f, n, 0.25) * _env(n, 0.002, 0.06, 0.0) * 1.2
    if kind == "clav":
        return _square(f, n) * _env(n, 0.001, 0.05, 0.0)
    if kind == "glock":
        t = _t(n)
        return (np.sin(2 * np.pi * f * t) + 0.4 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t * 8)) * np.exp(-t * 3) * _env(n, 0.001, 10, 1) * 0.7
    raise ValueError(kind)


def _noise(n, decay, rng, hp):
    x = rng.standard_normal(n)
    if hp > 1:
        x = x - np.convolve(x, np.ones(hp) / hp, mode="same")  # crude high-pass: keep the hiss
    return x * np.exp(-_t(n) * decay)


def _drum(kind: str, rng) -> np.ndarray:
    n = int(0.5 * SR)
    t = _t(n)
    if kind == "kick":
        f = 48 + 110 * np.exp(-t * 35)
        body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7)
        return np.tanh((body + rng.standard_normal(n) * np.exp(-t * 400) * 0.3) * 1.6)
    if kind == "clap":
        out = np.zeros(n)
        for d in (0, 0.011, 0.022):
            s = int(d * SR)
            out[s:] += _noise(n - s, 28 if d == 0.022 else 120, rng, 6)
        return out * 0.6
    if kind in ("snare", "bigsnare"):
        body = np.sin(2 * np.pi * 190 * t) * np.exp(-t * 25)
        return (body + _noise(n, 9 if kind == "bigsnare" else 22, rng, 4) * 0.8) * 0.7
    if kind == "closed":
        return _noise(n, 110, rng, 3) * 0.45
    if kind == "open":
        return _noise(n, 30, rng, 4)
    if kind == "tom":
        f = 62 + 70 * np.exp(-t * 18)
        return np.tanh(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 4.5) * 1.8 + _noise(n, 40, rng, 1) * 0.15)
    if kind == "shaker":
        return _noise(n, 70, rng, 2) * 0.3
    if kind == "chip":
        return np.sign(rng.standard_normal(n)) * np.exp(-t * 35) * 0.5
    if kind == "crash":
        return _noise(int(1.6 * SR), 2.2, rng, 3)
    raise ValueError(kind)


def _add(buf, start, sig, gain, pan=0.0):
    if start >= len(buf) or start < 0:
        return
    end = min(len(buf), start + len(sig))
    s = sig[:end - start] * gain
    buf[start:end, 0] += s * (1 - max(pan, 0))
    buf[start:end, 1] += s * (1 + min(pan, 0))


def _conv(x, ir):
    n = len(x) + len(ir) - 1
    size = 1 << (n - 1).bit_length()
    return np.fft.irfft(np.fft.rfft(x, size) * np.fft.rfft(ir, size), size)[:len(x)]


def _plan(n_bars):
    names = ["intro"] * SECTIONS[0][1]
    body = SECTIONS[1:]
    i = 0
    while len(names) < n_bars:
        name, length = body[i % len(body)]
        names += [name] * length
        i += 1
    return names[:n_bars]


def synthesize(duration: float, seed: str, energy: float = 1.0, style: str | None = None,
               styles: list[str] | None = None) -> np.ndarray:
    """A stereo track of `duration` seconds. energy < 1 thins it out (for use under a voice)."""
    rng_py = random.Random(seed)
    rng = np.random.default_rng(int(hashlib.sha1(seed.encode()).hexdigest()[:8], 16))
    name = style or rng_py.choice(styles or list(STYLES))
    S = STYLES[name]
    scale = SCALES[S["scale"]]
    bpm = rng_py.choice(S["bpm"])
    root = rng_py.choice([45, 46, 47, 48, 50, 52])  # A2 .. E3
    prog = rng_py.choice(S.get("progs") or (MAJOR_PROGS if S["scale"] == "major" else MINOR_PROGS))
    step = 60 / bpm / 4
    bar = 16 * step
    bar_n = int(bar * SR)
    n_bars = int(duration / bar) + 2
    total = int((duration + 2) * SR)
    drums, music, send = (np.zeros((total, 2)) for _ in range(3))
    duck = np.ones(total)
    plan = _plan(n_bars)
    swing = S.get("swing", 0.0)
    cache: dict = {}

    def pos(b, st):  # sample index of 16th step `st` in bar b, with swing on the off 16ths
        return int((b * bar + (st + (swing if st % 2 else 0)) * step) * SR)

    def note(kind, m, length):
        key = (kind, round(m, 3), length)
        if key not in cache:
            cache[key] = _tone(kind, m, max(1, int(length * SR)))
        return cache[key]

    def deg_note(deg, octave=0):
        return root + scale[deg % 7] + 12 * (deg // 7) + 12 * octave

    def chord(deg, octave=1):
        return [deg_note(deg + k, octave) for k in (0, 2, 4)]

    hits = {k: _drum(k, rng) for k in ("kick", "clap", "snare", "bigsnare", "closed", "open", "tom", "chip", "shaker")}
    lead_kind = {"saw": "lead_saw"}.get(S.get("lead"), S.get("lead"))
    lead_rhythm = rng_py.choice([[0, 3, 6, 8, 10, 16, 19, 22, 24], [0, 2, 4, 7, 10, 12, 16, 18, 20, 23, 26],
                                 [0, 4, 6, 10, 14, 16, 20, 22, 28], [0, 3, 6, 10, 12, 16, 19, 22, 26, 28]])
    penta = [0, 2, 4, 7, 9] if S["scale"] == "major" else [0, 3, 5, 7, 10]
    motif = [rng_py.choice(penta) + 12 * rng_py.choice([0, 0, 1]) for _ in lead_rhythm]

    for b in range(n_bars):
        sec = plan[b]
        deg = prog[b % 4]
        full = sec in ("verse", "chorus")
        late_intro = sec == "intro" and b >= SECTIONS[0][1] // 2
        # drums
        if full or late_intro:
            for st in S.get("kick", []):
                p = pos(b, st)
                _add(drums, p, hits["kick"], 0.9)
                if S["pump"]:
                    ln = max(0, min(int(0.35 * SR), total - p))
                    duck[p:p + ln] = np.minimum(duck[p:p + ln], 1 - S["pump"] * np.exp(-_t(ln) / 0.11))
        if full:
            for st in S.get("snare", []):
                _add(drums, pos(b, st), hits[S["snare_kind"]], 0.5 * energy)
                if S["snare_kind"] == "bigsnare":
                    _add(send, pos(b, st), hits["bigsnare"], 0.5)
            for st in S.get("hats", []):
                _add(drums, pos(b, st), hits[S["hat_kind"]], 0.16 * energy, pan=0.25)
            if S.get("hats16") and sec == "chorus" and energy > 0.8:
                for st in range(1, 16, 2):
                    _add(drums, pos(b, st), hits["closed"], 0.12, pan=-0.3)
            if S.get("shaker"):
                for st in range(16):
                    _add(drums, pos(b, st), hits["shaker"], (0.5 if st % 4 == 2 else 0.25) * energy, pan=0.35)
            if S.get("rolls") and b % 2 and energy > 0.8:  # 32nd-note hi-hat roll on the last beat
                for i in range(8):
                    _add(drums, pos(b, 12) + int(i * step / 2 * SR), hits["closed"], 0.1 + 0.02 * i, pan=-0.2)
        toms = S.get("toms")
        if toms and (full or sec == "break"):
            steps = toms if sec == "chorus" or len(toms) <= 2 else toms[::3]
            for st in steps:
                _add(drums, pos(b, st), hits["tom"], 0.7)
                _add(send, pos(b, st), hits["tom"], 0.25)
        # bass
        if full or late_intro:
            base = deg_note(deg, -1 if S["bass"] in ("808", "sub", "reese") else 0)
            steps = S["bass_steps"]
            for i, st in enumerate(steps):
                nxt = steps[i + 1] if i + 1 < len(steps) else 16
                length = (nxt - st) * step * (1.0 if S["bass"] in ("808", "sub", "reese") else 0.9)
                m = base + (12 if S.get("bass_oct") and i % 2 else 0) + (7 if S.get("bass_fifth") and i % 2 else 0)
                _add(music, pos(b, st), note(S["bass"], m, length), 0.55)
        # chords
        for kind in (S.get("chords"), S.get("under")):
            if kind in ("pad", "pad_dark", "strings"):
                key = ("pad", kind, deg)
                if key not in cache:
                    bright, attack = {"pad": (0.45, 0.04), "pad_dark": (0.2, 0.3), "strings": (0.28, 0.45)}[kind]
                    sig = np.zeros(bar_n)
                    for m in chord(deg):
                        for det in (-0.007, 0, 0.007):
                            sig += _saw(_midi(m + 12) * (1 + det), bar_n, bright=bright)
                    cache[key] = sig * _env(bar_n, attack, 10, 0.9) / 6
                gain = {"intro": 0.35, "verse": 0.38, "chorus": 0.5, "break": 0.45}[sec]
                _add(music, pos(b, 0), cache[key], gain)
                _add(send, pos(b, 0), cache[key], gain * 0.5)
            elif kind in STAB_KINDS and (full or sec == "break"):
                for st in S["stab_steps"]:
                    for m in chord(deg, 2):
                        _add(music, pos(b, st), note(kind, m, step * 3), S.get("stab_gain", 0.16), pan=0.15)
            elif kind == "power" and full:
                for st in range(0, 16, 2):
                    _add(music, pos(b, st), note("power", deg_note(deg, 1), step * 1.9), 0.45)
            elif kind == "power":
                _add(music, pos(b, 0), note("power", deg_note(deg, 1), bar), 0.4)
        if S.get("ostinato") and sec != "break":
            for i, st in enumerate(range(0, 16, 2)):
                m = deg_note(deg, 1) + (0, 12, 7, 12)[i % 4]
                _add(music, pos(b, st), note("pluck", m, step * 1.6), 0.22, pan=(-0.3, 0.3)[i % 2])
        if S.get("arp") and (sec == "chorus" or sec == "break" or (sec == "verse" and S["arp"] == "square")):
            tones = chord(deg, 2) + [chord(deg, 2)[0] + 12]
            for st in range(16):
                m = tones[(st if (b // 2) % 2 == 0 else 15 - st) % 4]
                _add(music, pos(b, st), note("pluck" if S["arp"] == "saw" else "square", m, step * 0.9),
                     0.12, pan=0.3 if st % 2 else -0.3)
        # melody
        if lead_kind and energy > 0.7 and (sec == "chorus" or (sec == "break" and b % 2 == 0)):
            phrase_bar = b % 2
            for st, off in zip(lead_rhythm, motif):
                if st // 16 != phrase_bar:
                    continue
                m = root + S.get("lead_oct", 24) + off
                sig = note(lead_kind, m, step * (6 if lead_kind in ("bell", "brass", "glock", "marimba") else 2.5))
                g = S.get("lead_gain", 0.17) * (0.6 if sec == "break" else 1)
                _add(music, pos(b, st % 16), sig, g)
                _add(send, pos(b, st % 16), sig, g * 0.6)
                for e in (1, 2):  # dotted-eighth echo, left/right
                    _add(music, pos(b, st % 16) + int(e * 3 * step * SR), sig, g * 0.35 ** e, pan=(-0.6, 0.6)[e % 2])
        # riser into a new section, crash on its first beat
        if b + 1 < n_bars and plan[b + 1] != sec:
            ln = bar_n
            ramp = np.linspace(0, 1, ln)
            sweep = rng.standard_normal(ln) * ramp ** 2
            sweep = sweep - np.convolve(sweep, np.ones(30) / 30, mode="same") * (1 - ramp)
            _add(drums, pos(b, 0), sweep, 0.1 if name != "chiptune" else 0.05)
        if b > 0 and plan[b - 1] != sec and full:
            _add(drums, pos(b, 0), _drum("crash", rng), 0.16)

    mix = drums + music * duck[:, None] * energy
    if S["verb"]:
        n_ir = int(1.8 * SR)
        ir = rng.standard_normal(n_ir) * np.exp(-_t(n_ir) * 3.2)
        ir -= np.convolve(ir, np.ones(8) / 8, mode="same") * 0.5
        ir /= np.sqrt((ir ** 2).sum())
        for ch in (0, 1):
            mix[:, ch] += _conv(send[:, ch], np.roll(ir, ch * 97)) * S["verb"] * 0.6
    mix = np.tanh(mix * 0.9)  # glue: soft clip
    mix = mix[:int(duration * SR)]
    fade_in, fade_out = int(0.2 * SR), int(min(2.5, duration / 4) * SR)
    mix[:fade_in] *= np.linspace(0, 1, fade_in)[:, None]
    mix[-fade_out:] *= np.linspace(1, 0, fade_out)[:, None]
    return mix / (np.abs(mix).max() + 1e-9) * 0.85


def _own_track(seed: str) -> tuple[Path, str] | None:
    credits_file = OWN_MUSIC / "credits.json"
    if not credits_file.exists():
        return None
    credits = json.loads(credits_file.read_text())
    tracks = [c for c in credits if (OWN_MUSIC / c["file"]).exists()]
    if not tracks:
        return None
    c = random.Random(seed).choice(tracks)
    return OWN_MUSIC / c["file"], c["credit"]


def make(out_wav: Path, duration: float, seed: str, styles: list[str] | None = None) -> str:
    """Write the music bed for one video; returns the credit line for the description."""
    own = _own_track(seed)
    if own:
        path, credit = own
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(path), "-t", f"{duration:.2f}",
                        "-af", f"afade=t=in:d=0.4,afade=t=out:st={max(duration - 2.5, 0):.2f}:d=2.5",
                        "-ar", str(SR), "-ac", "2", str(out_wav)], check=True)
        return f"Music: {credit}"
    sf.write(str(out_wav), synthesize(duration, seed, styles=styles), SR)
    return "Music: original, generated for this channel"
