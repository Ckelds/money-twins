"""Command line.

  python -m studio run two-paths [--demo] [--no-render] [--upload-private [--publish-in-hours 24]] [--topic coffee]
  python -m studio queue
  python -m studio approve <job_id> [--publish-at 2026-12-03T14:00:00Z]
  python -m studio reject <job_id> --reason "..."
  python -m studio auth youtube
"""
from __future__ import annotations

import argparse
import datetime as dt
import os
import sys

from .config import OUT_DIR, load_channel, read_json, write_json


def _status(job_id: str):
    path = OUT_DIR / job_id / "status.json"
    if not path.exists():
        sys.exit(f"No job {job_id}")
    return path, read_json(path)


def cmd_run(a):
    from . import pipeline

    cfg = load_channel(a.channel)
    if a.topic:
        cfg["data"]["topic"] = a.topic
    job_id = pipeline.run(cfg, "fixture" if a.demo else None, render_video=not a.no_render)
    if job_id is None:
        return
    path, st = _status(job_id)
    print(f"\njob {job_id}: {st['state']}")
    print(f"review sheet: {OUT_DIR / job_id / 'REVIEW.md'}")
    # private for review; a job with findings is uploaded too (REVIEW.md lists them), but never with a publish time
    # a scheduled run skips a job that failed the review instead of filling a slot (3-month test rule)
    manual = os.environ.get("GITHUB_EVENT_NAME") != "schedule"
    reviewable = st["state"] == "ready_for_review" or (st["state"] == "needs_attention" and manual and not a.publish_in_hours)
    if reviewable and (a.upload_private or cfg["youtube"].get("auto_upload_private")):
        if read_json(OUT_DIR / job_id / "metadata.json")["is_demo"]:
            print("demo job: not uploading")
        else:
            publish_at = None
            if a.publish_in_hours:  # private now, YouTube publishes it later unless the owner stops it in Studio
                publish_at = (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=a.publish_in_hours)).strftime("%Y-%m-%dT%H:%M:00Z")
            _upload_youtube(job_id, cfg, privacy="private", publish_at=publish_at)
    if st["state"] == "failed":
        sys.exit(1)


def _upload_youtube(job_id: str, cfg: dict, privacy: str, publish_at: str | None = None):
    from . import youtube

    path, st = _status(job_id)
    meta = read_json(OUT_DIR / job_id / "metadata.json")
    vid = youtube.upload(OUT_DIR / job_id / "final.mp4", meta, cfg["youtube"], privacy, publish_at)
    st.setdefault("youtube", {}).update(video_id=vid, privacy=privacy, publish_at=publish_at)
    thumb = OUT_DIR / job_id / "thumbnail.png"
    if thumb.exists():
        try:
            youtube.set_thumbnail(vid, thumb)
        except Exception as e:  # e.g. the channel is not phone-verified yet; the video stays uploaded
            print(f"  ! thumbnail not set ({type(e).__name__}: {e})")
    st["state"] = "scheduled" if publish_at else "uploaded_private" if privacy == "private" else "published"
    write_json(path, st)
    print(f"YouTube: https://youtu.be/{vid} ({st['state']})")


def cmd_queue(a):
    jobs = sorted(OUT_DIR.glob("*/status.json"))
    if not jobs:
        print("queue is empty")
    for p in jobs:
        st = read_json(p)
        meta_p = p.parent / "metadata.json"
        title = read_json(meta_p)["title"] if meta_p.exists() else ""
        print(f"{st['job_id']:45} {st['state']:18} {title}")


def cmd_approve(a):
    path, st = _status(a.job_id)
    cfg = load_channel(st["channel"])
    meta = read_json(OUT_DIR / a.job_id / "metadata.json")
    if meta["is_demo"]:
        sys.exit("Refusing to publish a DEMO-data video.")
    if st["state"] not in ("ready_for_review", "uploaded_private", "needs_attention"):
        sys.exit(f"Job is {st['state']}; nothing to approve")
    st["approved_at"] = dt.datetime.now().isoformat(timespec="seconds")
    write_json(path, st)
    vid = st.get("youtube", {}).get("video_id")
    if vid:
        from . import youtube
        youtube.set_visibility(vid, "public", a.publish_at)
        st["state"] = "published"
        st["youtube"].update(privacy="public", publish_at=a.publish_at)
        write_json(path, st)
        print(f"YouTube: https://youtu.be/{vid} is now {'scheduled' if a.publish_at else 'public'}")
    else:
        _upload_youtube(a.job_id, cfg, "public", a.publish_at)


def cmd_reject(a):
    path, st = _status(a.job_id)
    st.update(state="rejected", reject_reason=a.reason)
    write_json(path, st)
    print("rejected")


def cmd_auth(a):
    if a.service == "youtube":
        from . import youtube
        youtube.authorize()


def main(argv=None):
    p = argparse.ArgumentParser(prog="studio")
    sub = p.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("run", help="produce one video")
    r.add_argument("channel")
    r.add_argument("--demo", action="store_true", help="use fictional fixture data (watermarked)")
    r.add_argument("--no-render", action="store_true", help="stop after script + voice")
    r.add_argument("--topic", help="scenario id from config/scenarios.json, e.g. coffee")
    r.add_argument("--upload-private", action="store_true", help="upload to YouTube as private for review")
    r.add_argument("--publish-in-hours", type=float, help="with --upload-private: schedule it to go public after N hours")
    r.set_defaults(fn=cmd_run)
    sub.add_parser("queue", help="list jobs").set_defaults(fn=cmd_queue)
    ap = sub.add_parser("approve", help="publish a reviewed job")
    ap.add_argument("job_id")
    ap.add_argument("--publish-at", help="RFC3339 UTC time to schedule, e.g. 2026-12-03T14:00:00Z")
    ap.set_defaults(fn=cmd_approve)
    rj = sub.add_parser("reject")
    rj.add_argument("job_id")
    rj.add_argument("--reason", required=True)
    rj.set_defaults(fn=cmd_reject)
    au = sub.add_parser("auth")
    au.add_argument("service", choices=["youtube"])
    au.set_defaults(fn=cmd_auth)
    a = p.parse_args(argv)
    a.fn(a)


if __name__ == "__main__":
    main()
