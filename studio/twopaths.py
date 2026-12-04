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

    checkpoints = []  # every 5 years and the end; age counts the months since the first deposit at 25
    for i, p in enumerate(series):
        if (i + 1) % 60 == 0 or p is series[-1]:
            checkpoints.append({"date": p["d"], "age": START_AGE + (i + 1) // 12,
                                f"{saver}_fund_value": money(p["v"]), f"{saver}_put_in": money(p["p"]),
                                f"{spender}_spent": money(p["s"])})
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
        "checkpoints": checkpoints,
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

KINDS = ["hook", "setup", "choices", "years", "reveal", "punchline"]

SCHEMA = {
    "type": "object",
    "properties": {
        "title": {"type": "string", "description": "YouTube title, max 70 characters"},
        "hook_text": {"type": "string", "description": "On-screen line for the first seconds, max 8 words"},
        "segments": {"type": "array", "items": {"type": "object", "properties": {
            "kind": {"type": "string", "enum": KINDS},
            "narration": {"type": "string"}}, "required": ["kind", "narration"], "additionalProperties": False}},
        "description": {"type": "string", "description": "2-3 plain sentences"},
        "tags": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["title", "hook_text", "segments", "description", "tags"],
    "additionalProperties": False,
}

WRITER_SYSTEM = """You write the narration for "{channel}", a funny but factual YouTube Shorts channel. Two cartoon friends, Bob and Ib, start at 25 with the same money. One spends it on a habit every month, the other puts that money into an S&P 500 index fund. Twenty years later we see where they stand. The numbers are real history; the friends are fictional.

Voice: a warm, dry storyteller. Light jokes about the habit and the friends' lives, never mean, never about groups of people. Short sentences that are fun to hear.

Rules (a draft that breaks one is rejected automatically):
1. Segments in this order, one each: hook, setup, choices, years, reveal, punchline. 105-135 words in total.
   - hook: one line that makes people stay (max 14 words), e.g. "Bob and Ib both had a coffee problem. Only one paid for it."
   - setup: both are 25 in start_month, same job, same pay.
   - choices: the spender's habit and the saver's choice, with spend_per_month and invest_per_month. Say the habit price is an assumption once ("say", "let's assume").
   - years: time passes; mention fund_biggest_fall if it is not null (the fund fell N% between from_label and to_label, and the saver kept going). One checkpoint number is fine.
   - reveal: at end_age: the saver's fund_value and put_in, the spender's spent. Plain and clear.
   - punchline: one funny closing line about the two friends. Not a lesson, not advice.
2. Every number must come from DATA, written as in DATA (money strings exactly). Do not compute new numbers. Ages and years from DATA are fine.
3. No advice or predictions: never "you should", "start investing", "will grow", "guaranteed", "get rich". Past results only.
4. Say "an S&P 500 index fund", never a ticker or a brand of fund.
5. title: max 70 characters, curious and specific, e.g. "Bob bought coffee. Ib bought the S&P 500. 20 years later..." No emoji.
6. hook_text: max 8 words for the screen, e.g. "Same salary. Different coffee."
7. description: 2-3 sentences that repeat the result and say the habit price is an assumption.
8. tags: 5-8 plain words (personal finance, compound interest, index fund, the habit, ...).
9. Vary the wording against RECENT TITLES."""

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


def check_script(script: dict, snap: dict, cfg: dict) -> list[str]:
    problems: list[str] = []
    kinds = [s["kind"] for s in script["segments"]]
    if kinds != KINDS:
        problems.append(f"Segments must be exactly {', '.join(KINDS)} in that order; got {', '.join(kinds)}")
    words = sum(len(s["narration"].split()) for s in script["segments"])
    if not 95 <= words <= 145:
        problems.append(f"Narration is {words} words; keep it between 105 and 135")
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
        "Voice is synthetic (AI). Characters and animation made in code.",
        "For information and entertainment only. Not financial advice.",
        "",
        "#shorts #personalfinance #investing",
    ])


def build_props(job_id: str, snap: dict, script: dict, timings: dict, cfg: dict) -> dict:
    seg_t = timings["segments"]
    segments = []
    for i, t in enumerate(seg_t):
        end = seg_t[i + 1]["start"] if i + 1 < len(seg_t) else timings["duration"]
        segments.append({"kind": t["kind"], "start": 0.0 if i == 0 else t["start"], "end": end})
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
    "- [ ] Characters, counters and captions readable on a phone (see frames/)",
]


def archive_script(snap: dict, script: dict) -> None:
    used = read_json(USED) if USED.exists() else {}
    used[snap["scenario"]] = dt.date.today().isoformat()
    write_json(USED, used)
