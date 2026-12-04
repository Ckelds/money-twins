"""Format "two-paths": Bob and Ib start at 25 with the same money. One spends it on a habit every month, the other
puts it into an S&P 500 index fund. Twenty years later we see where each of them stands.

The habit and its price are assumptions from the story bank (config/scenarios.json), said out loud as assumptions.
Everything else is computed here: the fund is bought on the first trading day of every month at EODHD's split- and
dividend-adjusted SPY price (dividends reinvested), so the pot, the total put in, the total spent and the fund's
biggest fall along the way are real history. Claude writes a light, funny narration around those numbers; code
checks every number in it against DATA, and a second Claude pass checks facts and tone.
"""
from __future__ import annotations

import datetime as dt
import json
import random
import re

from . import llm
from .checks import CRITIC_SCHEMA, NUM_RE, RISKY, all_numbers, all_strings, number_ok
from .config import CONFIG_DIR, HISTORY_DIR, read_json, write_json
from .tts import caption_groups

COMPOSITION = "TwoPaths"
FUND = "SPY.US"
FUND_NAME = "an S&P 500 index fund"
YEARS = 20
START_AGE = 25
NAMES = ("Bob", "Ib")
SCENARIOS = CONFIG_DIR.parent / "scenarios.json"
USED = HISTORY_DIR / "two-paths" / "used.json"


def money(x: float) -> str:
    if x >= 1e6:
        return f"${x / 1e6:.2f} million"
    return f"${x:,.0f}"


def _per_month(x: float) -> str:
    return money(x) if x == int(x) else f"${x:,.2f}"


# ---------------------------------------------------------------- data

def pick_scenario(cfg: dict) -> dict:
    pool = read_json(SCENARIOS)["scenarios"]
    wanted = cfg["data"].get("topic")
    if wanted:
        match = [s for s in pool if s["id"] == wanted]
        if not match:
            raise SystemExit(f"Unknown scenario {wanted}; see config/scenarios.json")
        return match[0]
    used = read_json(USED) if USED.exists() else {}
    rng = random.Random(dt.date.today().isoformat())
    return min(pool, key=lambda s: (used.get(s["id"], "0000"), rng.random()))  # never used first, then the oldest


def analyze(scn: dict, bars: list[dict], saver: str) -> dict:
    spender = NAMES[1] if saver == NAMES[0] else NAMES[0]
    end = dt.date.fromisoformat(bars[-1]["date"])
    first_month = dt.date(end.year - YEARS + end.month // 12, end.month % 12 + 1, 1)  # 240 months to this one
    rows = [b for b in bars if b["date"] >= first_month.isoformat()]
    if not rows or rows[0]["date"][:7] != first_month.isoformat()[:7]:
        raise SystemExit("Not enough price history for the full period")
    buys = [r for i, r in enumerate(rows) if i == 0 or r["date"][:7] != rows[i - 1]["date"][:7]]
    months = len(buys)
    series = []  # month-end values for the chart
    shares, k = 0.0, 0
    for i, r in enumerate(rows):
        if k < len(buys) and r["date"] == buys[k]["date"]:
            shares += scn["invest_monthly"] / r["adj"]
            k += 1
        if i == len(rows) - 1 or rows[i + 1]["date"][:7] != r["date"][:7]:
            series.append({"d": r["date"], "v": round(shares * r["adj"], 2),
                           "p": scn["invest_monthly"] * k, "s": scn["spend_monthly"] * k})
    value = shares * rows[-1]["adj"]
    put_in = scn["invest_monthly"] * months
    spent = scn["spend_monthly"] * months

    # the fund's biggest fall along the way (daily adjusted prices)
    peak, best = rows[0], None
    for r in rows:
        if r["adj"] > peak["adj"]:
            peak = r
        fall = 1 - r["adj"] / peak["adj"]
        if best is None or fall > best[0]:
            best = (fall, peak["date"], r["date"])
    fall = None
    if best and best[0] >= 0.2:
        fall = {"fund_fall_pct": round(best[0] * 100), "from": best[1], "to": best[2],
                "from_label": f"{dt.date.fromisoformat(best[1]):%B %Y}", "to_label": f"{dt.date.fromisoformat(best[2]):%B %Y}"}

    by_age = []  # one row per birthday; age counts the months since the first deposit at 25
    for i, p in enumerate(series):
        if (i + 1) % 12 == 0 or p is series[-1]:
            by_age.append({"age": START_AGE + (i + 1) // 12, "month": f"{dt.date.fromisoformat(p['d']):%B %Y}",
                           f"{saver}_fund_value": money(p["v"]), f"{saver}_put_in": money(p["p"]),
                           f"{spender}_spent": money(p["s"])})
    if fall:
        months_in = sum(1 for p in series if p["d"] < fall["to"])
        fall["age"] = START_AGE + months_in // 12
    return {
        "scenario": scn["id"],
        "saver": saver,
        "spender": spender,
        "spender_habit": scn["spend_label"],
        "saver_habit": scn["save_label"],
        "assumptions": scn["assumptions"],
        "spend_per_month": _per_month(scn["spend_monthly"]),
        "invest_per_month": _per_month(scn["invest_monthly"]),
        "fund": FUND_NAME,
        "start_month": f"{first_month:%B %Y}",
        "end_date": f"{end:%B %-d, %Y}",
        "start_year": first_month.year,
        "end_year": end.year,
        "years": YEARS,
        "months": months,
        "start_age": START_AGE,
        "end_age": START_AGE + YEARS,
        f"{saver}_put_in": money(put_in),
        f"{saver}_fund_value": money(value),
        f"{saver}_gain": money(value - put_in),
        f"{saver}_value_times_put_in": round(value / put_in, 1),
        f"{spender}_spent": money(spent),
        "fund_biggest_fall": fall,
        "by_age": by_age,
        "habit_scene": scn["habit_scene"],
        "basis": "Hypothetical. S&P 500 index fund (SPY) prices adjusted for splits and dividends, dividends "
                 "reinvested, bought on the first trading day of each month. Not adjusted for inflation, taxes or fees.",
        "_series": series,
        "_values": {"value": value, "put_in": put_in, "spent": spent},
        "_icon": scn["icon"],
    }


def snapshot(provider, cfg: dict) -> dict:
    scn = pick_scenario(cfg)
    saver = random.Random(f"{dt.date.today()}-{scn['id']}").choice(NAMES)
    if provider is None:  # demo
        raw = read_json(CONFIG_DIR.parent.parent / "fixtures" / cfg["data"]["fixture"])
        snap = analyze(scn, raw["bars"], saver)
        snap.update(provider="fixture", is_demo=True)
    else:
        start = dt.date(dt.date.today().year - YEARS - 1, 1, 1).isoformat()
        snap = analyze(scn, provider.daily(FUND, start), saver)
        snap.update(provider="eodhd", is_demo=False)
    snap["session_date"] = dt.date.today().isoformat()
    return snap


def llm_view(snap: dict) -> dict:
    return {k: v for k, v in snap.items() if not k.startswith("_")
            and k not in ("provider", "is_demo", "session_date")}


# ---------------------------------------------------------------- writer

KINDS = ["hook", "setup", "choices", "life", "crash", "reveal", "punchline"]
SCENES = ["apartment", "office", "cafe", "bar", "shop", "street", "kitchen", "beach", "storm", "stage", "park"]
ACTIONS = ["idle", "walk", "sip", "dance", "phone", "shop", "cook", "work", "sleep", "cheer", "shock", "facepalm",
           "shrug", "count", "worry", "relax"]

SCHEMA = {
    "type": "object",
    "properties": {
        "title": {"type": "string", "description": "YouTube title, max 70 characters"},
        "hook_text": {"type": "string", "description": "On-screen line for the first seconds, max 8 words"},
        "segments": {"type": "array", "items": {"type": "object", "properties": {
            "kind": {"type": "string", "enum": KINDS},
            "age": {"type": "integer", "description": "Bob and Ib's age in this scene"},
            "saver_scene": {"type": "string", "enum": SCENES},
            "spender_scene": {"type": "string", "enum": SCENES},
            "saver_action": {"type": "string", "enum": ACTIONS},
            "spender_action": {"type": "string", "enum": ACTIONS},
            "narration": {"type": "string"}},
            "required": ["kind", "age", "saver_scene", "spender_scene", "saver_action", "spender_action", "narration"],
            "additionalProperties": False}},
        "description": {"type": "string", "description": "2-3 plain sentences"},
        "tags": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["title", "hook_text", "segments", "description", "tags"],
    "additionalProperties": False,
}

WRITER_SYSTEM = """You write a short animated story for "{channel}", a funny but factual YouTube Shorts channel. Two cartoon best friends, Bob and Ib, start at 25 with the same job and the same pay. One of them (the spender in DATA) spends money on a habit every month. The other (the saver) puts that money into an S&P 500 index fund every month. We follow them for twenty years and see where each one ends up. The fund numbers are real history; the friends and their lives are made up.

The video is a series of quick scenes, like a cartoon. Every scene has its own place and its own action for each friend, and the picture changes with every scene, so write it so there is always something to see.

HOW IT SHOULD FEEL
- A warm, dry storyteller with good timing. Funny through small, specific details ("his fourth 'limited edition' hoodie this month"), not through insults. Never mean, never about groups of people.
- Short sentences, made to be heard. Use "Meanwhile, ..." cuts to jump between the friends.
- Plant a small running gag early (a habit quirk, a catchphrase, an object) and pay it off in the punchline.
- Give them small life moments between the money beats: a first apartment, a promotion, a terrible haircut at 30, a dog, a back that starts to hurt at 40. Keep them light and made up; no real people, brands or places.
- Both friends are likeable. The spender has fun; the story is not a lecture.

STRUCTURE (a draft that breaks a rule is rejected automatically)
1. Segments in this order: hook, setup, choices, then 3 to 6 life segments, reveal, punchline. If fund_biggest_fall is not null, add exactly one crash segment among the life segments, in age order. 9 to 12 segments in total, 185 to 230 words in total, at most 30 words per segment.
   - hook (age 25): one line that makes people stay, max 16 words.
   - setup (age 25): who they are, same job, same pay, start_month.
   - choices (age 25): the spender's habit with spend_per_month and the saver's choice with invest_per_month. Say once that the habit price is an assumption ("say", "let's assume").
   - life (ages between 26 and 44, rising): a moment in their lives at that age. You may use the numbers from the by_age row for that exact age (fund value, put in, spent) and nothing else; at most one money number per life segment, many segments need none.
   - crash (age = fund_biggest_fall.age): the fund fell fund_fall_pct% between from_label and to_label; the saver kept putting money in anyway. Make it a funny, nervous moment, not a scary one.
   - reveal (age 45): the saver's fund_value and put_in, and the spender's spent, said plainly.
   - punchline (age 45): pay off the running gag. A joke, not a lesson.
2. Scenes: pick each friend's place from the scene list: apartment, office, cafe, bar, shop, street, kitchen, beach, storm, stage, park. Use the same place for both when they are together, and different places for a "Meanwhile" split screen (at least two splits). Change the places from one segment to the next. Put the spender in habit_scene when the habit happens. Use "storm" for the crash (for the saver at least) and "stage" for the reveal.
3. Actions: pick each friend's action from: idle, walk, sip, dance, phone, shop, cook, work, sleep, cheer, shock, facepalm, shrug, count, worry, relax. It must match what the narration says they do. Vary it.
4. Every number must come from DATA, written as in DATA (money strings exactly). Do not compute new numbers. Ages and years from DATA are fine.
5. No advice or predictions: never "you should", "start investing", "will grow", "guaranteed", "get rich". Past results only.
6. Say "an S&P 500 index fund" or "the fund", never a ticker or a brand of fund.
7. title: max 70 characters, curious and specific, e.g. "Bob bought coffee. Ib bought the S&P 500. 20 years later..." No emoji.
8. hook_text: max 8 words for the screen, e.g. "Same salary. Different coffee."
9. description: 2-3 sentences that repeat the result and say the habit price is an assumption.
10. tags: 5-8 plain words (personal finance, compound interest, index fund, the habit, ...).
11. Vary the wording against RECENT TITLES."""

WRITER_PROMPT = """DATA (JSON):
{data}

RECENT TITLES:
{history}
{feedback}
Write it now."""

CRITIC_SYSTEM = """You are the accuracy and tone editor for a funny personal-finance Short with two fictional friends.
Check the TEXT against DATA. Mark an issue "high" if:
- a number, date, age or result is not in DATA, or the saver/spender roles are swapped;
- the habit price is presented as a fact instead of an assumption;
- it gives investment advice, a prediction or a promise ("you should", "will", "guaranteed");
- a joke is mean, or about a group of people.
- a life or crash segment uses a money number that is not in the by_age row for its age (or the fall).
Mark "low" if a scene or action does not fit what the narration says.
Mark "low" for style problems. verdict = "revise" only if there is at least one high issue."""


def write_script(snap: dict, cfg: dict, history_titles: list[str], feedback: list[str] | None = None) -> dict:
    fb = ""
    if feedback:
        fb = "\nYOUR PREVIOUS DRAFT WAS REJECTED. Fix these problems:\n- " + "\n- ".join(feedback) + "\n"
    prompt = WRITER_PROMPT.format(data=json.dumps(llm_view(snap), indent=1),
                                  history="\n".join(f"- {t}" for t in history_titles[-15:]) or "- (none yet)",
                                  feedback=fb)
    return llm.structured(system=WRITER_SYSTEM.format(channel=cfg["channel_name"]), prompt=prompt, schema=SCHEMA,
                          model=cfg["llm"]["writer_model"], backend=cfg["llm"]["backend"], effort="medium")


def critic_review(snap: dict, script: dict, cfg: dict) -> dict:
    demo = ("NOTE: this is a pipeline test on fictional demo prices; the video is watermarked DEMO and never "
            "published. Do not flag the demo status itself.\n\n" if snap.get("is_demo") else "")
    shown = {k: script[k] for k in ("title", "hook_text", "segments", "description")}
    prompt = f"{demo}DATA:\n{json.dumps(llm_view(snap), indent=1)}\n\nTEXT:\n{json.dumps(shown, indent=1)}"
    return llm.structured(system=CRITIC_SYSTEM, prompt=prompt, schema=CRITIC_SCHEMA,
                          model=cfg["llm"]["critic_model"], backend=cfg["llm"]["backend"], effort="medium")


def _check_structure(segs: list[dict], snap: dict) -> list[str]:
    out = []
    kinds = [x["kind"] for x in segs]
    middle = kinds[3:-2]
    if kinds[:3] != ["hook", "setup", "choices"] or kinds[-2:] != ["reveal", "punchline"] or \
            any(k not in ("life", "crash") for k in middle):
        out.append(f"Segments must be hook, setup, choices, life/crash ..., reveal, punchline; got {', '.join(kinds)}")
    if not 3 <= middle.count("life") <= 6:
        out.append(f"Use 3 to 6 life segments; got {middle.count('life')}")
    fall = snap["fund_biggest_fall"]
    if middle.count("crash") != (1 if fall else 0):
        out.append("Use exactly one crash segment" if fall else "There is no big fall in DATA; drop the crash segment")
    if not 9 <= len(segs) <= 12:
        out.append(f"Use 9 to 12 segments; got {len(segs)}")
    words = sum(len(x["narration"].split()) for x in segs)
    if not 180 <= words <= 238:
        out.append(f"Narration is {words} words; keep it between 185 and 230")
    for x in segs:
        n = len(x["narration"].split())
        if n > 32:
            out.append(f"The {x['kind']} segment at age {x['age']} has {n} words; max 30")
    ages = [x["age"] for x in segs]
    end = START_AGE + YEARS
    if ages[:3] != [START_AGE] * 3 or ages[-2:] != [end, end]:
        out.append(f"hook, setup and choices are at age {START_AGE}; reveal and punchline at age {end}")
    mid = ages[3:-2]
    if any(not START_AGE < a < end for a in mid) or any(b <= a for a, b in zip(mid, mid[1:])):
        out.append(f"Life and crash ages must rise, between {START_AGE + 1} and {end - 1}; got {mid}")
    if fall:
        for x in segs:
            if x["kind"] == "crash" and x["age"] != fall["age"]:
                out.append(f"The crash segment must be at age {fall['age']}")
    rows = {r["age"]: r for r in snap["by_age"]}
    allowed_any = {snap["spend_per_month"], snap["invest_per_month"]}
    for x in segs:
        if x["kind"] not in ("life", "crash"):
            continue
        row = rows.get(x["age"], {})
        ok = allowed_any | {v for v in row.values() if isinstance(v, str)}
        for m in re.finditer(r"\$[\d,]+(?:\.\d+)?", x["narration"]):
            if m.group(0) not in ok:
                out.append(f"{m.group(0)} in the age {x['age']} segment is not in the by_age row for age {x['age']}; "
                           "the counters on screen show that row")
    for a_, b_ in zip(segs, segs[1:]):
        if (a_["saver_scene"], a_["spender_scene"]) == (b_["saver_scene"], b_["spender_scene"]) and a_["kind"] != "reveal":
            out.append(f"Change the scene between the {a_['kind']} and {b_['kind']} segments")
    if sum(1 for x in segs if x["saver_scene"] != x["spender_scene"]) < 2:
        out.append("Use at least two 'Meanwhile' split scenes (different places for the two friends)")
    return out


def check_script(script: dict, snap: dict, cfg: dict) -> list[str]:
    problems: list[str] = []
    problems += _check_structure(script["segments"], snap)
    if len(script["title"]) > 75:
        problems.append(f"Title is {len(script['title'])} characters; max 70")
    if len(script["hook_text"].split()) > 9:
        problems.append("hook_text is too long; max 8 words")
    view = llm_view(snap)
    values = list(all_numbers(view))
    literals: set[float] = {2.0, 1.0, float(YEARS), float(START_AGE), float(START_AGE + YEARS), 500.0}
    for s in all_strings(view):
        for m in NUM_RE.finditer(s):
            literals.add(float(m.group(1).replace(",", "") + ("." + m.group(2) if m.group(2) else "")))
    literals |= {float(y) for y in range(snap["start_year"], snap["end_year"] + 1)}
    literals |= {float(a) for a in range(START_AGE, START_AGE + YEARS + 1)}
    texts = [script["title"], script["hook_text"], script["description"], *(s["narration"] for s in script["segments"])]
    for text in texts:
        for m in NUM_RE.finditer(text):
            dec = m.group(2) or ""
            value = float(m.group(1).replace(",", "") + ("." + dec if dec else ""))
            if not number_ok(value, len(dec), values, literals):
                problems.append(f"Number '{m.group(0)}' in \"{text[:80]}\" is not in DATA")
    lowered = " ".join(texts).lower()
    for pat in RISKY:
        m = re.search(pat, lowered)
        if m:
            problems.append(f"Advice/prediction wording not allowed: '{m.group(0)}'")
    if re.search(r"\bSPY\b", " ".join(texts)):
        problems.append("Say 'an S&P 500 index fund', not the ticker")
    for name in NAMES:
        if name not in " ".join(s["narration"] for s in script["segments"]):
            problems.append(f"{name} is never named in the narration")
    return list(dict.fromkeys(problems))


# ---------------------------------------------------------------- output

def build_description(script: dict, snap: dict, cfg: dict) -> str:
    return "\n".join([
        script["description"],
        "",
        "Assumptions: " + "; ".join(snap["assumptions"]) + ".",
        f"Fund: {'EODHD' if snap['provider'] == 'eodhd' else 'DEMO'} end-of-day prices for an S&P 500 index fund (SPY), "
        f"{snap['start_month']} to {snap['end_date']}. " + snap["basis"],
        "Bob and Ib are fictional. Past performance does not predict future results.",
        "",
        cfg["owner_disclosure"],
        "Script drafted with AI assistance (Claude) from the data above and reviewed by a human before publishing. "
        "Voice is synthetic (AI). Characters, animation and music made in code.",
        "For information and entertainment only. Not financial advice.",
        "",
        "#shorts #personalfinance #investing",
    ])


def build_props(job_id: str, snap: dict, script: dict, timings: dict, cfg: dict) -> dict:
    seg_t = timings["segments"]
    segments = []
    for i, (t, x) in enumerate(zip(seg_t, script["segments"])):
        end = seg_t[i + 1]["start"] if i + 1 < len(seg_t) else timings["duration"]
        segments.append({"kind": t["kind"], "start": 0.0 if i == 0 else t["start"], "end": end, "age": x["age"],
                         "saverScene": x["saver_scene"], "spenderScene": x["spender_scene"],
                         "saverAction": x["saver_action"], "spenderAction": x["spender_action"]})
    v = snap["_values"]
    return {
        "channelName": cfg["channel_name"],
        "isDemo": bool(snap.get("is_demo")),
        "hookText": script["hook_text"],
        "audioSrc": f"jobs/{job_id}/voice.wav",
        "durationSec": timings["duration"],
        "segments": segments,
        "captions": caption_groups(timings["words"]),
        "saver": snap["saver"],
        "spender": snap["spender"],
        "icon": snap["_icon"],
        "spendLabel": snap["spender_habit"],
        "saveLabel": snap["saver_habit"],
        "spendPerMonth": snap["spend_per_month"],
        "investPerMonth": snap["invest_per_month"],
        "startAge": START_AGE,
        "startYear": snap["start_year"],
        "endAge": START_AGE + YEARS,
        "series": snap["_series"],
        "final": {"value": snap[f"{snap['saver']}_fund_value"], "putIn": snap[f"{snap['saver']}_put_in"],
                  "spent": snap[f"{snap['spender']}_spent"], "valueNum": v["value"], "spentNum": v["spent"]},
        "fall": ({"label": f"Fund −{snap['fund_biggest_fall']['fund_fall_pct']}%",
                  "date": snap["fund_biggest_fall"]["to"]} if snap["fund_biggest_fall"] else None),
        "footer": ("Hypothetical · fund prices: EODHD, SPY adjusted for dividends · habit prices are assumptions · "
                   "not adjusted for inflation · not advice") if snap["provider"] == "eodhd" else "DEMO prices",
    }


CHECKLIST = [
    "- [ ] Fund value, put in and spent match data.json",
    "- [ ] The habit price is said as an assumption",
    "- [ ] Jokes land and nobody real is mocked",
    "- [ ] Scenes and actions fit the narration; characters, counters and captions readable (see frames/)",
]


def archive_script(snap: dict, script: dict) -> None:
    used = read_json(USED) if USED.exists() else {}
    used[snap["scenario"]] = dt.date.today().isoformat()
    write_json(USED, used)
