"""The channel's own signature theme, made in code (no samples, no licence): one short tune with a variation per
chapter mood, so every video sounds like Money Twins and not like a stock-music library (owner's audit, 8 Dec 2026).

- light: the tune on a plucked string, bass and a soft shaker, 108 bpm, C major
- warm: the same tune slower on a soft electric piano over a pad, 80 bpm, F major, no drums
- tense: the tune turned minor on a muted pluck over a pulsing low bass and a ticking hat, 92 bpm, A minor

Each variation is 8 bars (the tune twice; the second time it ends higher) and loops cleanly. Written as WAV files to
out/_theme/ on first use; musicbed treats them like any other track."""
from __future__ import annotations

from pathlib import Path

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "out" / "_theme"
SR = 44100

# the tune: (semitones from the key's root, beats); 4 bars of 4/4
TUNE = [(4, 1), (7, 1), (9, 1), (7, 1), (4, 1), (2, 1), (0, 2), (4, 1), (7, 1), (9, 1), (12, 1), (11, 2), (9, 1), (7, 1)]
TUNE_END = [(4, 1), (7, 1), (9, 1), (7, 1), (4, 1), (2, 1), (0, 2), (4, 1), (7, 1), (9, 1), (12, 1), (14, 2), (12, 2)]
MAJOR_CHORDS = [0, 9, 5, 7]   # I vi IV V, one per bar
MINOR = {4: 3, 9: 8, 11: 11, 14: 14, 2: 2, 7: 7, 0: 0, 12: 12}  # the tune turned minor (3rd and 6th flattened)
MINOR_CHORDS = [0, 8, 5, 7]   # i VI iv V


def _hz(semi: float, root: float) -> float:
    return root * 2 ** (semi / 12)


def _pluck(f: float, dur: float, damp: float = 0.996, seed: int = 0) -> np.ndarray:
    """Karplus-Strong string."""
    n, p = int(dur * SR), max(2, int(SR / f))
    buf = np.random.default_rng(seed).uniform(-1, 1, p)
    out = np.empty(n)
    for i in range(n):
        out[i] = buf[i % p]
        buf[i % p] = damp * 0.5 * (buf[i % p] + buf[(i + 1) % p])
    return out * np.minimum(1, np.arange(n) / (0.002 * SR))


def _epiano(f: float, dur: float) -> np.ndarray:
    t = np.arange(int(dur * SR)) / SR
    tone = np.sin(2 * np.pi * f * t) + 0.25 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t * 6)
    return tone * np.minimum(1, t / 0.01) * np.exp(-t * 2.2)


def _pad(fs: list[float], dur: float) -> np.ndarray:
    t = np.arange(int(dur * SR)) / SR
    x = sum(np.sin(2 * np.pi * f * t) + 0.3 * np.sin(2 * np.pi * f * 1.003 * t) for f in fs) / len(fs)
    env = np.minimum(1, t / 0.4) * np.minimum(1, (dur - t) / 0.4)
    return x * env


def _bass(f: float, dur: float) -> np.ndarray:
    t = np.arange(int(dur * SR)) / SR
    return (np.sin(2 * np.pi * f * t) + 0.2 * np.sin(2 * np.pi * 2 * f * t)) * np.minimum(1, t / 0.01) * np.exp(-t * 3)


def _shaker(dur: float, seed: int) -> np.ndarray:
    n = int(dur * SR)
    x = np.random.default_rng(seed).uniform(-1, 1, n)
    x = x - np.convolve(x, np.ones(6) / 6, mode="same")  # keep the high part
    return x * np.exp(-np.arange(n) / (0.03 * SR))


def _place(track: np.ndarray, x: np.ndarray, at: float, gain: float) -> None:
    i = int(at * SR)
    j = min(len(track), i + len(x))
    if i < len(track):
        track[i:j] += x[: j - i] * gain


def variation(mood: str) -> np.ndarray:
    bpm, root, chords, minor = {"light": (108, 261.63, MAJOR_CHORDS, False), "warm": (80, 349.23, MAJOR_CHORDS, False),
                                "tense": (92, 220.0, MINOR_CHORDS, True)}[mood]
    beat = 60 / bpm
    bars = 8
    track = np.zeros(int(bars * 4 * beat * SR) + SR)
    # the tune, twice; the tense version leaves the first pass to the bass and hat
    t = 0.0
    for pass_, tune in enumerate((TUNE, TUNE_END)):
        for k, (semi, beats) in enumerate(tune):
            semi = MINOR.get(semi, semi) if minor else semi
            f = _hz(semi + (12 if mood == "light" and pass_ else 0), root)
            if mood == "warm":
                _place(track, _epiano(f, beats * beat + 0.6), t, 0.32)
            elif not (minor and pass_ == 0):
                _place(track, _pluck(f, beats * beat + 0.4, 0.994 if minor else 0.997, seed=k), t, 0.42 if not minor else 0.3)
            t += beats * beat
    # chords, bass and rhythm, bar by bar
    for bar in range(bars):
        c = chords[bar % 4]
        third = 3 if (minor and c in (0, 5)) else 4
        fs = [_hz(c + s - 12, root) for s in (0, third, 7)]
        start = bar * 4 * beat
        _place(track, _pad(fs, 4 * beat + 0.3), start, 0.10 if mood != "warm" else 0.16)
        low = _hz(c - 24, root)
        if minor:
            for e in range(8):  # pulsing eighths
                _place(track, _bass(low, beat * 0.45), start + e * beat / 2, 0.30)
        else:
            for b in (0, 2):
                _place(track, _bass(low, beat * 1.8), start + b * beat, 0.34)
        if mood == "light":
            for e in range(8):
                _place(track, _shaker(0.08, bar * 8 + e), start + e * beat / 2, 0.05 if e % 2 else 0.08)
        if mood == "tense":
            for e in range(4):
                _place(track, _shaker(0.04, bar * 4 + e), start + (e + 0.5) * beat, 0.06)
    track = track[: int(bars * 4 * beat * SR)]
    track = np.convolve(track, np.ones(3) / 3, mode="same")  # take the edge off
    return (track / (np.abs(track).max() or 1) * 0.8).astype(np.float32)


def tracks() -> list[dict]:
    """The three variations as track entries for musicbed (files made on first use)."""
    OUT.mkdir(parents=True, exist_ok=True)
    out = []
    for mood in ("light", "warm", "tense"):
        f = OUT / f"theme_{mood}.wav"
        if not f.exists():
            sf.write(f, variation(mood), SR)
        out.append({"file": str(f), "title": f"Money Twins theme ({mood})", "mood": mood, "theme": True})
    return out
