"""Format "twins-short": the daily Money Twins Short (9:16, 60-90 s) in the same style as the long videos.

One story with a beginning, a turn and the answer: the same data and facts as a long video (studio/twinslong.py), the
same shot library, cues, camera, sound effects, twins and family, the same checks and critic. Composition
`TwinsShort` (video/src/TwinsShort.tsx) shows the long-video picture in the middle of a vertical frame, the topic
on top and big word-by-word captions below. The owner's rules for every Short: it resolves what it sets up (the
payoff in the voice-over and on screen), runs 60-90 s, and loops seamlessly (the last line leads back into the
first; no fade, no end card).
"""
from __future__ import annotations

import json
import re

from . import llm
from . import twinslong as tl
from .tts import caption_groups

COMPOSITION = "TwinsShort"
THUMBNAIL = None  # YouTube picks a frame for Shorts
SIZE = (1080, 1920)
SFX = True
ENVELOPE = True
VISUAL_CHECK = False  # the contact sheets are laid out for 16:9
WPM = 125  # am_michael at 0.92 with short gaps
envelope = tl.envelope
snapshot = tl.snapshot
archive_script = tl.archive_script

SHORT_SHOTS = [k for k in tl.SHOTS if k not in ("calendar",)]

SCHEMA_EXTRA = {
    "title": {"type": "string", "description": "YouTube title, max 70 characters: the bet in plain words, no final number"},
    "top_text": {"type": "string", "description": "2-5 words on screen for the whole Short: the topic as a question (e.g. 'BUSINESS CLASS OR THE FUND?')"},
    "description": {"type": "string", "description": "2-3 plain sentences: the result, and that the prices are assumptions"},
    "tags": {"type": "array", "items": {"type": "string"}},
    "running_gag": {"type": "string"},
    "angle": {"type": "string", "description": "the specific question or surprise of this Short, in one sentence, from its period and the saver's plan"},
    "sign_spender": {"type": "string", "description": "max 14 characters"},
    "sign_saver": {"type": "string", "description": "max 14 characters"},
    "mood": {"type": "string", "enum": ["light", "warm", "tense"]},
    "pronounce": tl.OUTLINE_SCHEMA["properties"]["pronounce"],
}

SYSTEM = tl.BASE + """

THIS IS A SHORT (vertical, 60-90 seconds, about 130-180 words), not the long video. One story, start to finish:
- First line: the bet and what is at stake, in a way that makes a viewer stop scrolling (a question or a surprising contrast). No greeting.
- Middle: the turn from DATA that makes it a story (the fall and whether the saver keeps going, or a what-if), with one life moment of the twins and one joke that works with sound only.
- End: the ANSWER, always: the saver's fund value at 45 against what the spender spent (a reveal or bignumber shot with the fund_value card), said in the voice-over and shown on screen. Never end on a question.
- Loop: the last line must lead straight back into the first one, so the Short replays seamlessly (e.g. the last line sets up the first line's question again, or ends on the same image the first shot shows). No sign-off, no "subscribe", no "see you".
- Prices of the twins' choices are assumptions ("say", "let's assume").

Write it in two steps, like the long video: draft (the whole spoken text), then beats (the shot list).
""" + tl.CHAPTER_SYSTEM.split("YOUR JOB NOW: write one chapter of the planned video, in two steps.", 1)[1]


def _schema(snap: dict) -> dict:
    base = tl._beat_schema(list(snap["_cards"]))
    base["properties"]["beats"]["items"]["properties"]["shot"]["enum"] = SHORT_SHOTS
    base["properties"].update(SCHEMA_EXTRA)
    base["required"] = [*base["required"], *SCHEMA_EXTRA]
    return base


def _outline_from(out: dict) -> dict:
    words = sum(len(b["narration"].split()) for b in out["beats"])
    return {"title": out["title"], "thumbnail_text": out["top_text"], "minutes": 1, "why_this_length": "a Short",
            "running_gag": out["running_gag"], "angle": out["angle"], "life": "", "spine": {}, "cast": [], "pronounce": out.get("pronounce", []), "sign_spender": out["sign_spender"],
            "sign_saver": out["sign_saver"], "description": out["description"], "tags": out["tags"],
            "chapters": [{"kind": "ending", "title": out["title"], "age_from": 25, "age_to": 45, "words": words,
                          "plan": "the whole Short", "opening_hook": "", "ends_with": "", "mood": out["mood"]}]}


def write_script(snap: dict, cfg: dict, history_titles: list[str], feedback: list[str] | None = None) -> dict:
    fb = ("\nYOUR PREVIOUS VERSION WAS REJECTED. Fix these problems and keep what worked:\n- " + "\n- ".join(feedback)
          + "\n") if feedback else ""
    from .originality import recent
    past = recent(cfg["id"], 12)
    shown = "\n".join(f"- {v['title']} | angle: {v.get('angle', '')} | opens: {v.get('hook', '')} | gag: {v.get('gag', '')}"
                      for v in past) or "\n".join(f"- {t}" for t in history_titles[-15:]) or "- (none yet)"
    prompt = (f"DATA (JSON):\n{json.dumps(tl.llm_view(snap), indent=1)}\n\nRECENT SHORTS (vary the angle, the opening "
              f"and the joke against them):\n{shown}\n{fb}\nWrite the Short now.")
    system = SYSTEM.replace("{shots}", tl._shot_menu()).format(**tl._names(snap, cfg))
    out = llm.structured(system=system, prompt=prompt, schema=_schema(snap), model=cfg["llm"]["writer_model"],
                         backend=cfg["llm"]["backend"], effort="high")
    outline = _outline_from(out)
    chapter = {"title": out["title"], "kind": "ending", "draft": out["draft"], "beats": out["beats"]}
    return tl._assemble(outline, [chapter])


def check_script(script: dict, snap: dict, cfg: dict) -> list[str]:
    beats = script["chapters"][0]["beats"]
    words = sum(len(b["narration"].split()) for b in beats)
    out = []
    if not 120 <= words <= 200:
        out.append(f"The Short is {words} words; write 130-180 (60-90 seconds)")
    final = snap[f"{snap['saver']}_fund_value"]
    last = beats[-3:]
    if not any(b["shot"] in ("reveal", "bignumber") and (b["shot"] == "reveal" or b["card"] == "fund_value") for b in last):
        out.append("The Short must end with the answer: a reveal shot, or a bignumber with the fund_value card, in the last 3 shots")
    if final not in " ".join(b["narration"] for b in last):
        out.append(f"Say the answer, {final}, in the last shots")
    if beats[-1]["narration"].rstrip().endswith("?"):
        out.append("Do not end on a question: end on the answer, leading back into the first line")
    if re.search(r"\b(subscribe|see you|thanks for watching|follow)\b", beats[-1]["narration"], re.I):
        out.append("No sign-off at the end; the last line leads back into the first so the Short loops")
    if len(script["title"]) > 75 or final in script["title"] + script["thumbnail_text"]:
        out.append("The title must be at most 70 characters and must not give the final value")
    probs = tl._check_chapter(script["chapters"][0], {**script["outline"]["chapters"][0], "_cast": []}, snap)
    probs = [p for p in probs if "chapter is" not in p and "money amounts and percentages" not in p]  # Short rules above
    texts = [b["narration"] for b in beats] + [b["sticker"] for b in beats if b["sticker"]]
    out += probs + tl._check_numbers(texts + [script["title"], script["description"]], snap) + tl._check_words(texts)
    return list(dict.fromkeys(out))


SHORT_CRITIC = tl.CRITIC_SYSTEM.replace(
    "three or more chapters share the same build; the cold open gives away the final result; ", "") + """

THIS IS A SHORT (60-90 s, one chapter, index 0), not a long video. It MUST end with the final result (the fund value
at 45 against what the spender spent): never flag the answer, the reveal or the totals at the end as a spoiler. Flag
"high" instead if it does NOT end with the answer, ends on a question or a sign-off, or its last line does not lead
back into its first line (it must loop)."""


def check_holds(script: dict, timings: dict) -> list[str]:
    return tl.check_holds(script, timings, limit=5.0)


def critic_review(snap: dict, script: dict, cfg: dict) -> dict:
    r = tl.critic_review(snap, script, cfg, system=SHORT_CRITIC)
    for i in r["issues"]:  # one chapter: the rewrite is the whole Short
        i["problem"] = re.sub(r"^\[chapter \d+\]\s*", "", i["problem"])
    return r


def mix_music(voice_wav, script: dict, timings: dict, cfg: dict) -> list[dict]:
    from . import musicbed
    return musicbed.mix(voice_wav, [(0.0, timings["duration"], script["outline"]["chapters"][0]["mood"])], script["title"])


def build_description(script: dict, snap: dict, cfg: dict, timings: dict | None = None) -> str:
    return "\n".join([
        script["description"], "",
        "Assumptions: " + "; ".join(snap["assumptions"]) + ".",
        f"Fund: {'EODHD' if snap['provider'] == 'eodhd' else 'DEMO'} end-of-day prices for an S&P 500 index fund (SPY), "
        f"{snap['start_month']} to {snap['end_date']}. " + snap["basis"],
        "Max and Sam are fictional twins. Past performance does not predict future results. Not a recommendation of any fund.",
        "", cfg["owner_disclosure"],
        "Script drafted with AI assistance (Claude) from the data above. Voice is synthetic (AI). Animation made in code.",
        "", "Music:", *tl.music_credits(script), "",
        "#shorts #personalfinance #investing",
    ])


def build_props(job_id: str, snap: dict, script: dict, timings: dict, cfg: dict) -> dict:
    p = tl.build_props(job_id, snap, script, timings, cfg)
    p["durationSec"] = timings["duration"] + 0.15  # no end card: the Short loops
    p["short"] = True
    p["topText"] = script["thumbnail_text"]
    p["captions"] = caption_groups(timings["words"], max_words=3)
    return p


CHECKLIST = [
    "- [ ] It ends with the answer (fund value vs. spent), said and shown",
    "- [ ] The last line leads back into the first (it loops); no sign-off",
    "- [ ] Prices said as assumptions; no advice; jokes kind",
    "- [ ] Pictures fit the words; captions readable",
]


def review_lines(script: dict) -> list[str]:
    return tl.review_lines(script)
