"""Look at the rendered video before anyone else does: frames of every shot (1 s after each cue, when its events
have happened), laid out as contact sheets with the shot number and time, and sent to Claude with the shot list.
Claude flags pictures that do not show what is said, cut-off faces, text over faces, unreadable or clipped text and
anything that looks broken. The result goes into REVIEW.md; high issues mark the job "needs_attention"."""
from __future__ import annotations

import subprocess
import json
import re
from pathlib import Path

from . import llm

COLS, ROWS = 3, 3
SCHEMA = {"type": "object", "properties": {"issues": {"type": "array", "items": {"type": "object", "properties": {
    "shot": {"type": "integer"}, "severity": {"type": "string", "enum": ["high", "low"]}, "problem": {"type": "string"}},
    "required": ["shot", "severity", "problem"], "additionalProperties": False}}}, "required": ["issues"], "additionalProperties": False}

SYSTEM = """You check the pictures of a finished animated explainer video (16:9, paper-and-ink cartoon style: twin brothers Max in blue with glasses and Sam in yellow with curly hair; charts, jars and number cards for an index fund). You get contact sheets with one to three frames per shot (labelled #shot and time; a shot's frames come 1 s after each of its events) and the shot list with each shot's narration. Flag concrete problems a viewer would notice:
HIGH: the picture shows something different from what the narration says at that moment; a face or a number cut off by the frame edge or covered by a card, sticker or subtitle; text clipped or unreadable; a drawing that looks broken (parts detached, wrong layering, empty frame, edge of a background visible); a character celebrating someone else's loss.
LOW: weak composition, too much empty space, the same picture as a recent shot, small layout slips.
Things that are by design, not problems: the twins age over the story (Sam grows a beard as the years pass, hair greys, laugh lines); the chapter tag at the top left slides in and out at a chapter's start, so it may be caught half off screen; subtitles at the bottom may overlap the characters' feet or legs (not faces).
One issue per problem, with the shot number. Do not flag the DEMO label, the style itself, or things that are fine. If everything looks right, return no issues."""


def frame_times(props: dict) -> list[tuple[int, float]]:
    """Frames per shot: 1 s after each cue (its event has happened, counters have landed), at least 1.5 s apart, at
    most 3 per shot; a shot without cues gets its middle."""
    out = []
    for k, s in enumerate(props["shots"]):
        cues = sorted(s.get("cueAt", {}).values())
        want = [c + 1.0 for c in cues] or [(s["start"] + s["end"]) / 2]
        picked: list[float] = []
        for t in reversed(want):  # the last cue first: the shot's final state matters most
            # the next shot starts coming in 0.25 s before its words: stay clear of that
            t = max(s["start"] + 0.3, min(t, s["end"] - 0.45))
            if all(abs(t - x) >= 1.5 for x in picked) and len(picked) < 3:
                picked.append(t)
        out += [(k, t) for t in sorted(picked)]
    return out


def sheets(video: Path, props: dict, folder: Path) -> list[tuple[Path, list[int]]]:
    """Contact sheets made with ffmpeg alone: each frame labelled with its shot number and time, tiled 3x3. Returns
    each sheet with the shots on it."""
    folder.mkdir(parents=True, exist_ok=True)
    frames, shots_of = [], []
    for n, (k, t) in enumerate(frame_times(props)):
        shots_of.append(k)
        f = folder / f"frame{n:04d}.jpg"
        label = f"drawtext=text='#{k}  {t:.1f}s':x=w-tw-8:y=8:fontsize=24:fontcolor=white:box=1:boxcolor=black@0.8"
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
        out.append((p, sorted(set(shots_of[n:n + per]))))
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
        batch = [p for p, _ in pics[n:n + 4]]
        shown = sorted({k for _, ks in pics[n:n + 4] for k in ks})
        r = llm.structured(system=SYSTEM, prompt="SHOTS:\n" + "\n".join(lines[k] for k in shown) + "\n\nCheck these sheets now.",
                           schema=SCHEMA, model=cfg["llm"]["critic_model"], backend=cfg["llm"]["backend"], effort="medium",
                           images=batch)
        issues += r["issues"]
    return issues + _story_sound_meta(video, lines, job_dir, cfg)


WHOLE = """You are the last reviewer of a finished animated explainer video about twin brothers and an index fund, before
the owner sees it. This one review covers what the picture check cannot: the STORY (one question asked at the start and
answered by the end; a turn and a decisive moment, not a list of events; no line that adds nothing; no summary at the
end), the SOUND (stretches of dead air the measurement lists, a line that would sound odd read aloud) and the METADATA
(title and description match the video, say the prices are assumptions, give no advice and no final number in the
title). The chapter times in the description are where each chapter's first shot starts, measured from the voice:
a chapter title may name a moment further into the chapter, which is fine. Use shot -1 for the whole video. HIGH only for something the owner would have to fix before approving; LOW for
the rest. If it is fine, return no issues."""


def _dead_air(video: Path, min_gap: float = 1.2) -> list[str]:
    """Silences in the finished soundtrack (voice + music + effects) longer than min_gap seconds."""
    r = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(video), "-af", f"silencedetect=noise=-45dB:d={min_gap}",
                        "-f", "null", "-"], capture_output=True, text=True)
    starts = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", r.stderr)]
    ends = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", r.stderr)]
    return [f"{a:.1f}-{b:.1f}s" for a, b in zip(starts, ends)]


def _story_sound_meta(video: Path, lines: list[str], job_dir: Path, cfg: dict) -> list[dict]:
    """The one combined review of story, sound and metadata (owner's decision: one review, not three)."""
    meta = json.loads((job_dir / "metadata.json").read_text()) if (job_dir / "metadata.json").exists() else {}
    quiet = _dead_air(video)
    prompt = (f"TITLE: {meta.get('title', '')}\n\nDESCRIPTION:\n{meta.get('description', '')}\n\n"
              f"DEAD AIR (silence over 1.2 s in the final mix): {', '.join(quiet) or 'none'}\n\nSHOTS:\n" + "\n".join(lines))
    r = llm.structured(system=WHOLE, prompt=prompt, schema=SCHEMA, model=cfg["llm"]["critic_model"],
                       backend=cfg["llm"]["backend"], effort="medium")
    return r["issues"]
