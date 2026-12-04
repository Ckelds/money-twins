"""Voice-over with Kokoro (local, Apache-2.0, free for commercial use) plus word timings.

Each segment is synthesized separately, so segment boundaries are exact. Word timings
inside a segment are first estimated from character weights; studio/align.py then replaces
them with times measured by Whisper where the transcript matches the script.
"""
from __future__ import annotations

import re
from pathlib import Path

import numpy as np
import soundfile as sf

from .config import MODELS_DIR

LEAD_IN = 0.35     # seconds of silence before the first word
GAP = 0.12         # pause between segments
TAIL = 0.6         # silence after the last word

_kokoro = None


def _engine():
    global _kokoro
    if _kokoro is None:
        from kokoro_onnx import Kokoro
        model = MODELS_DIR / "kokoro-v1.0.onnx"
        voices = MODELS_DIR / "voices-v1.0.bin"
        if not model.exists():
            raise SystemExit("Kokoro model missing. Run scripts/setup.sh first.")
        _kokoro = Kokoro(str(model), str(voices))
    return _kokoro


_MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December"


def speakable(text: str) -> str:
    """Make numbers and symbols read naturally."""
    t = text
    # "$3.6 million" / "$3.6M" -> "3.6 million dollars" (the amount first, then "dollars")
    scale = {"k": "thousand", "m": "million", "b": "billion", "bn": "billion", "t": "trillion"}
    t = re.sub(r"\$(\d[\d,]*(?:\.\d+)?)\s?(thousand|million|billion|trillion|bn|[KMBT])\b",
               lambda m: f"{m[1]} {scale.get(m[2].lower(), m[2].lower())} dollars", t, flags=re.I)
    t = re.sub(r"\$(\d[\d,]*(?:\.\d+)?)", r"\1 dollars", t)
    t = re.sub(r"(\d)%", r"\1 percent", t)
    t = re.sub(r"(\d),(\d{3})", r"\1\2", t)
    t = t.replace("&", " and ")
    t = re.sub(rf"\b({_MONTHS}) 1st\b", r"\1 first", t)
    t = t.replace("ETF", "E T F")
    return re.sub(r"\s+", " ", t).strip()


def _word_weights(words: list[str]) -> list[float]:
    weights = []
    for w in words:
        spoken = speakable(w)
        weight = max(len(re.sub(r"[^\w]", "", spoken)), 1) + 1.5
        if w.endswith((".", "!", "?")):
            weight += 4.0
        elif w.endswith((",", ";", ":")):
            weight += 2.0
        weights.append(weight)
    return weights


def synthesize(segments: list[dict], voice: str, speed: float, out_wav: Path) -> dict:
    kokoro = _engine()
    sr_out = None
    chunks: list[np.ndarray] = []
    t = LEAD_IN
    seg_timings = []
    words_out = []
    for i, seg in enumerate(segments):
        text = seg["narration"].strip()
        audio, sr = kokoro.create(speakable(text), voice=voice, speed=speed, lang="en-us")
        sr_out = sr_out or sr
        if not chunks:
            chunks.append(np.zeros(int(LEAD_IN * sr), dtype=np.float32))
        dur = len(audio) / sr
        start, end = t, t + dur
        words = text.split()
        weights = _word_weights(words)
        total = sum(weights)
        cursor = start
        for w, wt in zip(words, weights):
            wd = dur * wt / total
            words_out.append({"text": w, "start": round(cursor, 3), "end": round(cursor + wd, 3), "segment": i})
            cursor += wd
        seg_timings.append({"index": i, "kind": seg["kind"], "start": round(start, 3), "end": round(end, 3)})
        chunks.append(audio.astype(np.float32))
        gap = GAP if i < len(segments) - 1 else TAIL
        chunks.append(np.zeros(int(gap * sr), dtype=np.float32))
        t = end + gap
    wav = np.concatenate(chunks)
    out_wav.parent.mkdir(parents=True, exist_ok=True)
    sf.write(out_wav, wav, sr_out)
    return {"duration": round(len(wav) / sr_out, 3), "segments": seg_timings, "words": words_out}


def caption_groups(words: list[dict], max_words: int = 3) -> list[dict]:
    """Group words into short on-screen captions, never crossing a sentence end or segment."""
    groups, cur = [], []
    for w in words:
        if cur and (len(cur) >= max_words or cur[-1]["segment"] != w["segment"]):
            groups.append(cur)
            cur = []
        cur.append(w)
        if w["text"].endswith((".", "!", "?", ",")):
            groups.append(cur)
            cur = []
    if cur:
        groups.append(cur)
    return [{"text": " ".join(x["text"] for x in g), "start": g[0]["start"], "end": g[-1]["end"],
             "words": g} for g in groups]
