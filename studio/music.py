"""Background music made in code for the music-only formats (and the quiet bed under Bob & Ib's narration).

Every track is synthesised here from a seed (key, tempo, chord progression, bass and melody pattern vary per video),
so there is no licence to track and nothing for Content ID to match. The style is upbeat electronic pop: a
four-on-the-floor kick, claps, hi-hats, a pumping octave bass, bright detuned chords that duck under the kick, and
a short plucked melody that repeats. The track is built in sections (intro, verse, chorus, a break with a riser,
then the drop again), so a three-minute video does not sound like one loop.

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

MAJOR = [0, 2, 4, 5, 7, 9, 11]
PROGRESSIONS = [[5, 3, 0, 4], [0, 4, 5, 3], [0, 5, 3, 4], [3, 4, 5, 5], [5, 4, 3, 4], [0, 3, 4, 4]]
# 16th-note steps where the bass plays in a bar (octave jumps on the off-beats)
BASS_RHYTHMS = [[0, 2, 4, 6, 8, 10, 12, 14], [0, 3, 6, 8, 11, 14], [2, 6, 10, 14], [0, 2, 3, 6, 8, 10, 11, 14]]
# melody rhythm over two bars (16th steps)
LEAD_RHYTHMS = [[0, 3, 6, 8, 10, 16, 19, 22, 24], [0, 2, 4, 7, 10, 12, 16, 18, 20, 23, 26], [0, 4, 6, 10, 14, 16, 20, 22, 28]]
SECTIONS = [("intro", 4), ("verse", 8), ("chorus", 8), ("break", 4), ("chorus", 8), ("verse", 8), ("break", 4), ("chorus", 8)]


def _midi(m: float) -> float:
    return 440.0 * 2 ** ((m - 69) / 12)


def _t(n: int) -> np.ndarray:
    return np.arange(n) / SR


def _saw(freq: float, n: int, bright: float = 1.0) -> np.ndarray:
    """Band-limited saw by adding harmonics; `bright` sets how many."""
    t = _t(n)
    out = np.zeros(n)
    k_max = max(1, int(min(40, 7000 * bright / freq)))
    for k in range(1, k_max + 1):
        out += np.sin(2 * np.pi * k * freq * t) / k * (1 - 0.5 * k / (k_max + 1))
    return out * 0.6


def _square(freq: float, n: int) -> np.ndarray:
    t = _t(n)
    out = np.zeros(n)
    for k in range(1, 12, 2):
        out += np.sin(2 * np.pi * k * freq * t) / k
    return out * 0.7


def _env(n: int, attack: float, decay: float, sustain: float = 0.0) -> np.ndarray:
    t = _t(n)
    e = sustain + (1 - sustain) * np.exp(-t / max(decay, 1e-3))
    a = max(1, int(attack * SR))
    e[:a] *= np.linspace(0, 1, min(a, n))
    r = min(n, int(0.02 * SR))
    e[-r:] *= np.linspace(1, 0, r)
    return e


def _kick(n: int) -> np.ndarray:
    t = _t(n)
    f = 48 + 110 * np.exp(-t * 35)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7)
    click = np.random.default_rng(1).standard_normal(n) * np.exp(-t * 400) * 0.3
    return np.tanh((body + click) * 1.6)


def _noise(n: int, decay: float, rng: np.random.Generator, hp: int) -> np.ndarray:
    x = rng.standard_normal(n)
    if hp > 1:
        x = x - np.convolve(x, np.ones(hp) / hp, mode="same")  # crude high-pass: keep the hiss
    return x * np.exp(-_t(n) * decay)


def _clap(n: int, rng: np.random.Generator) -> np.ndarray:
    out = np.zeros(n)
    for d in (0, 0.011, 0.022):
        s = int(d * SR)
        out[s:] += _noise(n - s, 28 if d == 0.022 else 120, rng, 6)
    return out * 0.6


def _add(buf: np.ndarray, start: int, sig: np.ndarray, gain: float, pan: float = 0.0) -> None:
    if start >= len(buf):
        return
    end = min(len(buf), start + len(sig))
    s = sig[:end - start] * gain
    buf[start:end, 0] += s * (1 - max(pan, 0))
    buf[start:end, 1] += s * (1 + min(pan, 0))


def _plan(n_bars: int) -> list[str]:
    """Section name for every bar: the song form repeats after the intro until the video ends."""
    names: list[str] = []
    body = SECTIONS[1:]
    names += ["intro"] * SECTIONS[0][1]
    i = 0
    while len(names) < n_bars:
        name, length = body[i % len(body)]
        names += [name] * length
        i += 1
    return names[:n_bars]


def synthesize(duration: float, seed: str, energy: float = 1.0) -> np.ndarray:
    """A stereo track of `duration` seconds. energy < 1 thins it out (for use under a voice)."""
    rng_py = random.Random(seed)
    rng = np.random.default_rng(int(hashlib.sha1(seed.encode()).hexdigest()[:8], 16))
    bpm = rng_py.choice([112, 116, 120, 124])
    root = rng_py.choice([45, 46, 47, 48, 50, 52])  # A2 .. E3
    prog = rng_py.choice(PROGRESSIONS)
    bass_rhythm = rng_py.choice(BASS_RHYTHMS)
    lead_rhythm = rng_py.choice(LEAD_RHYTHMS)
    beat = 60 / bpm
    step = beat / 4
    bar = 4 * beat
    n_bars = int(duration / bar) + 2
    total = int((duration + 1) * SR)
    drums = np.zeros((total, 2))
    music = np.zeros((total, 2))
    duck = np.ones(total)
    plan = _plan(n_bars)

    def chord(deg: int) -> list[int]:
        return [root + 12 + MAJOR[(deg + k) % 7] + 12 * ((deg + k) // 7) for k in (0, 2, 4)]

    # cached sounds
    kick = _kick(int(0.4 * SR))
    clap = _clap(int(0.3 * SR), rng)
    pads: dict[int, np.ndarray] = {}
    bar_n = int(bar * SR)
    for deg in set(prog):
        sig = np.zeros(bar_n)
        for m in chord(deg):
            for det in (-0.007, 0, 0.007):
                sig += _saw(_midi(m + 12) * (1 + det), bar_n, bright=0.5)
        pads[deg] = sig * _env(bar_n, 0.03, 10, 0.9) / 6
    bass_cache: dict[int, np.ndarray] = {}
    lead_cache: dict[int, np.ndarray] = {}

    # a two-bar melody from the chord tones, fixed for the whole track so it becomes the hook
    scale = [0, 2, 4, 7, 9]  # major pentatonic
    motif = [rng_py.choice(scale) + 12 * rng_py.choice([0, 0, 1]) for _ in lead_rhythm]

    for b in range(n_bars):
        sec = plan[b]
        start = int(b * bar * SR)
        deg = prog[b % 4]
        nxt = plan[b + 1] if b + 1 < n_bars else sec
        kick_on = sec in ("verse", "chorus") or (sec == "intro" and b >= 2)
        # drums
        for q in range(4):
            s = start + int(q * beat * SR)
            if kick_on:
                _add(drums, s, kick, 0.9)
                ln = min(int(0.35 * SR), total - s)
                if ln > 0:
                    duck[s:s + ln] = np.minimum(duck[s:s + ln], 1 - 0.55 * np.exp(-_t(ln) / 0.11))
            if sec in ("verse", "chorus") and q in (1, 3):
                _add(drums, s, clap, 0.45 * energy)
            if sec != "intro" and energy > 0.6:
                _add(drums, s + int(beat / 2 * SR), _noise(int(0.09 * SR), 45, rng, 4), 0.16, pan=0.25)  # open hat
            if sec == "chorus" and energy > 0.8:
                for h in (1, 3):
                    _add(drums, s + int(h * step * SR), _noise(int(0.04 * SR), 120, rng, 3), 0.07, pan=-0.3)
        # bass
        if sec in ("verse", "chorus") or (sec == "intro" and b >= 2):
            base = root + MAJOR[deg % 7] + 12 * (deg // 7)
            for i, st in enumerate(bass_rhythm):
                m = base + (12 if i % 2 else 0)
                if m not in bass_cache:
                    ln = int(step * 1.8 * SR)
                    bass_cache[m] = _saw(_midi(m), ln, bright=0.12) * _env(ln, 0.004, 0.16, 0.2)
                _add(music, start + int(st * step * SR), bass_cache[m], 0.55)
        # chords
        pad_gain = {"intro": 0.35, "verse": 0.4, "chorus": 0.55, "break": 0.45}[sec]
        _add(music, start, pads[deg], pad_gain, pan=0.0)
        # melody in the chorus (and lightly in the break)
        if sec == "chorus" or (sec == "break" and b % 2 == 0):
            phrase_bar = b % 2
            for st, m_off in zip(lead_rhythm, motif):
                if st // 16 != phrase_bar:
                    continue
                m = root + 24 + m_off
                if m not in lead_cache:
                    ln = int(step * 2.5 * SR)
                    lead_cache[m] = _square(_midi(m), ln) * _env(ln, 0.003, 0.12, 0.05)
                _add(music, start + int((st % 16) * step * SR), lead_cache[m], 0.16 * (0.6 if sec == "break" else 1),
                     pan=0.2 if st % 2 else -0.2)
        # riser into a new section, crash on its first beat
        if nxt != sec and b + 1 < n_bars:
            ln = bar_n
            sweep = rng.standard_normal(ln) * np.linspace(0, 1, ln) ** 2
            sweep = sweep - np.convolve(sweep, np.ones(30) / 30, mode="same") * (1 - np.linspace(0, 1, ln))
            _add(drums, start, sweep, 0.12)
        if b > 0 and plan[b - 1] != sec and sec in ("verse", "chorus"):
            _add(drums, start, _noise(int(1.6 * SR), 2.2, rng, 3), 0.18)

    mix = drums + music * duck[:, None] * energy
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


def make(out_wav: Path, duration: float, seed: str) -> str:
    """Write the music bed for one video; returns the credit line for the description."""
    own = _own_track(seed)
    if own:
        path, credit = own
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(path), "-t", f"{duration:.2f}",
                        "-af", f"afade=t=in:d=0.4,afade=t=out:st={max(duration - 2.5, 0):.2f}:d=2.5",
                        "-ar", str(SR), "-ac", "2", str(out_wav)], check=True)
        return f"Music: {credit}"
    sf.write(str(out_wav), synthesize(duration, seed), SR)
    return "Music: original, generated for this channel"
