"""Look at the rendered video before anyone else does: one frame per shot (just after its last cue, when its events
have happened), laid out as contact sheets with the shot number and time, and sent to Claude with the shot list.
Claude flags pictures that do not show what is said, cut-off faces, text over faces, unreadable or clipped text and
anything that looks broken. The result goes into REVIEW.md; high issues mark the job "needs_attention"."""
from __future__ import annotations

import subprocess
from pathlib import Path

from . import llm

COLS, ROWS = 3, 3
SCHEMA = {"type": "object", "properties": {"issues": {"type": "array", "items": {"type": "object", "properties": {
    "shot": {"type": "integer"}, "severity": {"type": "string", "enum": ["high", "low"]}, "problem": {"type": "string"}},
    "required": ["shot", "severity", "problem"], "additionalProperties": False}}}, "required": ["issues"], "additionalProperties": False}

SYSTEM = """You check the pictures of a finished animated explainer video (16:9, paper-and-ink cartoon style: twin brothers Max in blue with glasses and Sam in yellow with curly hair; charts, jars and number cards for an index fund). You get contact sheets with one frame per shot (labelled #shot and time) and the shot list with each shot's narration. Flag concrete problems a viewer would notice:
HIGH: the picture shows something different from what the narration says at that moment; a face or a number cut off by the frame edge or covered by a card, sticker or subtitle; text clipped or unreadable; a drawing that looks broken (parts detached, wrong layering, empty frame, edge of a background visible); a character celebrating someone else's loss.
LOW: weak composition, too much empty space, the same picture as a recent shot, small layout slips.
One issue per problem, with the shot number. Do not flag the DEMO label, the style itself, or things that are fine. If everything looks right, return no issues."""


def frame_times(props: dict) -> list[tuple[int, float]]:
    out = []
    for k, s in enumerate(props["shots"]):
        cues = sorted(s.get("cueAt", {}).values())
        t = (cues[-1] + 0.7) if cues else (s["start"] + s["end"]) / 2
        # the next shot starts coming in 0.25 s before its words: stay clear of that
        out.append((k, max(s["start"] + 0.3, min(t, s["end"] - 0.45))))
    return out


def sheets(video: Path, props: dict, folder: Path) -> list[Path]:
    """Contact sheets made with ffmpeg alone: each frame labelled with its shot number and time, tiled 3x3."""
    folder.mkdir(parents=True, exist_ok=True)
    frames = []
    for k, t in frame_times(props):
        f = folder / f"shot{k:03d}.jpg"
        label = f"drawtext=text='#{k}  {t:.1f}s':x=8:y=8:fontsize=24:fontcolor=white:box=1:boxcolor=black@0.8"
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-ss", f"{t:.2f}", "-i", str(video), "-frames:v", "1",
                        "-vf", f"scale=640:-1,{label}", "-q:v", "4", str(f)], check=True)
        frames.append(f)
    out, per = [], COLS * ROWS
    for n in range(0, len(frames), per):
        group = frames[n:n + per]
        args = [a for f in group for a in ("-i", str(f))]
        while len(args) // 2 < per:  # fill the last sheet with the last frame, so the grid stays the same
            args += ["-i", str(group[-1])]
        p = folder / f"sheet{n // per:02d}.jpg"
        inputs = "".join(f"[{i}:v]" for i in range(per))
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", *args, "-filter_complex",
                        f"{inputs}xstack=inputs={per}:layout=" + "|".join(f"{(i % COLS) * 640}_{(i // COLS) * 360}" for i in range(per)),
                        "-frames:v", "1", "-q:v", "4", str(p)], check=True)
        out.append(p)
    for f in frames:
        f.unlink()
    return out


def review(video: Path, props: dict, job_dir: Path, cfg: dict) -> list[dict]:
    pics = sheets(video, props, job_dir / "frames")
    lines = []
    for k, s in enumerate(props["shots"]):
        words = " ".join(w["text"] for w in s.get("words", []))
        who = s.get("place", "")
        lines.append(f"#{k} {s['start']:.1f}-{s['end']:.1f}s {s['type']} ({who}, age {s.get('age')}, sticker '{s.get('sticker', '')}', "
                     f"prop {s.get('prop', 'none')}, guest {s.get('guest', 'none')}): {words}")
    issues = []
    for n in range(0, len(pics), 4):  # a few sheets per call keeps each call small
        batch = pics[n:n + 4]
        first = n * COLS * ROWS
        last = min(len(lines), (n + len(batch)) * COLS * ROWS)
        r = llm.structured(system=SYSTEM, prompt="SHOTS:\n" + "\n".join(lines[first:last]) + "\n\nCheck these sheets now.",
                           schema=SCHEMA, model=cfg["llm"]["critic_model"], backend=cfg["llm"]["backend"], effort="medium",
                           images=batch)
        issues += r["issues"]
    return issues
