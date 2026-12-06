"""Sound effects for the long videos, made in code (no sample files): whoosh, pop, clink, kaching, stamp, tick, dun,
slide, rewind, boing. The composition plays them on the shots' cue words (video/src/TwinsLong.tsx sfxFor)."""
from __future__ import annotations

from pathlib import Path

import numpy as np
import soundfile as sf

SR = 44100


def _env(n: int, a: float = 0.005, d: float = 0.2) -> np.ndarray:
    t = np.arange(n) / SR
    return np.minimum(1, t / a) * np.exp(-t / d)


def _noise(n: int, seed: int = 1) -> np.ndarray:
    return np.random.default_rng(seed).uniform(-1, 1, n)


def bank() -> dict[str, np.ndarray]:
    n = lambda s: int(s * SR)  # noqa: E731
    t = lambda s: np.arange(n(s)) / SR  # noqa: E731
    out = {}
    x = _noise(n(0.45))  # whoosh: filtered noise swelling and fading
    x = np.convolve(x, np.ones(30) / 30, mode="same") - np.convolve(x, np.ones(4) / 4, mode="same") * 0.3
    out["whoosh"] = x * np.sin(np.pi * t(0.45) / 0.45) ** 2
    tt = t(0.12)  # pop: quick pitch drop
    out["pop"] = np.sin(2 * np.pi * (900 - 2500 * tt) * tt) * _env(len(tt), 0.002, 0.04)
    tt = t(0.5)  # clink: coin on glass
    out["clink"] = sum(np.sin(2 * np.pi * f * tt) * a for f, a in [(2600, 0.6), (3900, 0.35), (5200, 0.2)]) * _env(len(tt), 0.001, 0.09)
    tt = t(0.9)  # kaching: two bells and a rattle
    bell = lambda f, d: np.sin(2 * np.pi * f * tt) * _env(len(tt), 0.001, d)  # noqa: E731
    k = bell(1760, 0.25) * 0.5 + bell(2637, 0.3) * 0.4
    k[n(0.1):] += (bell(2093, 0.35) * 0.5 + bell(3136, 0.35) * 0.35)[: len(k) - n(0.1)]
    k[: n(0.08)] += _noise(n(0.08), 3) * _env(n(0.08), 0.001, 0.02) * 0.4
    out["kaching"] = k
    tt = t(0.3)  # stamp: low thud and a paper slap
    out["stamp"] = np.sin(2 * np.pi * (120 - 150 * tt) * tt) * _env(len(tt), 0.001, 0.08) + _noise(len(tt), 5) * _env(len(tt), 0.001, 0.015) * 0.6
    tt = t(0.03)  # tick: a counter
    out["tick"] = np.sin(2 * np.pi * 2000 * tt) * _env(len(tt), 0.001, 0.008) * 0.5
    tt = t(1.2)  # dun: a low hit
    out["dun"] = (np.sin(2 * np.pi * 73 * tt) + 0.5 * np.sin(2 * np.pi * 110 * tt)) * _env(len(tt), 0.005, 0.45)
    tt = t(1.0)  # slide: a falling whistle
    out["slide"] = np.sin(2 * np.pi * np.cumsum(1400 * np.exp(-tt * 1.6)) / SR) * np.minimum(1, tt / 0.05) * np.exp(-tt * 1.2)
    tt = t(0.8)  # rewind: fast rising chirps
    out["rewind"] = np.sign(np.sin(2 * np.pi * (300 + 1800 * tt) * tt * (1 + 6 * tt))) * 0.3 * np.minimum(1, (0.8 - tt) / 0.1)
    tt = t(0.5)  # boing: a sign wobbling
    out["boing"] = np.sin(2 * np.pi * (220 + 60 * np.sin(2 * np.pi * 12 * tt)) * tt) * _env(len(tt), 0.002, 0.18)
    return out


VARIANTS = 3  # each effect in three versions (pitch and length), so repeats do not sound copied


def _variant(x: np.ndarray, k: int) -> np.ndarray:
    if k == 0:
        return x
    rate = [1.0, 0.92, 1.09][k]  # a little lower and longer, or higher and shorter
    idx = np.arange(0, len(x) - 1, rate)
    return np.interp(idx, np.arange(len(x)), x)


def write(folder: Path) -> list[str]:
    folder.mkdir(parents=True, exist_ok=True)
    for name, x in bank().items():
        for k in range(VARIANTS):
            y = _variant(x, k)
            sf.write(folder / f"{name}{'' if k == 0 else k}.wav", (y / max(1e-6, np.abs(y).max()) * 0.8).astype(np.float32), SR)
    return sorted(bank())
