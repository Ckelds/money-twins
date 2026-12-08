"""One pipeline run: data -> script -> checks -> voice -> render -> QC -> review queue."""
from __future__ import annotations

import datetime as dt
import importlib
import traceback

from . import render as rd
from . import tts
from .config import OUT_DIR, read_json, write_json
from .llm import LLMError

FORMATS = {"two-paths": "twopaths", "twins-long": "twinslong", "twins-short": "twinsshort"}  # config "format" -> module in studio/


def get_format(name: str):
    if name not in FORMATS:
        raise SystemExit(f"Unknown format {name}")
    return importlib.import_module(f".{FORMATS[name]}", __package__)


def get_provider(name: str):
    if name == "fixture":
        return None
    if name == "eodhd":
        from .eodhd import EODHD
        return EODHD()
    raise SystemExit(f"Unknown data provider: {name}")


def recent_titles(channel_id: str, limit: int = 20) -> list[str]:
    titles = []
    for status in sorted(OUT_DIR.glob(f"*_{channel_id}/status.json"))[-limit:]:
        meta = status.parent / "metadata.json"
        if meta.exists():
            titles.append(read_json(meta)["title"])
    return titles


def run(channel_cfg: dict, provider_name: str | None = None, render_video: bool = True) -> str:
    cid = channel_cfg["id"]
    fmt = get_format(channel_cfg["format"])
    provider = get_provider(provider_name or channel_cfg["data"]["provider"])
    print("1/6 fetching data ...")
    snapshot = fmt.snapshot(provider, channel_cfg)
    job_id = f"{snapshot['session_date']}_{dt.datetime.now().strftime('%H%M%S')}_{cid}"
    job_dir = OUT_DIR / job_id
    write_json(job_dir / "data.json", snapshot)
    status = {"job_id": job_id, "channel": cid, "state": "running", "attempts": [],
              "created_at": dt.datetime.now().isoformat(timespec="seconds")}

    def save_status(state: str, **extra):
        status.update(state=state, **extra)
        write_json(job_dir / "status.json", status)

    save_status("running")
    try:
        from . import originality
        if not snapshot.get("is_demo") and getattr(fmt, "ORIGINALITY_GATE", False):
            same = originality.repeated_setup(cid, snapshot)
            if same:  # nothing a rewrite can fix: skip this topic (the next run takes the next planned one)
                save_status("failed", error=f"Originality: {same}")
                return job_id
        history = recent_titles(cid)
        feedback: list[str] = []
        script = timings = None
        target = tuple(channel_cfg["target_seconds"])
        for attempt in range(1, channel_cfg["llm"]["max_attempts"] + 1):
            print(f"2/6 writing script (attempt {attempt}) ...")
            draft = fmt.write_script(snapshot, channel_cfg, history, feedback or None)
            problems = fmt.check_script(draft, snapshot, channel_cfg)
            critic = {"verdict": "skipped", "issues": []}
            if not problems:
                print("3/6 critic review ...")
                critic = fmt.critic_review(snapshot, draft, channel_cfg)
                problems = [f"Editor: {i['problem']}" for i in critic["issues"] if i["severity"] == "high"]
                same = originality.repeated_insight(cid, draft) if getattr(fmt, "ORIGINALITY_GATE", False) else None
                if same:
                    problems.append(same)
            if not problems:
                print("4/6 voice-over ...")
                timings = tts.synthesize(draft["segments"], channel_cfg["voice"]["voice"],
                                         channel_cfg["voice"]["speed"], job_dir / "voice.wav",
                                         gap=channel_cfg["voice"].get("gap"),
                                         pronounce={p["name"]: p["say"] for p in draft.get("outline", {}).get("pronounce", [])},
                                         voices=channel_cfg["voice"].get("characters"),
                                         paragraphs=channel_cfg["voice"].get("paragraphs", False))
                if hasattr(fmt, "check_holds"):  # quality gate: nothing holds too long with nothing new on screen
                    problems = fmt.check_holds(draft, timings)
                if timings["duration"] > target[1] + 2:
                    over = timings["duration"] - target[1]
                    problems = problems + [f"Spoken length is {timings['duration']:.0f}s; cut about {int(over * 2.4) + 5} words "
                                f"to get under {target[1]}s"]
            status["attempts"].append({"attempt": attempt, "problems": problems, "critic": critic})
            write_json(job_dir / f"script.attempt{attempt}.json", draft)
            if not problems:
                script = draft
                break
            print("   rejected:", *problems, sep="\n   - ")
            feedback = problems
        if script is None:
            save_status("failed", error="Script did not pass checks within max_attempts")
            return job_id

        write_json(job_dir / "script.json", script)
        # flags repeats against the channel's last 50 videos (REVIEW.md)
        status["originality"] = originality.check(cid, script, snapshot)
        if not snapshot.get("is_demo"):
            fmt.archive_script(snapshot, script)
            originality.archive(cid, script, snapshot)
        try:  # measured word times for captions; the estimate stays if this fails
            from . import align
            timings = align.refine(job_dir / "voice.wav", timings)
            outline = script.get("outline", {})
            names = ["Max", "Sam", *(c["name"] for c in outline.get("cast", [])), *(p["name"] for p in outline.get("pronounce", []))]
            status["names"] = align.name_check(timings, script["segments"], [n for n in names if n != "Mom"])
        except Exception as e:
            print(f"  ! Whisper word timing failed ({type(e).__name__}: {e}); using estimated timings")
        write_json(job_dir / "timings.json", timings)
        metadata = {"title": script["title"][:100],
                    "description": fmt.build_description(script, snapshot, channel_cfg, timings),
                    "tags": script["tags"][:15], "is_demo": bool(snapshot.get("is_demo"))}
        write_json(job_dir / "metadata.json", metadata)
        if getattr(fmt, "ENVELOPE", False):  # mouths follow the voice, measured before the music goes in
            timings["envelope"] = fmt.envelope(job_dir / "voice.wav")
            write_json(job_dir / "timings.json", timings)
        if hasattr(fmt, "mix_music"):  # the format's own bed (long videos: royalty-free tracks by chapter mood)
            fmt.mix_music(job_dir / "voice.wav", script, timings, channel_cfg)
        else:
            mix_music(job_dir / "voice.wav", job_id, styles=channel_cfg.get("music_styles"))
        if not render_video:
            write_review_sheet(job_dir, script, metadata, status, fmt.CHECKLIST, getattr(fmt, "review_lines", None))
            save_status("script_ready")
            return job_id
        print("5/6 rendering video ...")
        if getattr(fmt, "SFX", False):
            from . import sfx
            sfx.write(job_dir / "sfx")
        props = fmt.build_props(job_id, snapshot, script, timings, channel_cfg)
        if props.get("captions") and not getattr(fmt, "LOOPS", False):  # the subtitles as a file for YouTube Studio too
            from .tts import srt
            (job_dir / "captions.srt").write_text(srt(props["captions"]))
        video = rd.render(job_dir, props, job_id, fmt.COMPOSITION)
        if getattr(fmt, "THUMBNAIL", None):
            rd.still(job_dir, props, fmt.THUMBNAIL, job_dir / "thumbnail.png")
            for comp, name in getattr(fmt, "EXTRA_THUMBNAILS", {}).items():
                rd.still(job_dir, props, comp, job_dir / name)
        print("6/6 quality checks ...")
        qc_problems = rd.qc(video, job_dir, target, getattr(fmt, "SIZE", (1080, 1920)))
        status["qc"] = qc_problems
        if getattr(fmt, "VISUAL_CHECK", False):  # Claude looks at frames of every shot before anyone else does
            try:
                from . import visualcheck
                status["visual"] = visualcheck.review(video, props, job_dir, channel_cfg)
                if any(i["severity"] == "high" for i in status["visual"]):
                    qc_problems = qc_problems + [f"Visual check: {sum(i['severity'] == 'high' for i in status['visual'])} high issues (see REVIEW.md)"]
            except Exception as e:  # the check helps; it must not lose a finished video
                status["visual_error"] = f"{type(e).__name__}: {e}"[:400]
        write_review_sheet(job_dir, script, metadata, status, fmt.CHECKLIST, getattr(fmt, "review_lines", None))
        save_status("needs_attention" if qc_problems else "ready_for_review")
    except (LLMError, Exception) as e:  # keep the job folder for debugging
        save_status("failed", error=f"{type(e).__name__}: {e}", trace=traceback.format_exc()[-3000:])
        raise
    return job_id


def mix_music(voice_wav, seed: str, level: float = 0.09, styles: list[str] | None = None) -> None:
    """Lay a quiet music bed (made in code, studio/music.py) under the narration, after word timing."""
    import numpy as np
    import soundfile as sf
    from . import music
    voice, sr = sf.read(str(voice_wav))
    if voice.ndim == 1:
        voice = np.stack([voice, voice], axis=1)
    bed = music.synthesize(len(voice) / sr, seed, energy=0.55, styles=styles)
    if sr != music.SR:  # Kokoro writes 24 kHz; resample the bed by linear interpolation
        x = np.linspace(0, len(bed) - 1, len(voice))
        bed = np.stack([np.interp(x, np.arange(len(bed)), bed[:, ch]) for ch in range(2)], axis=1)
    n = min(len(voice), len(bed))
    out = voice.copy()
    out[:n] += bed[:n] * level
    sf.write(str(voice_wav), out / max(1.0, np.abs(out).max()), sr)


def write_review_sheet(job_dir, script, metadata, status, checklist, review_lines=None) -> None:
    lines = [f"# Review: {metadata['title']}", ""]
    if metadata["is_demo"]:
        lines += ["> **DEMO DATA. Do not publish.**", ""]
    lines += ["## Checklist before approving", *checklist, "", "## Narration", ""]
    if review_lines:
        lines += review_lines(script)
    else:
        lines += [f"**{s['kind']}** (age {s.get('age', '')}; {s.get('saver_scene', '')}/{s.get('spender_scene', '')}): "
                  f"{s['narration']}" for s in script["segments"]]
    lines += ["", "## Automated checks", ""]
    for a in status["attempts"]:
        lines.append(f"- Attempt {a['attempt']}: {'passed' if not a['problems'] else '; '.join(a['problems'])}")
        for issue in a["critic"].get("issues", []):
            lines.append(f"  - editor ({issue['severity']}): {issue['problem']}")
    if status.get("originality") is not None:
        lines += ["", "## Originality (against the channel's last 50 videos)", ""]
        lines += [f"- {f}" for f in status["originality"]] or ["- no repeats found"]
    if status.get("names") is not None:
        lines += ["", "## Names (Whisper heard them as written?)", ""]
        lines += [f"- {n}" for n in status["names"]] or ["- all names heard as written"]
    if status.get("visual") is not None:
        lines += ["", "## Visual check (frames after each event of every shot, in frames/)", ""]
        lines += [f"- shot {i['shot']} ({i['severity']}): {i['problem']}" for i in status["visual"]] or ["- no problems found"]
    if status.get("visual_error"):
        lines.append(f"- visual check could not run: {status['visual_error']}")
    lines += [f"- Video QC: {'passed' if not status.get('qc') else '; '.join(status['qc'])}", "",
              "## Description", "", "```", metadata["description"], "```", "", "## Tags", "", ", ".join(metadata["tags"])]
    (job_dir / "REVIEW.md").write_text("\n".join(lines) + "\n")
