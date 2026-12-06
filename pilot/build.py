"""Build the pilot: voice, word timings, cue times, sound effects, music, props, render.

    python -m pilot.build            # everything
    python -m pilot.build --no-voice # reuse voice + timings, rebuild props and render
    python -m pilot.build --still 12.5 --still 30  # frames at these seconds instead of the video

Demo prices only (fixtures/twopaths-demo.json); never published.
"""
import argparse
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

from studio import align, tts, twinslong as tl
from studio.pipeline import mix_music

HERE = Path(__file__).parent
ROOT = HERE.parent
PUB = ROOT / "video" / "public" / "pilot"
OUT = HERE / "out"
SR = 44100


def _norm(w: str) -> str:
    return re.sub(r"[^\w$%]", "", w.lower())


def cue_times(shots, words):
    """Shot start/end from the segments, cue times (seconds) from the first word that matches in that shot."""
    for i, s in enumerate(shots):
        ws = [w for w in words if w["segment"] == i]
        s["words"] = [{"text": w["text"], "start": w["start"], "end": w["end"], "segment": i} for w in ws]
        s["cueAt"] = {}
        for name, word in s.get("cues", {}).items():
            hit = next((w for w in ws if _norm(w["text"]) == _norm(word)), None)
            if hit is None:
                sys.exit(f"shot {i}: cue word {word!r} not in {[w['text'] for w in ws]}")
            s["cueAt"][name] = hit["start"]


# ---------------------------------------------------------------- sound effects, made in code
def _env(n, a=0.005, d=0.2):
    t = np.arange(n) / SR
    return np.minimum(1, t / a) * np.exp(-t / d)


def _noise(n, seed=1):
    return np.random.default_rng(seed).uniform(-1, 1, n)


def sfx_bank():
    n = lambda s: int(s * SR)
    t = lambda s: np.arange(n(s)) / SR
    out = {}
    # whoosh: band-passed noise swelling and fading
    x = _noise(n(0.45))
    x = np.convolve(x, np.ones(30) / 30, mode="same") - np.convolve(x, np.ones(4) / 4, mode="same") * 0.3
    out["whoosh"] = x * np.sin(np.pi * t(0.45) / 0.45) ** 2 * 1.6
    # pop: quick pitch drop
    tt = t(0.12)
    out["pop"] = np.sin(2 * np.pi * (900 - 2500 * tt) * tt) * _env(len(tt), 0.002, 0.04)
    # clink: coin on glass
    tt = t(0.5)
    out["clink"] = sum(np.sin(2 * np.pi * f * tt) * a for f, a in [(2600, 0.6), (3900, 0.35), (5200, 0.2)]) * _env(len(tt), 0.001, 0.09)
    # kaching: two bells + a rattle
    tt = t(0.9)
    bell = lambda f, d: np.sin(2 * np.pi * f * tt) * _env(len(tt), 0.001, d)
    k = bell(1760, 0.25) * 0.5 + bell(2637, 0.3) * 0.4
    k[n(0.1):] += (bell(2093, 0.35) * 0.5 + bell(3136, 0.35) * 0.35)[: len(k) - n(0.1)]
    k[: n(0.08)] += _noise(n(0.08), 3) * _env(n(0.08), 0.001, 0.02) * 0.4
    out["kaching"] = k
    # stamp: low thud + paper slap
    tt = t(0.3)
    out["stamp"] = np.sin(2 * np.pi * (120 - 150 * tt) * tt) * _env(len(tt), 0.001, 0.08) + _noise(len(tt), 5) * _env(len(tt), 0.001, 0.015) * 0.6
    # tick: counter
    tt = t(0.03)
    out["tick"] = np.sin(2 * np.pi * 2000 * tt) * _env(len(tt), 0.001, 0.008) * 0.5
    # dun: dramatic low hit with a falling tone
    tt = t(1.2)
    out["dun"] = (np.sin(2 * np.pi * 73 * tt) + 0.5 * np.sin(2 * np.pi * 110 * tt)) * _env(len(tt), 0.005, 0.45) * 0.9
    # slide: falling whistle
    tt = t(1.0)
    f = 1400 * np.exp(-tt * 1.6)
    out["slide"] = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.minimum(1, tt / 0.05) * np.exp(-tt * 1.2) * 0.35
    # rewind: fast rising chirps
    tt = t(0.8)
    out["rewind"] = np.sign(np.sin(2 * np.pi * (300 + 1800 * tt) * tt * (1 + 6 * tt))) * 0.12 * np.minimum(1, (0.8 - tt) / 0.1)
    # boing (sign wobble)
    tt = t(0.5)
    out["boing"] = np.sin(2 * np.pi * (220 + 60 * np.sin(2 * np.pi * 12 * tt)) * tt) * _env(len(tt), 0.002, 0.18) * 0.6
    PUB.mkdir(parents=True, exist_ok=True)
    (PUB / "sfx").mkdir(exist_ok=True)
    for k, v in out.items():
        sf.write(PUB / "sfx" / f"{k}.wav", (v / max(1e-6, np.abs(v).max()) * 0.8).astype(np.float32), SR)
    return sorted(out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--no-voice", action="store_true")
    ap.add_argument("--still", type=float, action="append")
    ap.add_argument("--scale", type=float, default=1.0)
    a = ap.parse_args()

    snap = json.loads((HERE / "data.json").read_text())
    spec = json.loads((HERE / "script.json").read_text())
    shots = spec["shots"]
    for s in shots:  # a month a shot is pinned to becomes a fact computed from the series, so the check can see it
        if s.get("at"):
            row = next(r for r in snap["_series"] if r["d"].startswith(s["at"]))
            snap[f"at_{s['at']}"] = {"put_in": f"${row['p']:,.0f}", "fund_value": f"${row['v']:,.0f}"}
    problems = tl._check_numbers([s["text"] for s in shots], snap)
    if problems:
        sys.exit("number check: " + "; ".join(problems))
    OUT.mkdir(exist_ok=True)
    wav = OUT / "voice.wav"
    if not a.no_voice:
        segs = []
        for s in shots:
            segs.append({"kind": s["type"], "narration": s["text"]})
            if s.get("pause"):
                segs.append({"kind": "pause", "narration": "", "silence": s["pause"]})
        timings = tts.synthesize(segs, "bm_fable", 1.0, wav)
        timings = align.refine(wav, timings)
        (OUT / "timings.json").write_text(json.dumps(timings))
        shutil.copy(wav, OUT / "voice_dry.wav")
        mix_music(wav, "pilot-business", level=0.07, styles=["playful"])
    timings = json.loads((OUT / "timings.json").read_text())
    voiced = [seg for seg in timings["segments"] if seg["kind"] != "pause"]
    for w in timings["words"]:  # word segment index -> shot index
        w["segment"] = [seg["index"] for seg in voiced].index(w["segment"])
    for s, seg in zip(shots, voiced):
        s["start"], s["end"] = seg["start"], seg["end"]
    for i in range(len(shots) - 1):  # each shot runs until the next one starts
        shots[i]["end"] = shots[i + 1]["start"]
    shots[-1]["end"] = timings["duration"]
    cue_times(shots, timings["words"])
    sfx_bank()
    PUB.mkdir(parents=True, exist_ok=True)
    shutil.copy(wav, PUB / "voice.wav")

    bars = json.loads((ROOT / "fixtures" / "twopaths-demo.json").read_text())["bars"]
    # the fund's own daily price for the chart shot (2007 to mid-2009), and where the biggest fall starts and ends
    prices = [{"d": b["date"], "c": b["adj"]} for b in bars if "2007-01-01" <= b["date"] <= "2009-06-30"]
    props = {
        "audioSrc": "pilot/voice.wav", "durationSec": timings["duration"] + 2.5, "isDemo": True,
        "chapterTitle": spec["title"], "shots": shots,
        "series": snap["_series"], "prices": prices, "fall": snap["fund_biggest_fall"], "spendLabel": snap["spender_habit"], "saveLabel": snap["saver_habit"],
        "spendPerMonth": 250, "icon": snap["_icon"], "fundValue": 210569,
        "captions": tts.caption_groups([w for s in shots for w in s["words"]], max_words=7),
    }
    (OUT / "props.json").write_text(json.dumps(props))
    vid = ROOT / "video"
    if a.still:
        for sec in a.still:
            f = int(round(sec * 30))
            subprocess.run(["npx", "remotion", "still", "src/index.ts", "Pilot", str(OUT / f"still-{sec:05.1f}.png"),
                            f"--props={OUT / 'props.json'}", f"--frame={f}", f"--scale={a.scale}", "--log=error"],
                           cwd=vid, check=True)
        return
    raw = OUT / "raw.mp4"
    subprocess.run(["npx", "remotion", "render", "src/index.ts", "Pilot", str(raw), f"--props={OUT / 'props.json'}",
                    "--codec=h264", "--crf=18", "--log=error", "--concurrency=4"], cwd=vid, check=True)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(raw), "-af", "loudnorm=I=-14:TP=-1.5:LRA=11",
                    "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", str(OUT / "pilot.mp4")],
                   check=True)
    raw.unlink()
    print(OUT / "pilot.mp4")


if __name__ == "__main__":
    main()
