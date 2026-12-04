"""Background music made in code for the music-only formats.

Every track is synthesised here from a seed (key, tempo, chord progression and pattern vary per video), so there is
no licence to track and nothing for Content ID to match. The style is a calm lo-fi groove: soft electric-piano
chords, a round bass, a quiet plucked arpeggio and light drums. If `assets/music/` holds tracks you added yourself
(for example from the YouTube Audio Library), one of those is used instead; list each in `assets/music/credits.json`.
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

# Progressions as scale degrees (0 = tonic) in a major key; each chord lasts one bar.
PROGRESSIONS = [[0, 4, 5, 3], [5, 3, 0, 4], [1, 4, 0, 5], [0, 5, 3, 4], [3, 4, 2, 5], [0, 2, 3, 4]]
MAJOR = [0, 2, 4, 5, 7, 9, 11]


def _env(n: int, attack: float, release: float) -> np.ndarray:
    a, r = max(1, int(attack * SR)), max(1, int(release * SR))
    e = np.ones(n)
    e[:min(a, n)] = np.linspace(0, 1, min(a, n))
    if r < n:
        e[-r:] *= np.linspace(1, 0, r)
    return e


def _keys(freq: float, n: int) -> np.ndarray:
    """Soft electric-piano tone: a few harmonics that fade faster than the fundamental."""
    t = np.arange(n) / SR
    tone = np.sin(2 * np.pi * freq * t)
    tone += 0.35 * np.exp(-t * 3) * np.sin(2 * np.pi * 2 * freq * t)
    tone += 0.12 * np.exp(-t * 6) * np.sin(2 * np.pi * 3 * freq * t + 0.3)
    return tone * (0.6 + 0.4 * np.exp(-t * 1.5))


def _pluck(freq: float, n: int) -> np.ndarray:
    t = np.arange(n) / SR
    return (np.sin(2 * np.pi * freq * t) + 0.25 * np.sin(2 * np.pi * 2 * freq * t)) * np.exp(-t * 9)


def _kick(n: int) -> np.ndarray:
    t = np.arange(n) / SR
    f = 50 + 70 * np.exp(-t * 30)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9)


def _noise(n: int, decay: float, rng: np.random.Generator, smooth: int) -> np.ndarray:
    x = rng.standard_normal(n)
    if smooth > 1:
        x = x - np.convolve(x, np.ones(smooth) / smooth, mode="same")  # crude high-pass: keep the hiss
    return x * np.exp(-np.arange(n) / SR * decay)


def _midi(m: float) -> float:
    return 440.0 * 2 ** ((m - 69) / 12)


def _add(buf: np.ndarray, start: int, sig: np.ndarray, gain: float, pan: float = 0.0) -> None:
    end = min(len(buf), start + len(sig))
    if end <= start:
        return
    s = sig[:end - start] * gain
    buf[start:end, 0] += s * (1 - max(pan, 0))
    buf[start:end, 1] += s * (1 + min(pan, 0))


def synthesize(duration: float, seed: str) -> np.ndarray:
    rng_py = random.Random(seed)
    rng = np.random.default_rng(int(hashlib.sha1(seed.encode()).hexdigest()[:8], 16))
    bpm = rng_py.choice([84, 88, 92, 96])
    root = rng_py.choice([57, 58, 60, 62, 63, 65])  # A3 .. F4
    prog = rng_py.choice(PROGRESSIONS)
    prog_b = rng_py.choice([p for p in PROGRESSIONS if p != prog])  # every other 8 bars, so long videos vary
    beat = 60 / bpm
    bar = 4 * beat
    n = int((duration + 0.5) * SR)
    out = np.zeros((n, 2))

    def chord(deg: int) -> list[int]:
        notes = []
        for k in (0, 2, 4, 6):  # seventh chords sound softer
            idx = deg + k
            notes.append(root + MAJOR[idx % 7] + 12 * (idx // 7))
        return notes

    arp_shape = rng_py.choice([[0, 1, 2, 3, 2, 1, 2, 3], [0, 2, 1, 3, 0, 2, 1, 3], [3, 2, 1, 0, 1, 2, 3, 2]])
    bars = int(duration / bar) + 2
    for b in range(bars):
        t0 = b * bar
        notes = chord((prog if (b // 8) % 2 == 0 else prog_b)[b % 4])
        start = int(t0 * SR)
        length = int(bar * SR * 1.05)
        for i, m in enumerate(notes):  # pad chord, slightly spread in time and stereo
            _add(out, start + int(i * 0.012 * SR), _keys(_midi(m), length) * _env(length, 0.02, 0.4),
                 0.06, pan=(i - 1.5) * 0.25)
        bass = _midi(notes[0] - 24)
        for beat_i in (0, 2.5):
            s = start + int(beat_i * beat * SR)
            ln = int(beat * 1.4 * SR)
            _add(out, s, np.sin(2 * np.pi * bass * np.arange(ln) / SR) * _env(ln, 0.01, 0.3), 0.16)
        if b >= 1:  # the arpeggio comes in after the first bar
            for k, idx in enumerate(arp_shape):
                s = start + int(k * beat / 2 * SR)
                ln = int(beat * SR)
                _add(out, s, _pluck(_midi(notes[idx] + 12), ln), 0.035, pan=0.35 if k % 2 else -0.35)
        for q in range(4):  # drums with a little swing on the off-beats
            s = start + int(q * beat * SR)
            if q in (0, 2):
                _add(out, s, _kick(int(0.35 * SR)), 0.32)
            else:
                _add(out, s, _noise(int(0.2 * SR), 25, rng, 1), 0.05)  # soft snare
            off = start + int((q + 0.56) * beat * SR)
            _add(out, off, _noise(int(0.06 * SR), 70, rng, 8), 0.03, pan=0.2)
    # warm the top end (one-pole low-pass), fade in and out, normalise
    a = 0.35
    for ch in range(2):
        y = out[:, ch]
        out[:, ch] = np.convolve(y, (1 - a) * a ** np.arange(12), mode="full")[:len(y)]
    out = out[:int(duration * SR)]
    fade_in, fade_out = int(0.4 * SR), int(2.5 * SR)
    out[:fade_in] *= np.linspace(0, 1, fade_in)[:, None]
    out[-fade_out:] *= np.linspace(1, 0, fade_out)[:, None]
    return out / (np.abs(out).max() + 1e-9) * 0.8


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
