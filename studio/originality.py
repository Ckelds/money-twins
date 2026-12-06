"""Originality gate: compare a new video with the channel's last 50 (history/<channel>/archive.json, kept between
runs like the topic rotation). Flags, written to REVIEW.md: narration 5-gram Jaccard over 0.30, a title more than
80 % like an old one, the same first six words as an old hook, and the same structure three videos in a row
(the saver's plan, the period and the shape of the shot list). YouTube judges a channel as a whole; repeated
templates are what this catches early."""
from __future__ import annotations

import datetime as dt
import difflib
import re

from .config import HISTORY_DIR, read_json, write_json

KEEP = 50


def _path(channel: str):
    return HISTORY_DIR / channel / "archive.json"


def _words(text: str) -> list[str]:
    return re.findall(r"[a-z0-9$%']+", text.lower())


def _grams(text: str, n: int = 5) -> set[str]:
    w = _words(text)
    return {" ".join(w[i:i + n]) for i in range(len(w) - n + 1)}


def entry(script: dict, snap: dict) -> dict:
    beats = [b for ch in script["chapters"] for b in ch["beats"]]
    text = " ".join(b["narration"] for b in beats)
    kinds = [b["shot"] for b in beats]
    return {"date": dt.date.today().isoformat(), "title": script["title"], "hook": " ".join(_words(text)[:6]),
            "text": text, "structure": f"{snap.get('_plan', 'steady')}|{snap.get('start_year')}|{len(script['chapters'])} parts|"
                                       f"{kinds[0] if kinds else ''}>{kinds[-1] if kinds else ''}",
            "angle": script.get("outline", {}).get("angle", ""), "gag": script.get("outline", {}).get("running_gag", ""),
            "whatifs": sorted({b["card"] for b in beats if b["card"].startswith("whatif_")}),
            "shots": " ".join(kinds[:10]), "chapters": [c["title"] for c in script["chapters"]]}


def recent(channel: str, n: int = 10) -> list[dict]:
    """The last n videos of the channel, for the writer to vary against."""
    return read_json(_path(channel))["videos"][-n:] if _path(channel).exists() else []


def check(channel: str, script: dict, snap: dict) -> list[str]:
    old = read_json(_path(channel))["videos"][-KEEP:] if _path(channel).exists() else []
    new = entry(script, snap)
    flags = []
    g = _grams(new["text"])
    for o in old:
        og = _grams(o["text"])
        j = len(g & og) / max(1, len(g | og))
        if j > 0.30:
            flags.append(f"narration overlaps {j:.0%} (5-word phrases) with '{o['title']}' ({o['date']})")
        r = difflib.SequenceMatcher(None, new["title"].lower(), o["title"].lower()).ratio()
        if r > 0.80:
            flags.append(f"title is {r:.0%} like '{o['title']}' ({o['date']})")
        if new["hook"] and new["hook"] == o["hook"]:
            flags.append(f"opens with the same six words as '{o['title']}' ({o['date']}): '{new['hook']}'")
        if new["gag"] and o.get("gag") and difflib.SequenceMatcher(None, new["gag"].lower(), o["gag"].lower()).ratio() > 0.7:
            flags.append(f"running gag is like the one in '{o['title']}' ({o['date']})")
        if new["shots"] and new["shots"] == o.get("shots"):
            flags.append(f"opens with the same ten shots as '{o['title']}' ({o['date']})")
    if old and new["whatifs"] and new["whatifs"] == old[-1].get("whatifs"):
        flags.append(f"uses the same what-ifs as the last video: {', '.join(new['whatifs'])}")
    last = [o["structure"] for o in old[-2:]]
    if len(last) == 2 and all(x == new["structure"] for x in last):
        flags.append(f"same structure three videos in a row: {new['structure']}")
    return flags


def archive(channel: str, script: dict, snap: dict) -> None:
    data = read_json(_path(channel)) if _path(channel).exists() else {"videos": []}
    data["videos"] = (data["videos"] + [entry(script, snap)])[-KEEP:]
    write_json(_path(channel), data)
