"""Format "twins-long": a 5-20 minute, 16:9 Money Twins video about one money decision, told in chapters.

The topic comes from studio/twopaths.py (Claude invents a pair of life choices; code computes the amounts). The fund
history is computed in code from EODHD's dividend-adjusted SPY prices, as for the Shorts, plus more facts for a long
video: every birthday, each calendar year's return, the biggest fall and how long the fund took to get back, and a
few "what if" versions of the plan (started at 30, sold at the bottom, paused during the fall, the spender switched
at 35). Every number on screen and in the narration comes from that DATA.

Writing follows the long-form pattern: an outline (cold open, 4-9 chapters, ending) whose length Claude picks from
how much there is to tell, then the chapters one after another (each sees the ones already written, so jokes and
structure do not repeat), then only the chapters with problems are written again, each seeing all the others. Each chapter is a list of beats; each beat is one picture (a split scene of the twins, the chart, the ledger
or a number card) for about 6-10 seconds of narration.
"""
from __future__ import annotations

import datetime as dt
import json
import random
import re

from . import llm
from . import twopaths as tp
from .checks import NUM_RE, RISKY, all_numbers, all_strings, number_ok
from .config import CONFIG_DIR, read_json
from .tts import caption_groups

COMPOSITION = "TwinsLong"
THUMBNAIL = "Thumbnail"
EXTRA_THUMBNAILS = {"ThumbBigNumber": "thumbnail-b.png", "ThumbVersus": "thumbnail-c.png"}  # for "Test & compare"
SIZE = (1920, 1080)
NAMES = tp.NAMES
START_AGE, YEARS = tp.START_AGE, tp.YEARS
END_AGE = START_AGE + YEARS
WPM = 140  # Kokoro bm_fable at speed 1.0, with the pauses between beats
TITLE_CARD = 3.0  # seconds of the title card after the cold open
SCENES = [s for s in tp.SCENES]
ACTIONS = tp.ACTIONS
VISUALS = ["scene", "chart", "ledger", "card"]
money = tp.money


# ---------------------------------------------------------------- data

def _simulate(rows: list[dict], amount: float, buy=lambda k: True, sell_at: str | None = None) -> dict:
    """Buy `amount` on the first trading day of month k when buy(k). If sell_at is a date, sell everything that day
    and keep every later deposit as cash. Returns the final value and what was put in."""
    shares = cash = put_in = 0.0
    k, sold = -1, False
    for i, r in enumerate(rows):
        if i == 0 or r["date"][:7] != rows[i - 1]["date"][:7]:
            k += 1
            if sold:
                cash += amount
                put_in += amount
            elif buy(k):
                shares += amount / r["adj"]
                put_in += amount
        if sell_at and not sold and r["date"] == sell_at:
            cash += shares * r["adj"]
            shares, sold = 0.0, True
    return {"value": shares * rows[-1]["adj"] + cash, "put_in": put_in}


def _rows(bars: list[dict]) -> list[dict]:
    end = dt.date.fromisoformat(bars[-1]["date"])
    first_month = dt.date(end.year - YEARS + end.month // 12, end.month % 12 + 1, 1)
    return [b for b in bars if b["date"] >= first_month.isoformat()]


def extra_facts(snap: dict, bars: list[dict], scn: dict) -> dict:
    rows = _rows(bars)
    amt = scn["invest_monthly"]
    saver, spender = snap["saver"], snap["spender"]

    # calendar-year returns (full years only), from the last close of each year
    last = {}
    for r in rows:
        last[r["date"][:4]] = r["adj"]
    years = sorted(last)
    yearly = [{"year": int(y), "fund_return_pct": round((last[y] / last[p] - 1) * 100)}
              for p, y in zip(years, years[1:]) if dt.date.fromisoformat(rows[-1]["date"]).year > int(y)]
    facts: dict = {"fund_calendar_years": yearly}
    if yearly:
        best = max(yearly, key=lambda x: x["fund_return_pct"])
        worst = min(yearly, key=lambda x: x["fund_return_pct"])
        facts.update(fund_best_year=best, fund_worst_year=worst,
                     fund_down_years=sum(1 for x in yearly if x["fund_return_pct"] < 0),
                     fund_up_years=sum(1 for x in yearly if x["fund_return_pct"] >= 0))

    fall = snap["fund_biggest_fall"]
    if fall:
        peak = next(r["adj"] for r in rows if r["date"] == fall["from"])
        back = next((r for r in rows if r["date"] > fall["to"] and r["adj"] >= peak), None)
        if back:
            months = (dt.date.fromisoformat(back["date"]).year - dt.date.fromisoformat(fall["to"]).year) * 12 + \
                     dt.date.fromisoformat(back["date"]).month - dt.date.fromisoformat(fall["to"]).month
            fall.update(back_to_peak_label=f"{dt.date.fromisoformat(back['date']):%B %Y}", months_from_bottom_to_peak=months)

    what_if = {}
    late = _simulate(rows, amt, buy=lambda k: k >= 60)
    what_if["saver_started_at_30"] = {"fund_value_at_45": money(late["value"]), "put_in": money(late["put_in"])}
    switch = _simulate(rows, amt, buy=lambda k: k >= 120)
    what_if["spender_started_investing_at_35"] = {
        "fund_value_at_45": money(switch["value"]), "put_in": money(switch["put_in"]),
        "spent_before_switching": money(scn["spend_monthly"] * 120)}
    if fall:
        sold = _simulate(rows, amt, sell_at=fall["to"])
        what_if["saver_sold_everything_at_the_bottom"] = {
            "sold_in": fall["to_label"], "money_at_45_kept_as_cash": money(sold["value"]), "put_in": money(sold["put_in"])}
        lo, hi = fall["from"][:7], fall["to"][:7]
        paused = [0.0, 0.0]
        shares = 0.0
        for i, r in enumerate(rows):
            if i == 0 or r["date"][:7] != rows[i - 1]["date"][:7]:
                if lo <= r["date"][:7] <= hi:
                    paused[0] += amt  # kept as cash
                else:
                    shares += amt / r["adj"]
                paused[1] += amt
        what_if["saver_paused_during_the_fall"] = {
            "paused_from": fall["from_label"], "paused_to": fall["to_label"],
            "money_at_45": money(shares * rows[-1]["adj"] + paused[0]), "put_in": money(paused[1])}
    facts["what_if"] = what_if

    if scn.get("unit") and scn.get("units_per_month"):
        facts["habit_units_in_20_years"] = {"item": scn["unit"], "count": round(scn["units_per_month"] * snap["months"])}
    facts["saver_fund_value_minus_spender_spent"] = money(snap["_values"]["value"] - snap["_values"]["spent"]) \
        if snap["_values"]["value"] > snap["_values"]["spent"] else None
    return facts


def cards(snap: dict) -> dict:
    """Number cards the script can put on screen, by key. Values are DATA strings only."""
    s, p = snap["saver"], snap["spender"]
    c = {
        "invest_per_month": {"label": f"{s} puts in, every month (assumed)", "value": snap["invest_per_month"], "tone": "fund", "icon": "piggy"},
        "spend_per_month": {"label": f"{p} spends, every month (assumed)", "value": snap["spend_per_month"], "tone": "habit", "icon": snap["_icon"]},
        "fund_value": {"label": f"{s}'s fund at {END_AGE}", "value": snap[f"{s}_fund_value"], "tone": "fund", "icon": "fund"},
        "put_in": {"label": f"what {s} put in", "value": snap[f"{s}_put_in"], "tone": "neutral", "icon": "coin"},
        "spent": {"label": f"what {p} spent in {YEARS} years", "value": snap[f"{p}_spent"], "tone": "habit", "icon": snap["_icon"]},
        "gain": {"label": "growth on top of what went in", "value": snap[f"{s}_gain"], "tone": "fund", "icon": "money_bag"},
        "times_put_in": {"label": f"{s}'s fund vs. what he put in", "value": f"{snap[f'{s}_value_times_put_in']}x", "tone": "fund", "icon": "gold_bar"},
    }
    f = snap["fund_biggest_fall"]
    if f:
        c["biggest_fall"] = {"label": f"the fund, {f['from_label']} to {f['to_label']}", "value": f"−{f['fund_fall_pct']}%", "tone": "habit", "icon": "fund"}
        if f.get("months_from_bottom_to_peak") is not None:
            c["months_to_recover"] = {"label": f"months from the bottom back to the old high ({f['back_to_peak_label']})",
                                      "value": str(f["months_from_bottom_to_peak"]), "tone": "neutral", "icon": "calendar"}
    for key, k2 in (("fund_best_year", "best"), ("fund_worst_year", "worst")):
        y = snap.get(key)
        if y:
            sign = "+" if y["fund_return_pct"] >= 0 else "−"
            c[f"{k2}_year"] = {"label": f"the fund's {k2} year: {y['year']}", "value": f"{sign}{abs(y['fund_return_pct'])}%",
                               "tone": "fund" if y["fund_return_pct"] >= 0 else "habit", "icon": "calendar"}
    w = snap["what_if"]
    c["whatif_started_at_30"] = {"label": f"if {s} had started at 30", "value": w["saver_started_at_30"]["fund_value_at_45"], "tone": "neutral", "icon": "calendar"}
    c["whatif_spender_switched_at_35"] = {"label": f"if {p} had switched at 35", "value": w["spender_started_investing_at_35"]["fund_value_at_45"], "tone": "fund", "icon": "fund"}
    if "saver_sold_everything_at_the_bottom" in w:
        c["whatif_sold_at_bottom"] = {"label": f"if {s} had sold at the bottom", "value": w["saver_sold_everything_at_the_bottom"]["money_at_45_kept_as_cash"], "tone": "habit", "icon": "bill"}
    if "saver_paused_during_the_fall" in w:
        c["whatif_paused_in_fall"] = {"label": f"if {s} had paused during the fall", "value": w["saver_paused_during_the_fall"]["money_at_45"], "tone": "neutral", "icon": "piggy"}
    u = snap.get("habit_units_in_20_years")
    if u:
        item = re.sub(r"^(a|an|the)\s+", "", u["item"])
        plural = item if item.endswith("s") else item + "s"
        c["habit_units"] = {"label": f"{plural} in {YEARS} years", "value": f"{u['count']:,}", "tone": "habit", "icon": snap["_icon"]}
    return c


def snapshot(provider, cfg: dict) -> dict:
    scn = tp.pick_scenario(cfg)
    saver = random.Random(f"{dt.date.today()}-{scn['id']}").choice(NAMES)
    if provider is None:
        bars = read_json(CONFIG_DIR.parent.parent / "fixtures" / cfg["data"]["fixture"])["bars"]
    else:
        bars = provider.daily(tp.FUND, dt.date(dt.date.today().year - YEARS - 1, 1, 1).isoformat())
    snap = tp.analyze(scn, bars, saver)
    snap.update(provider="fixture" if provider is None else "eodhd", is_demo=provider is None)
    snap.update(extra_facts(snap, bars, scn))
    snap["_cards"] = cards(snap)
    snap["card_keys"] = {k: f"{v['label']}: {v['value']}" for k, v in snap["_cards"].items()}
    snap["session_date"] = dt.date.today().isoformat()
    return snap


llm_view = tp.llm_view


# ---------------------------------------------------------------- writer

CHAPTER_KINDS = ["cold_open", "chapter", "ending"]

OUTLINE_SCHEMA = {
    "type": "object",
    "properties": {
        "title": {"type": "string", "description": "YouTube title, max 70 characters"},
        "thumbnail_text": {"type": "string", "description": "2-4 words for the thumbnail"},
        "minutes": {"type": "integer", "description": "planned length, 5 to 20"},
        "why_this_length": {"type": "string"},
        "running_gag": {"type": "string"},
        "chapters": {"type": "array", "items": {"type": "object", "properties": {
            "kind": {"type": "string", "enum": CHAPTER_KINDS},
            "title": {"type": "string", "description": "chapter title for the screen and the description, max 40 characters"},
            "age_from": {"type": "integer"},
            "age_to": {"type": "integer"},
            "words": {"type": "integer", "description": "planned narration words for this chapter"},
            "plan": {"type": "string", "description": "what happens, which DATA it uses"},
            "opening_hook": {"type": "string"},
            "ends_with": {"type": "string", "description": "the open question that pulls into the next chapter (the ending: the callback)"}},
            "required": ["kind", "title", "age_from", "age_to", "words", "plan", "opening_hook", "ends_with"],
            "additionalProperties": False}},
        "description": {"type": "string", "description": "3-5 plain sentences for YouTube, before the chapter list"},
        "tags": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["title", "thumbnail_text", "minutes", "why_this_length", "running_gag", "chapters", "description", "tags"],
    "additionalProperties": False,
}


def _beat_schema(card_keys: list[str]) -> dict:
    return {
        "type": "object",
        "properties": {"beats": {"type": "array", "items": {"type": "object", "properties": {
            "narration": {"type": "string"},
            "visual": {"type": "string", "enum": VISUALS},
            "age": {"type": "integer"},
            "max_place": {"type": "string", "enum": SCENES},
            "sam_place": {"type": "string", "enum": SCENES},
            "max_action": {"type": "string", "enum": ACTIONS},
            "sam_action": {"type": "string", "enum": ACTIONS},
            "card": {"type": "string", "enum": ["none", *card_keys]}},
            "required": ["narration", "visual", "age", "max_place", "sam_place", "max_action", "sam_action", "card"],
            "additionalProperties": False}}},
        "required": ["beats"],
        "additionalProperties": False,
    }


BASE = """You write for "{channel}", a funny but factual YouTube channel. Max and Sam are twin brothers: they grew up in the same house and start at 25 with the same kind of job and the same pay. Then they make different money decisions. In DATA, the spender ({spender}) makes a choice that costs money every month (spender_habit); the saver ({saver}) takes the cheaper path and puts the difference into an S&P 500 index fund every month. We follow them from 25 to 45. The fund numbers are real history; the twins, their lives and the prices are made up.

This is a long video (16:9, 5-20 minutes), not a Short. It must feel like a story with a point, not a template: a warm, dry storyteller with good timing, small specific details, a running gag, real turning points from DATA (the biggest fall, the best and worst years, the "what if" versions). Both twins are likeable; the spender has fun and the story is not a lecture. Kind jokes only, never about groups of people.

HARD RULES (a draft that breaks one is rejected automatically)
- Every number must come from DATA, written as in DATA (money strings exactly). Do not compute new numbers. Ages and years from DATA are fine.
- The prices of the twins' choices are assumptions: say so ("say", "let's assume") the first time a price comes up and whenever the setup is repeated.
- No advice, predictions or promises: never "you should", "start investing", "will grow", "guaranteed", "get rich". Past results only; it is one hypothetical plan, not a recommendation of any fund.
- Say "an S&P 500 index fund" or "the fund", never a ticker or a brand. No real people, brands, shops or places."""

OUTLINE_SYSTEM = BASE + """

YOUR JOB NOW: plan the video.
- minutes: pick 5 to 20 from how much good material DATA really has. A thin story gets 5-7 minutes; never stretch. Narration runs about 140 words a minute, so the chapters' words must add up to about minutes x 140.
- chapters: first a cold_open (age_from = age_to = 25 is not required; it can flash forward), max 45 words: start with the strongest fact or image, no greeting, the hook lands in the first sentence. Then 4 to 9 chapters in age order covering 25 to 45, then one ending (age 45) with the reveal (fund value, put in, spent) and a callback to the cold open.
- Each chapter: its own opening hook, real material from DATA (by_age rows, the fall, calendar years, what_if versions, card_keys), and an ending that pulls into the next one.
- No template feel (YouTube does not pay for repetitive, mass-produced videos): build the chapters differently. One can be a what-if game, one a flash-forward, one a single day in each twin's life, one a race against the clock of the fall. Endings vary too: an open question at most twice in the whole video; otherwise a twist, a reveal of a number, a cut to the other twin, a line of dialogue.
- The running gag shows up in at most 4 chapters, in a new form each time; no catchphrase or refrain is repeated.
- Plan 2 or 3 mirror moments at real turning points (the fall, a big year, the reveal): both twins doing exactly the same thing at the same moment, twins being twins. Write them into those chapters' plans.
- Plan when the twins are together (birthdays, family dinners, helping each other move) and when they are apart; the picture changes with it.
- title: max 70 characters, curious and specific. thumbnail_text: 2-4 words. description: 3-5 plain sentences that say the result and that the prices are assumptions. tags: 6-10 plain words.
- Vary against RECENT TITLES."""

CHAPTER_SYSTEM = BASE + """

YOUR JOB NOW: write one chapter of the planned video as beats. A beat is one picture on screen while its narration is spoken.
- Each beat: 12 to 26 words of narration (about 6-10 seconds), made to be heard. Short sentences.
- visual for each beat:
  - "scene": the twins side by side (Max always on the left, Sam on the right), each in a place with an action. Places: apartment, office, cafe, bar, shop, street, kitchen, beach, storm, stage, park. Actions: idle, walk, sip, dance, phone, shop, cook, work, sleep, cheer, shock, facepalm, shrug, count, worry, relax. The action must match what the narration says. Put the spender in habit_scene when his choice happens, "storm" for the fall, "stage" for the big reveal.
  - "chart": the fund and the spending drawn up to this beat's age. Use it when the narration talks about how the money grew or fell.
  - "ledger": the two twins' totals at this beat's age (the by_age row). Only for an age that has a by_age row.
  - "card": one big number from card_keys; set card to its key. The narration must say that number.
  Same place for both twins = they are together, shown side by side in one shared place (birthdays, family dinners, a walk); different places = a split screen of two lives. Use both, following the story.
  A mirror moment (if the plan has one): a scene beat where both twins have the same action; say it in the narration.
  Set card to "none" unless visual is "card". Fill the place and action fields for every beat (they are ignored for non-scene beats).
- age: the twins' age in that beat; rising through the chapter, within the chapter's ages. A money number in a scene or ledger beat must be from the by_age row for that age (or a card key, or the fall).
- Mix the visuals: mostly scenes, a chart, ledger or card every few beats; never three of the same non-scene visual in a row. Change places or actions from one scene beat to the next.
- Do not reuse a joke line or a sentence pattern from earlier in the plan; no "At N, X's fund is $Y" line in every chapter.
- Hit the chapter's planned words within about 15 percent. Start with the chapter's opening hook; end with its open question (the ending: the callback)."""


def _plan_text(outline: dict) -> str:
    return "\n".join(f"{i}. [{c['kind']}] {c['title']} (ages {c['age_from']}-{c['age_to']}, ~{c['words']} words): {c['plan']}"
                     for i, c in enumerate(outline["chapters"]))


def _outline(snap: dict, cfg: dict, history: list[str], feedback: list[str]) -> dict:
    fb = ("\nYOUR PREVIOUS PLAN WAS REJECTED. Fix these problems:\n- " + "\n- ".join(feedback) + "\n") if feedback else ""
    prompt = (f"DATA (JSON):\n{json.dumps(llm_view(snap), indent=1)}\n\nRECENT TITLES:\n"
              + ("\n".join(f"- {t}" for t in history[-15:]) or "- (none yet)") + f"\n{fb}\nPlan the video now.")
    return llm.structured(system=OUTLINE_SYSTEM.format(**_names(snap, cfg)), prompt=prompt, schema=OUTLINE_SCHEMA,
                          model=cfg["llm"]["writer_model"], backend=cfg["llm"]["backend"], effort="high")


def _names(snap: dict, cfg: dict) -> dict:
    return {"channel": cfg["channel_name"], "saver": snap["saver"], "spender": snap["spender"]}


def _write_chapter(snap: dict, cfg: dict, outline: dict, i: int, feedback: list[str] | None = None,
                   previous: dict | None = None, others: dict[int, dict] | None = None) -> dict:
    ch = outline["chapters"][i]
    fb = ""
    if others:
        fb += ("\nTHE OTHER CHAPTERS, ALREADY WRITTEN. Do not repeat their lines, jokes, refrains or the way they are "
               "built; continue the story from them:\n"
               + "\n".join(f"[{k}. {c['title']}] " + " ".join(b["narration"] for b in c["beats"]) for k, c in sorted(others.items()))
               + "\n")
    if feedback:
        fb += ("\nYOUR PREVIOUS VERSION OF THIS CHAPTER WAS REJECTED. Fix these problems and keep what worked:\n- "
              + "\n- ".join(feedback) + "\nPrevious version:\n" + json.dumps(previous, indent=1) + "\n")
    prompt = (f"DATA (JSON):\n{json.dumps(llm_view(snap), indent=1)}\n\nTHE PLAN (title: {outline['title']}; "
              f"running gag: {outline['running_gag']}):\n{_plan_text(outline)}\n\nWRITE CHAPTER {i}: {json.dumps(ch)}\n{fb}\n"
              "Write it now.")
    out = llm.structured(system=CHAPTER_SYSTEM.format(**_names(snap, cfg)), prompt=prompt,
                         schema=_beat_schema(list(snap["_cards"])), model=cfg["llm"]["writer_model"],
                         backend=cfg["llm"]["backend"], effort="medium")
    return {"title": ch["title"], "kind": ch["kind"], "beats": out["beats"]}


def check_outline(o: dict) -> list[str]:
    out = []
    kinds = [c["kind"] for c in o["chapters"]]
    if not kinds or kinds[0] != "cold_open" or kinds[-1] != "ending" or kinds.count("cold_open") != 1 or kinds.count("ending") != 1:
        out.append("Chapters must be one cold_open first, then chapters, then one ending last")
    if not 4 <= kinds.count("chapter") <= 9:
        out.append(f"Use 4 to 9 middle chapters; got {kinds.count('chapter')}")
    if not 5 <= o["minutes"] <= 20:
        out.append("minutes must be 5 to 20")
    words = sum(c["words"] for c in o["chapters"])
    if abs(words - o["minutes"] * WPM) > 0.15 * o["minutes"] * WPM:
        out.append(f"The chapters plan {words} words but {o['minutes']} minutes is about {o['minutes'] * WPM}")
    if len(o["title"]) > 75:
        out.append("Title is over 70 characters")
    if any(len(c["title"]) > 44 for c in o["chapters"]):
        out.append("A chapter title is over 40 characters")
    return out


def _check_chapter(ch: dict, plan: dict, snap: dict) -> list[str]:
    out = []
    beats = ch["beats"]
    if not beats:
        return ["The chapter has no beats"]
    words = sum(len(b["narration"].split()) for b in beats)
    if plan["kind"] == "cold_open" and words > 50:
        out.append(f"The cold open is {words} words; max 45 (about 20 seconds)")
    elif abs(words - plan["words"]) > max(25, 0.2 * plan["words"]):
        out.append(f"The chapter is {words} words; the plan says {plan['words']}")
    for k, b in enumerate(beats):
        n = len(b["narration"].split())
        if n < 8 or n > 32:
            out.append(f"Beat {k} has {n} words; use 12 to 26")
        if b["visual"] == "card" and b["card"] not in snap["_cards"]:
            out.append(f"Beat {k} is a card but card '{b['card']}' is not a card key")
        core = snap["_cards"].get(b["card"], {}).get("value", "").strip("−+%x")
        if b["visual"] == "card" and core and core not in b["narration"]:
            out.append(f"Beat {k} shows the card {snap['_cards'][b['card']]['value']} but the narration does not say it")
        if b["visual"] == "ledger" and b["age"] not in {r["age"] for r in snap["by_age"]}:
            out.append(f"Beat {k} is a ledger at age {b['age']}, which has no by_age row")
        if not START_AGE <= b["age"] <= END_AGE:
            out.append(f"Beat {k} has age {b['age']}; use {START_AGE} to {END_AGE}")
    if plan["kind"] != "cold_open":
        ages = [b["age"] for b in beats]
        if any(b2 < b1 for b1, b2 in zip(ages, ages[1:])):
            out.append(f"Ages must not go down inside the chapter; got {ages}")
    vis = [b["visual"] for b in beats]
    for a, b, c in zip(vis, vis[1:], vis[2:]):
        if a == b == c != "scene":
            out.append(f"Three '{a}' beats in a row; mix in scenes")
            break
    rows = {r["age"]: r for r in snap["by_age"]}
    allowed = {snap["spend_per_month"], snap["invest_per_month"]} | {c["value"] for c in snap["_cards"].values()}
    allowed |= {v for v in all_strings(snap["what_if"])}
    for k, b in enumerate(beats):
        if plan["kind"] == "ending":
            break
        ok = allowed | {v for v in rows.get(b["age"], {}).values() if isinstance(v, str)}
        for m in re.finditer(r"\$\d{1,3}(?:,\d{3})*(?:\.\d+)?(?: million)?", b["narration"]):
            if m.group(0) not in ok:
                out.append(f"{m.group(0)} in beat {k} (age {b['age']}) is not in the by_age row for age {b['age']}, a card or what_if; "
                           "the screen shows that row")
    return out


def _all_text(script: dict) -> list[str]:
    return [script["title"], script["thumbnail_text"], script["description"],
            *(b["narration"] for ch in script["chapters"] for b in ch["beats"]),
            *(ch["title"] for ch in script["chapters"])]


def _check_numbers(texts: list[str], snap: dict) -> list[str]:
    view = llm_view(snap)
    values = list(all_numbers(view))
    literals: set[float] = {1.0, 2.0, 500.0, float(YEARS), *map(float, range(START_AGE, END_AGE + 1)),
                            *map(float, range(snap["start_year"], snap["end_year"] + 1))}
    for s in all_strings(view):
        for m in NUM_RE.finditer(s):
            literals.add(float(m.group(1).replace(",", "") + ("." + m.group(2) if m.group(2) else "")))
    out = []
    for text in texts:
        for m in NUM_RE.finditer(text):
            dec = m.group(2) or ""
            value = float(m.group(1).replace(",", "") + ("." + dec if dec else ""))
            if not number_ok(value, len(dec), values, literals):
                out.append(f"Number '{m.group(0)}' in \"{text[:80]}\" is not in DATA")
    return out


def _check_words(texts: list[str]) -> list[str]:
    out = []
    lowered = " ".join(texts).lower()
    for pat in RISKY:
        m = re.search(pat, lowered)
        if m:
            out.append(f"Advice/prediction wording not allowed: '{m.group(0)}'")
    if re.search(r"\bSPY\b", " ".join(texts)):
        out.append("Say 'an S&P 500 index fund', not the ticker")
    return out


def chapter_problems(script: dict, snap: dict) -> dict[int, list[str]]:
    """Problems per chapter index; -1 holds problems of the whole video."""
    probs: dict[int, list[str]] = {}
    for i, (ch, plan) in enumerate(zip(script["chapters"], script["outline"]["chapters"])):
        texts = [b["narration"] for b in ch["beats"]]
        p = _check_chapter(ch, plan, snap) + _check_numbers(texts, snap) + _check_words(texts)
        if p:
            probs[i] = list(dict.fromkeys(p))
    whole = _check_numbers([script["title"], script["thumbnail_text"], script["description"]], snap)
    whole += _check_words([script["title"], script["description"]])
    words = sum(len(b["narration"].split()) for ch in script["chapters"] for b in ch["beats"])
    target = script["outline"]["minutes"] * WPM
    if abs(words - target) > 0.2 * target:
        whole.append(f"The video is {words} words; {script['outline']['minutes']} minutes needs about {target}")
    narration = " ".join(b["narration"] for ch in script["chapters"] for b in ch["beats"])
    for name in NAMES:
        if name not in narration:
            whole.append(f"{name} is never named in the narration")
    if whole:
        probs[-1] = whole
    return probs


def _assemble(outline: dict, chapters: list[dict]) -> dict:
    segments = []
    for i, ch in enumerate(chapters):
        if i == 1:
            segments.append({"kind": "title", "narration": "", "silence": TITLE_CARD, "chapter": -1})
        for k, b in enumerate(ch["beats"]):
            segments.append({**b, "kind": f"{ch['kind']}:{i}", "chapter": i, "first": k == 0})
    return {"title": outline["title"], "thumbnail_text": outline["thumbnail_text"], "description": outline["description"],
            "tags": outline["tags"], "outline": outline, "chapters": chapters, "segments": segments}


_STATE: dict = {}


def write_script(snap: dict, cfg: dict, history_titles: list[str], feedback: list[str] | None = None) -> dict:
    """Outline, then chapters in parallel, then rewrite only the chapters with problems (twice at most).
    With feedback from the pipeline (critic or length), only the chapters it names are rewritten."""
    tagged = {}
    for f in feedback or []:
        m = re.search(r"\[chapter (\d+)\]", f)
        if m:
            tagged.setdefault(int(m.group(1)), []).append(f)
    if feedback and _STATE.get("outline") and (tagged or any("words" in f for f in feedback)):
        outline, chapters = _STATE["outline"], _STATE["chapters"]
        todo = tagged or {i: [f for f in feedback] for i in range(len(chapters)) if chapters[i]["kind"] == "chapter"}
    else:
        outline, problems = None, list(feedback or [])
        for _ in range(cfg["llm"]["max_attempts"]):
            print("   outline ...")
            outline = _outline(snap, cfg, history_titles, problems)
            problems = check_outline(outline)
            if not problems:
                break
            print("   outline rejected:", *problems, sep="\n   - ")
        print(f"   {outline['minutes']} min, {len(outline['chapters'])} parts: {outline['title']}")
        # one after another, so each chapter sees the ones before it and does not repeat them
        chapters = []
        for i in range(len(outline["chapters"])):
            print(f"   chapter {i} ...")
            chapters.append(_write_chapter(snap, cfg, outline, i, others=dict(enumerate(chapters))))
        todo = {}
    for _ in range(3):
        if todo:
            print(f"   rewriting chapters {sorted(todo)} ...")
            for i in sorted(todo):  # each rewrite sees all the other chapters as they are now
                others = {k: c for k, c in enumerate(chapters) if k != i}
                chapters[i] = _write_chapter(snap, cfg, outline, i, todo[i], chapters[i], others)
        script = _assemble(outline, chapters)
        todo = {i: p for i, p in chapter_problems(script, snap).items() if i >= 0}
        if not todo:
            break
    _STATE.update(outline=outline, chapters=chapters)
    return _assemble(outline, chapters)


def check_script(script: dict, snap: dict, cfg: dict) -> list[str]:
    return [f"[chapter {i}] {p}" if i >= 0 else p for i, ps in sorted(chapter_problems(script, snap).items()) for p in ps]


CRITIC_SCHEMA = {
    "type": "object",
    "properties": {
        "verdict": {"type": "string", "enum": ["pass", "revise"]},
        "issues": {"type": "array", "items": {"type": "object", "properties": {
            "severity": {"type": "string", "enum": ["high", "low"]},
            "chapter": {"type": "integer", "description": "chapter index, or -1 for the title/description"},
            "problem": {"type": "string"}}, "required": ["severity", "chapter", "problem"], "additionalProperties": False}},
    },
    "required": ["verdict", "issues"],
    "additionalProperties": False,
}

CRITIC_SYSTEM = """You are the accuracy and tone editor for a long, funny personal-finance video about two fictional twin brothers.
Check the TEXT against DATA. Mark an issue "high" if:
- a number, date, age or result is not in DATA, or the saver/spender roles are swapped;
- a price of the twins' choices is presented as a fact instead of an assumption;
- it gives investment advice, a prediction or a promise ("you should", "will", "guaranteed");
- a joke is mean, or about a group of people;
- a chapter repeats another chapter almost word for word, or the video feels like a template (every chapter built the same way).
Mark "low" for style problems and scenes that do not fit the words. Give the chapter index of each issue (-1 for title or description). verdict = "revise" only if there is at least one high issue."""


def critic_review(snap: dict, script: dict, cfg: dict) -> dict:
    demo = ("NOTE: this is a pipeline test on fictional demo prices; the video is watermarked DEMO and never "
            "published. Do not flag the demo status itself.\n\n" if snap.get("is_demo") else "")
    shown = {"title": script["title"], "description": script["description"],
             "chapters": [{"index": i, "title": c["title"], "narration": " ".join(b["narration"] for b in c["beats"])}
                          for i, c in enumerate(script["chapters"])]}
    r = llm.structured(system=CRITIC_SYSTEM, prompt=f"{demo}DATA:\n{json.dumps(llm_view(snap), indent=1)}\n\nTEXT:\n"
                       f"{json.dumps(shown, indent=1)}", schema=CRITIC_SCHEMA, model=cfg["llm"]["critic_model"],
                       backend=cfg["llm"]["backend"], effort="medium")
    for i in r["issues"]:  # the pipeline only sees "problem": tag it so only that chapter is rewritten
        if i["chapter"] >= 0:
            i["problem"] = f"[chapter {i['chapter']}] {i['problem']}"
    return r


# ---------------------------------------------------------------- output

def _stamp(sec: float) -> str:
    s = int(sec)
    return f"{s // 3600}:{s % 3600 // 60:02d}:{s % 60:02d}" if s >= 3600 else f"{s // 60:02d}:{s % 60:02d}"


def chapter_starts(script: dict, timings: dict) -> list[tuple[float, str]]:
    out = []
    for seg, t in zip(script["segments"], timings["segments"]):
        if seg.get("first"):
            out.append((0.0 if not out else t["start"], script["chapters"][seg["chapter"]]["title"]))
    return out


def build_description(script: dict, snap: dict, cfg: dict, timings: dict | None = None) -> str:
    lines = [script["description"], ""]
    if timings:
        lines += ["Chapters:", *(f"{_stamp(t)} {title}" for t, title in chapter_starts(script, timings)), ""]
    lines += [
        "Assumptions: " + "; ".join(snap["assumptions"]) + ".",
        f"Fund: {'EODHD' if snap['provider'] == 'eodhd' else 'DEMO'} end-of-day prices for an S&P 500 index fund (SPY), "
        f"{snap['start_month']} to {snap['end_date']}. " + snap["basis"],
        "The \"what if\" versions use the same prices and the same monthly amount.",
        "Max and Sam are fictional twins. Past performance does not predict future results. Not a recommendation of "
        "any fund.",
        "",
        cfg["owner_disclosure"],
        "Script drafted with AI assistance (Claude) from the data above and reviewed by a human before publishing. "
        "Voice is synthetic (AI). Characters, animation and music made in code.",
        "For information and entertainment only. Not financial advice.",
        "",
        "#personalfinance #investing #moneytwins",
    ]
    return "\n".join(lines)


def build_props(job_id: str, snap: dict, script: dict, timings: dict, cfg: dict) -> dict:
    seg_t = timings["segments"]
    segments = []
    for i, (t, x) in enumerate(zip(seg_t, script["segments"])):
        end = seg_t[i + 1]["start"] if i + 1 < len(seg_t) else timings["duration"]
        ch = script["chapters"][x["chapter"]] if x["chapter"] >= 0 else None
        segments.append({
            "kind": "title" if x["kind"] == "title" else ch["kind"], "start": 0.0 if i == 0 else t["start"], "end": end,
            "chapter": x["chapter"], "chapterTitle": ch["title"] if ch else "", "first": bool(x.get("first")),
            "visual": x.get("visual", "title"), "age": x.get("age", START_AGE), "card": x.get("card", "none"),
            "maxPlace": x.get("max_place", "park"), "samPlace": x.get("sam_place", "park"),
            "maxAction": x.get("max_action", "idle"), "samAction": x.get("sam_action", "idle")})
    v = snap["_values"]
    s, p = snap["saver"], snap["spender"]
    return {
        "channelName": cfg["channel_name"],
        "title": script["title"],
        "thumbText": script["thumbnail_text"],
        "isDemo": bool(snap.get("is_demo")),
        "audioSrc": f"jobs/{job_id}/voice.wav",
        "durationSec": timings["duration"],
        "segments": segments,
        "chapterCount": sum(1 for c in script["chapters"] if c["kind"] == "chapter"),
        "captions": caption_groups(timings["words"], max_words=8),
        "saver": s, "spender": p,
        "icon": snap["_icon"],
        "habitScene": snap["habit_scene"],
        "spendLabel": snap["spender_habit"], "saveLabel": snap["saver_habit"],
        "spendPerMonth": snap["spend_per_month"], "investPerMonth": snap["invest_per_month"],
        "startAge": START_AGE, "startYear": snap["start_year"], "endAge": END_AGE,
        "series": snap["_series"],
        "cards": snap["_cards"],
        "final": {"value": snap[f"{s}_fund_value"], "putIn": snap[f"{s}_put_in"], "spent": snap[f"{p}_spent"],
                  "valueNum": v["value"], "spentNum": v["spent"]},
        "fall": ({"label": f"Fund −{snap['fund_biggest_fall']['fund_fall_pct']}%", "date": snap["fund_biggest_fall"]["to"]}
                 if snap["fund_biggest_fall"] else None),
        "footer": ("Hypothetical · fund prices: EODHD, SPY adjusted for dividends · prices of the twins' choices are "
                   "assumptions · not adjusted for inflation · not advice") if snap["provider"] == "eodhd" else "DEMO prices",
    }


CHECKLIST = [
    "- [ ] Fund value, put in, spent and the what-ifs match data.json",
    "- [ ] Prices of the twins' choices are said as assumptions",
    "- [ ] It feels like a story, not a template; jokes land and nobody real is mocked",
    "- [ ] Chapters in the description match the video; thumbnail readable",
    "- [ ] Pictures fit the narration; subtitles readable (see frames/)",
]

archive_script = tp.archive_script


def review_lines(script: dict) -> list[str]:
    lines = [f"Planned length: {script['outline']['minutes']} min ({script['outline']['why_this_length']})",
             f"Running gag: {script['outline']['running_gag']}", f"Thumbnail text: {script['thumbnail_text']}", ""]
    for i, ch in enumerate(script["chapters"]):
        lines += [f"### {i}. {ch['title']} ({ch['kind']})", ""]
        for b in ch["beats"]:
            pic = (f"card {b['card']}" if b["visual"] == "card" else
                   f"Max {b['max_place']}/{b['max_action']}, Sam {b['sam_place']}/{b['sam_action']}" if b["visual"] == "scene"
                   else b["visual"])
            lines.append(f"- *(age {b['age']}; {pic})* {b['narration']}")
        lines.append("")
    return lines
