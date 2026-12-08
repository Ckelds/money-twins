"""Music under the long videos: royalty-free tracks (assets/music, CC BY 4.0, credited in the description), one per
chapter mood (light / warm / tense), looped to the chapter's length, crossfaded at chapter changes, and ducked under
the voice: quiet while someone speaks, up a little in the pauses, with smooth attack and release."""
from __future__ import annotations

import json
import random
import subprocess
from pathlib import Path

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parent.parent
MUSIC = ROOT / "assets" / "music"
SR = 44100


SOURCE = "theme"  # "theme": the channel's own theme made in code (studio/theme.py); "library": assets/music


def tracks() -> list[dict]:
    if SOURCE == "theme":
        from . import theme
        return theme.tracks()
    return json.loads((MUSIC / "tracks.json").read_text())["tracks"]


def pick(moods: list[str], seed: str) -> list[dict]:
    """One track per chapter: the same track while the mood stays the same, a new one when it changes."""
    rng = random.Random(seed)
    pools = {m: rng.sample([t for t in tracks() if t["mood"] == m], len([t for t in tracks() if t["mood"] == m]))
             for m in ("light", "warm", "tense")}
    used = {m: 0 for m in pools}
    out, prev = [], None
    for m in moods:
        m = m if m in pools else "light"
        if prev is not None and prev["mood"] == m:
            out.append(prev)
            continue
        t = pools[m][used[m] % len(pools[m])]
        used[m] += 1
        out.append(t)
        prev = t
    return out


def _load(path: Path) -> np.ndarray:
    raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(path), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"],
                         check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()


def _fit(x: np.ndarray, n: int, offset: int = 0) -> np.ndarray:
    """Loop the track to n samples (from `offset`), with a short crossfade at each loop point."""
    out = np.zeros(n, dtype=np.float32)
    pos, src, fade = 0, offset % max(1, len(x) - SR), int(0.8 * SR)
    while pos < n:
        piece = x[src:src + (n - pos)]
        if pos and len(piece) > fade:
            piece = piece.copy()
            piece[:fade] *= np.linspace(0, 1, fade)
            out[pos - fade:pos] *= np.linspace(1, 0, fade)
            out[pos - fade:pos] += piece[:fade]
            out[pos:pos + len(piece) - fade] = piece[fade:]
            pos += len(piece) - fade
        else:
            out[pos:pos + len(piece)] = piece
            pos += len(piece)
        src = 0
    return out


def duck_gain(voice: np.ndarray, sr: int, speech_db: float = -21.0, pause_db: float = -13.0) -> np.ndarray:
    """Per-sample music gain: low under speech, higher in pauses; 60 ms attack, 450 ms release."""
    hop = int(sr * 0.02)
    n = len(voice) // hop + 1
    rms = np.array([np.sqrt(np.mean(voice[i * hop:(i + 1) * hop] ** 2) + 1e-12) for i in range(n)])
    talking = rms > np.percentile(rms, 95) * 0.08
    target = np.where(talking, speech_db, pause_db)
    g = np.empty(n)
    g[0] = target[0]
    for i in range(1, n):
        k = 0.02 / (0.06 if target[i] < g[i - 1] else 0.45)
        g[i] = g[i - 1] + (target[i] - g[i - 1]) * min(1.0, k)
    lin = 10 ** (g / 20)
    return np.interp(np.arange(len(voice)), np.arange(n) * hop, lin)


def mix(voice_wav: Path, spans: list[tuple[float, float, str]], seed: str, tail: float = 0.0) -> list[dict]:
    """Lay the bed under voice_wav in place. spans: (start s, end s, mood) per chapter. Returns the tracks used.
    tail: seconds of silence added after the voice (the end card), which the music plays through and fades out on."""
    voice, sr = sf.read(str(voice_wav))
    if tail > 0:
        voice = np.concatenate([voice, np.zeros((int(tail * sr),) + voice.shape[1:], dtype=voice.dtype)])
    mono = voice.mean(axis=1) if voice.ndim > 1 else voice
    chosen = pick([m for _, _, m in spans], seed)
    total = len(mono) / sr
    bed = np.zeros(int(total * SR) + SR, dtype=np.float32)
    xf = int(1.5 * SR)
    cache: dict[str, np.ndarray] = {}
    for k, ((a, b, _), t) in enumerate(zip(spans, chosen)):
        if k and chosen[k - 1] is t:
            continue  # same track keeps playing through
        end = b
        j = k + 1
        while j < len(spans) and chosen[j] is t:
            end = spans[j][1]
            j += 1
        start_s = int(max(0.0, a) * SR)
        end_s = int((total if j == len(spans) else end) * SR) + xf
        x = cache.setdefault(t["file"], _load(MUSIC / t["file"]))  # an absolute path (the theme) stays as it is
        x = x / (np.abs(x).max() or 1.0)
        piece = _fit(x, max(1, min(len(bed), end_s) - start_s))
        piece[:xf] *= np.linspace(0, 1, min(xf, len(piece)))[:len(piece[:xf])]
        piece[-xf:] *= np.linspace(1, 0, min(xf, len(piece)))[-len(piece[-xf:]):]
        bed[start_s:start_s + len(piece)] += piece
    # to the voice's rate and length, duck, and mix
    if sr != SR:
        bed = np.interp(np.linspace(0, len(bed) - 1, len(mono)), np.arange(len(bed)), bed)
    bed = bed[:len(mono)] * duck_gain(mono, sr)
    fade = int(sr * 2.5)
    bed[-fade:] *= np.linspace(1, 0, fade)
    out = voice + (bed[:, None] if voice.ndim > 1 else bed)
    sf.write(str(voice_wav), out / max(1.0, np.abs(out).max()), sr)
    seen, used = set(), []
    for t in chosen:
        if t["file"] not in seen:
            seen.add(t["file"])
            used.append(t)
    return used


def credits(used: list[dict]) -> list[str]:
    lines = []
    for t in used:
        if t.get("theme"):
            continue  # our own music: nothing to credit
        lines += [f"\"{t['title']}\" Kevin MacLeod (incompetech.com)",
                  "Licensed under Creative Commons: By Attribution 4.0 License", "http://creativecommons.org/licenses/by/4.0/"]
    return lines
