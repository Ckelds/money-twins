"""Originality gate: compare a new video with the channel's last 50 (history/<channel>/archive.json, kept between
runs like the topic rotation). Flags, written to REVIEW.md: narration 5-gram Jaccard over 0.30, a title more than
80 % like an old one, the same first six words as an old hook, and the same structure three videos in a row
(the saver's plan, the period and the shape of the shot list). YouTube judges a channel as a whole; repeated
templates are what this catches early.

Blocking (owner's audit, 8 Dec 2026), not only flags: the same market fall with the same saver's plan as one of the
last 3 videos stops the job before any writing (`repeated_setup`), and the same kind of insight as the last 2 videos
sends the script back to the writer (`repeated_insight`)."""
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


def crash(snap: dict) -> str:
    f = snap.get("fund_biggest_fall")
    return f"{f['from'][:4]}-{f['to'][:4]}" if f else "none"


def setup(snap: dict) -> str:
    """The story's skeleton before any writing: its biggest fall, the saver's plan and the story engine."""
    engine = "switch" if snap.get("spender_switch") else "bet" if snap.get("spender_payback") else "habit"
    return f"fall {crash(snap)} | plan {snap.get('_plan', 'steady')} | {engine}"


INSIGHT_KINDS = [  # (kind, words that mark it), first match wins
    ("back to even before the old high", r"\beven\b.*\b(high|peak)\b|\b(high|peak)\b.*\beven\b"),
    ("the bottom bought more", r"\bbottom\b.*\b(bought|buys|more shares|times as much)\b|\bcheap(er)?\b.*\bbought\b"),
    ("a what-if difference", r"\b(if he had|had he|what if|would have)\b"),
    ("the habit's total", r"\b(spent|cost him|went on)\b"),
    ("the payback or switch", r"\b(raise|paid back|pays back|switch(ed)?|changed his mind)\b"),
]


def insight_kind(text: str) -> str:
    t = text.lower()
    return next((k for k, pat in INSIGHT_KINDS if re.search(pat, t)), "other")


def repeated_setup(channel: str, snap: dict) -> str | None:
    old = read_json(_path(channel))["videos"][-3:] if _path(channel).exists() else []
    mine = setup(snap)
    hit = next((o for o in old if o.get("setup") == mine), None)
    return f"same fall, plan and story engine as '{hit['title']}' ({hit['date']}): {mine}" if hit else None


def repeated_insight(channel: str, script: dict) -> str | None:
    old = read_json(_path(channel))["videos"][-2:] if _path(channel).exists() else []
    kind = insight_kind(script.get("outline", {}).get("spine", {}).get("insight", ""))
    if kind != "other" and old and all(o.get("insight_kind") == kind for o in old):
        return (f"The insight is again '{kind}', as in the last {len(old)} videos; build the story on a different fact "
                f"from DATA (another what-if, the best or worst year, the payback, the months, the habit's count)")
    return None


def entry(script: dict, snap: dict) -> dict:
    beats = [b for ch in script["chapters"] for b in ch["beats"]]
    text = " ".join(b["narration"] for b in beats)
    kinds = [b["shot"] for b in beats]
    return {"date": dt.date.today().isoformat(), "title": script["title"], "hook": " ".join(_words(text)[:6]),
            "text": text, "structure": f"{snap.get('_plan', 'steady')}|{snap.get('start_year')}|{len(script['chapters'])} parts|"
                                       f"{kinds[0] if kinds else ''}>{kinds[-1] if kinds else ''}",
            "angle": script.get("outline", {}).get("angle", ""), "gag": script.get("outline", {}).get("running_gag", ""),
            "whatifs": sorted({b["card"] for b in beats if b["card"].startswith("whatif_")}),
            "shots": " ".join(kinds[:10]), "chapters": [c["title"] for c in script["chapters"]],
            "setup": setup(snap), "insight_kind": insight_kind(script.get("outline", {}).get("spine", {}).get("insight", ""))}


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
