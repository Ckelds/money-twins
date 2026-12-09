"""Format "two-paths": Max and Sam start at 25 with the same money. One spends it on a habit every month, the other
puts it into an S&P 500 index fund. Twenty years later we see where each of them stands.

The habit and its price are assumptions, said out loud as assumptions. By default Claude invents a new pair of life
choices for every video (invent_scenario; code computes the amounts), with the story bank (config/scenarios.json) as
the fallback and for --topic.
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
NAMES = ("Max", "Sam")
SCENARIOS = CONFIG_DIR.parent / "scenarios.json"
USED = HISTORY_DIR / "two-paths" / "used.json"


def r3(x: float) -> float:
    """Round like a person would over 10-20 years of nominal dollars: three significant figures from $1,000 up
    ($12,757 -> $12,800; $417,504 -> $418,000). Owner's audit, 8 Dec 2026: no figures to the dollar."""
    if abs(x) < 1000:
        return round(x)
    d = 10 ** (len(str(int(abs(x)))) - 3)
    return round(x / d) * d


def money(x: float) -> str:
    if x >= 1e6:
        return f"${r3(x) / 1e6:.2f} million"
    return f"${r3(x):,.0f}"


def _per_month(x: float) -> str:  # a stated assumption: exact
    return f"${x:,.0f}" if x == int(x) else f"${x:,.2f}"


# ---------------------------------------------------------------- data

def pick_scenario(cfg: dict) -> dict:
    pool = read_json(SCENARIOS)["scenarios"] + _invented() + _planned()
    wanted = cfg["data"].get("topic")
    if wanted == "last":  # the topic used most recently (e.g. by today's long video), for a matching Short
        used = read_json(USED) if USED.exists() else {}
        if not used:
            raise SystemExit("No topic has been used yet")
        wanted = max(reversed(list(used)), key=used.get)  # on a tie, the one added last
    if wanted:
        match = [s for s in pool if s["id"] == wanted]
        if not match:
            raise SystemExit(f"Unknown scenario {wanted}; see config/scenarios.json")
        return match[0]
    planned = next_planned(cfg)
    if planned:
        return planned
    if cfg["data"].get("invent_topics"):
        try:  # the period first, then a topic that fits it
            k = random.Random(dt.date.today().isoformat()).randrange(len(WINDOWS))
            start, years = WINDOWS[k]
            return invent_scenario(cfg, pool, period_start=start, years=years)
        except llm.LLMError as e:
            print(f"  ! could not invent a new topic ({e}); using the story bank")
    used = read_json(USED) if USED.exists() else {}
    rng = random.Random(dt.date.today().isoformat())
    return min(pool, key=lambda s: (used.get(s["id"], "0000"), rng.random()))  # never used first, then the oldest


PLAN = CONFIG_DIR.parent / "topic-plan.json"  # config/topic-plan.json: topics prepared ahead (scripts/plan_topics.py)


def _planned() -> list[dict]:
    if not PLAN.exists():
        return []
    plan = read_json(PLAN)
    return [x["scenario"] for x in plan.get("slots", []) + plan.get("buffer", [])]


def next_planned(cfg: dict) -> dict | None:
    """The next planned topic for this channel's format that no video has used yet (slots in order, then the buffer)."""
    if not PLAN.exists():
        return None
    kind = "long" if cfg.get("format") == "twins-long" else "short"
    plan = read_json(PLAN)
    used = read_json(USED) if USED.exists() else {}
    for slot in plan.get("slots", []) + plan.get("buffer", []):
        if slot.get("format", kind) == kind and slot["scenario"]["id"] not in used:
            print(f"   planned topic for {slot.get('date', 'the buffer')}: {slot['scenario']['spend_label']} / {slot['scenario']['save_label']}")
            return slot["scenario"]
    return None


# ---------------------------------------------------------------- new topics, invented by Claude
# Claude only picks the choice, the item and its price; code works out the monthly amounts and writes the assumption
# sentences, so the arithmetic on screen is always right. A second pass checks that the prices are realistic.

INVENTED = HISTORY_DIR / "two-paths" / "invented.json"
TOPIC_ICONS = ["coffee", "party", "phone", "car", "food", "tv", "ticket", "bag", "game", "plane", "mug", "pan",
               "laptop", "boarding_pass", "guitar", "binder", "gift", "suitcase", "ring", "book", "cookie", "house_key",
               "cake", "bus", "train", "watch"]  # drawn in video/src/Objects.tsx; no generic "calendar" (it stood in for too many topics)
PER_MONTH = {"day": 30, "workday": 21, "week": 52 / 12, "month": 1, "year": 1 / 12}
PER_TEXT = {"day": "a day", "workday": "every workday", "week": "a week", "month": "a month", "year": "a year"}
TIMES_TEXT = {1: "once", 2: "twice"}

_COST = {"type": "object", "properties": {
    "item": {"type": "string", "description": "what is bought, singular with an article, e.g. 'a takeaway coffee'"},
    "price": {"type": "number", "description": "US dollars for one item: a realistic typical US price in the story's START YEAR, in that year's dollars"},
    "times": {"type": "integer", "description": "how many items per period"},
    "per": {"type": "string", "enum": list(PER_MONTH)}},
    "required": ["item", "price", "times", "per"], "additionalProperties": False}

TOPIC_SCHEMA = {
    "type": "object",
    "properties": {
        "id": {"type": "string", "description": "short kebab-case id, e.g. 'downtown-apartment'"},
        "icon": {"type": "string", "enum": TOPIC_ICONS},
        "habit_scene": {"type": "string", "enum": [s for s in ("apartment", "office", "cafe", "bar", "shop", "street",
                                                             "kitchen", "beach", "park")]},
        "spend_label": {"type": "string", "description": "the spender's choice for the screen, max 40 characters"},
        "save_label": {"type": "string", "description": "the saver's choice for the screen, max 40 characters"},
        "spend": _COST,
        "save_cost": {**_COST, "description": "what the saver's cheaper path costs; price 0 if it costs nothing"},
        "existed_since": {"type": "integer", "description": "the year the spender's choice became common in the US (be honest; it must be at or before the start year)"},
        "switch_why": {"type": "string", "description": "only when the story is a SWITCH: the concrete life reason the spender changes his mind at the switch age; else empty"},
    },
    "required": ["id", "icon", "habit_scene", "spend_label", "save_label", "spend", "save_cost", "existed_since", "switch_why"],
    "additionalProperties": False,
}

TOPIC_SYSTEM = """You invent the next story for "{channel}", a funny but factual YouTube Shorts channel about twin brothers, Max and Sam. At 25 they have the same kind of job and the same pay. Then they make very different choices in life. One choice costs money every month; the other twin picks a cheaper path and puts the difference into an S&P 500 index fund every month. Years later we see where each of them stands. Each story is set in real years (START YEAR to END YEAR below), so the choice must belong to those years.

Invent ONE new pair of choices. Think wider than small habits: where they live, how they get around, how they eat, upgrades, hobbies, holidays, pets, gadgets, going out, memberships, collecting things. Both paths must be normal, legal and likeable: the spender enjoys his choice and is not stupid for it. No health shaming, no addictions, nothing about groups of people, no real brands, shops or products.

Rules
- It must be clearly different from every topic in ALREADY USED, and its icon should differ from theirs where another fits.
- It must fit its years: a choice that existed and was common in the US in the START YEAR and was still around through the END YEAR, priced in START YEAR dollars. No anachronisms (for example: no smartphones or app subscriptions before 2008, no video streaming before 2007, no rideshare before 2012, no meal-kit boxes before 2013, no coworking desks before 2008, no language apps before 2012). Ordinary things of the time are good (a pager in 1995, a gym membership, a car lease, a weekly takeaway, cable TV, film for a camera). existed_since: the honest year it became common.
- spend: the spender's item, its price and how often. save_cost: the saver's cheaper version (price 0 if it is free). Use realistic, typical US prices of the START YEAR in that year's dollars; round prices (e.g. 5.50, 15, 1200). The spender's choice should come to roughly $40 to $1,000 a month, and the saver must keep at least $25 a month for the fund.
- Use per "year" with times 1 for things bought once a year or less often written as a yearly cost.
- If both twins need the thing anyway (a home, a car, food), spend is only the EXTRA the spender pays for his upgrade (e.g. "the extra rent for a studio of his own" at $600 a month, or "the extra cost of a new-car lease over a used car") and save_cost has price 0. The video says how much he spent in total, so that total must be the extra, not the whole rent.
- spend_label and save_label are short and concrete, like "Takeaway coffee every workday" and "Coffee at home, invests the difference". Max 40 characters each.
- icon: the drawing that best shows the spender's choice. habit_scene: where the spending happens."""

TOPIC_CRITIC = """You check a story idea for a kind, factual personal-finance video set in real years (START YEAR to END YEAR). Mark an issue "high" if:
- the spender's choice or the saver's cheaper version did not exist, or was not common in the US, in the START YEAR (an anachronism), or was gone long before the END YEAR;
- a price is not a realistic typical US price in the START YEAR (in that year's dollars), or the saver's cheaper version is not realistic;
- the topic mocks a group of people, shames health or looks, involves an addiction, something illegal, gambling as a good idea, or names a real brand, shop or product;
- the topic is basically the same as one in ALREADY USED;
- the labels do not match the items;
- spend counts something both twins pay anyway (the whole rent, the whole car, all food) instead of only the extra.
Mark "low" for anything else. verdict = "revise" only if there is at least one high issue."""


def _invented() -> list[dict]:
    return read_json(INVENTED)["scenarios"] if INVENTED.exists() else []


def _cost_text(c: dict) -> str:
    times = TIMES_TEXT.get(c["times"], f"{c['times']} times")
    if c["times"] == 1 and c["per"] in ("month", "year"):
        return f"{c['item']} at {_per_month(c['price'])} {PER_TEXT[c['per']]}"
    if c["per"] == "workday":
        return f"{c['item']} at {_per_month(c['price'])} every workday (21 a month)"
    return f"{c['item']} at {_per_month(c['price'])}, {times} {PER_TEXT[c['per']]}"


def scenario_from_topic(t: dict) -> dict:
    """Turn Claude's idea into a story-bank scenario: amounts and assumption sentences are computed here."""
    monthly = lambda c: round(c["price"] * c["times"] * PER_MONTH[c["per"]], 2)  # noqa: E731
    spend, alt = monthly(t["spend"]), monthly(t["save_cost"])
    invest = round(spend - alt, 2)
    def line(c: dict, total: float) -> str:
        monthly_already = c["times"] == 1 and c["per"] == "month"
        return _cost_text(c) if monthly_already else f"{_cost_text(c)} = {_per_month(total)} a month"
    if t["save_cost"]["price"] > 0:
        second = f"{line(t['save_cost'], alt)}, so {_per_month(invest)} a month goes into the fund"
    else:
        second = f"the same {_per_month(invest)} a month goes into the fund"
    return {"id": t["id"], "icon": t["icon"], "spend_label": t["spend_label"], "spend_monthly": spend,
            "save_label": t["save_label"], "invest_monthly": invest, "habit_scene": t["habit_scene"],
            "assumptions": [line(t["spend"], spend), second], "invented": True,
            "unit": t["spend"]["item"], "units_per_month": t["spend"]["times"] * PER_MONTH[t["spend"]["per"]]}


def check_topic(t: dict, scn: dict, pool: list[dict]) -> list[str]:
    problems = []
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", t["id"]) or t["id"] in {s["id"] for s in pool}:
        problems.append(f"id '{t['id']}' must be new and in kebab-case")
    for key in ("spend_label", "save_label"):
        if len(t[key]) > 42:
            problems.append(f"{key} is {len(t[key])} characters; max 40")
    for key in ("spend", "save_cost"):
        if t[key]["price"] < 0 or t[key]["times"] < 1:
            problems.append(f"{key}: price must be 0 or more and times at least 1")
    if t["spend"]["price"] <= 0:
        problems.append("spend.price must be more than 0")
    if not 40 <= scn["spend_monthly"] <= 1000:
        problems.append(f"The spender's choice is {_per_month(scn['spend_monthly'])} a month; keep it between $40 and "
                        "$1,000 (for a home, car or food, count only the extra cost of his upgrade)")
    if scn["invest_monthly"] < 25:
        problems.append(f"The saver only keeps {_per_month(scn['invest_monthly'])} a month; make the gap at least $25")
    return problems


# One life area per day (picked by date and channel), so the first idea is not always the same one.
AREAS = ["where they live", "how they get around", "food and drink", "phones, gadgets and screens", "holidays and travel",
         "hobbies and collecting", "pets", "going out and nightlife", "clothes and looks", "memberships and subscriptions",
         "home and furniture", "gifts and celebrations", "sports and fitness", "learning and side projects",
         "convenience services", "music, games and entertainment"]


def invent_scenario(cfg: dict, pool: list[dict], area: str | None = None, hint: str = "", period_start: str | None = None,
                    years: int = YEARS, engine: str = "habit") -> dict:
    """period_start ("YYYY-MM") and years come first (the story's stretch of history); the topic is invented to fit
    them. engine "switch": the spender changes his mind half way (the topic gives the reason)."""
    area = area or random.Random(f"{dt.date.today()}-{cfg['id']}").choice(AREAS)
    used = "\n".join(f"- {s['id']}: {s['spend_label']} / {s['save_label']} (icon {s.get('icon', '')})"
                     + (f" | switch: {s['switch_label']}" if s.get("switch_label") else "") for s in pool) or "- (none yet)"
    start = int((period_start or f"{dt.date.today().year - years - 1}-01")[:4])
    when = f"START YEAR: {start}\nEND YEAR: {start + years}\n"
    if engine == "switch":
        when += ("THIS STORY IS A SWITCH: the spender changes his mind half way, stops his choice and from then puts the same "
                 "money into the fund too. Give the concrete life reason in switch_why (a new baby, a health scare in the family, "
                 "a friend's story, a move); it must be kind and believable, and a different reason from every switch in ALREADY USED. "
                 "The family is fixed: the twins, their mom, each twin's partner and kid; they have no other siblings. Do not name the twins in switch_why (say 'he'): which twin spends is decided later.\n")
    system = TOPIC_SYSTEM.format(channel=cfg["channel_name"])
    feedback: list[str] = []
    for attempt in range(1, cfg["llm"]["max_attempts"] + 1):
        print(f"   inventing a topic (attempt {attempt}) ...")
        fb = ("\nYOUR PREVIOUS IDEA WAS REJECTED. Fix these problems:\n- " + "\n- ".join(feedback) + "\n") if feedback else ""
        t = llm.structured(system=system, prompt=f"{when}\nALREADY USED:\n{used}\n\nAREA OF LIFE FOR THIS ONE: {area}\n{hint}\n{fb}\n"
                           "Invent the next topic now.",
                           schema=TOPIC_SCHEMA, model=cfg["llm"]["writer_model"], backend=cfg["llm"]["backend"],
                           effort="medium")
        scn = scenario_from_topic(t)
        scn.update(years=years, existed_since=t["existed_since"])
        if period_start:
            scn["period_start"] = period_start
        if engine == "switch":
            scn.update(switch_month=(years * 12) // 2, switch_label=t["switch_why"])
        feedback = check_topic(t, scn, pool)
        if t["existed_since"] > start:
            feedback.append(f"The choice became common in {t['existed_since']}, after the story starts ({start}); pick one that existed in {start}")
        if engine == "switch" and len(t["switch_why"].split()) < 3:
            feedback.append("switch_why must give the concrete life reason for the switch")
        if not feedback:
            review = llm.structured(system=TOPIC_CRITIC,
                                    prompt=f"{when}\nALREADY USED:\n{used}\n\nIDEA:\n{json.dumps(scn, indent=1)}",
                                    schema=CRITIC_SCHEMA, model=cfg["llm"]["critic_model"],
                                    backend=cfg["llm"]["backend"], effort="medium")
            feedback = [f"Editor: {i['problem']}" for i in review["issues"] if i["severity"] == "high"]
        if not feedback:
            print(f"   new topic: {scn['spend_label']} / {scn['save_label']}")
            return scn
        print("   rejected:", *feedback, sep="\n   - ")
    raise llm.LLMError("no topic passed the checks")


# Stretches of market history a long story can cover: (first month, years). They differ in length (10, 15, 20 years)
# and about half start after 2008, so the 2008 crash is not every video's climax (COVID in 2020, 2022, the 2011 dip,
# the dot-com bust). A window needs fund prices up to its last month (data until late 2026).
WINDOWS = [("1995-01", 20), ("2010-01", 15), ("2000-01", 20), ("2015-01", 10), ("2006-01", 20), ("2012-06", 10),
           ("1997-01", 20), ("2009-03", 15), ("2003-03", 20), ("2016-01", 10), ("1999-01", 20), ("2011-01", 15),
           ("2013-01", 10), ("2004-06", 20), ("2008-01", 15), ("2001-06", 20), ("2014-06", 10), ("2005-06", 15)]

PLANS = {
    "steady": "puts the money into the fund every month for the whole story, whatever happens",
    "panic_sell": "puts the money into the fund every month, but sells everything at the bottom of the fund's biggest fall and keeps every later month as cash",
    "pause_in_fall": "puts the money into the fund every month, but stops buying while the fund falls (from its top to its bottom) and keeps those months as cash",
    "late_start": "spends the money too for the first 5 years, and only starts putting it into the fund at 30",
}


def window(scn: dict, bars: list[dict]) -> tuple[dt.date, list[dict]]:
    """The months of the story (scn["years"], default 20): from the scenario's period_start ("YYYY-MM") if the data
    covers it, else the months up to the latest price."""
    years = int(scn.get("years") or YEARS)
    end = dt.date.fromisoformat(bars[-1]["date"])
    first = dt.date(end.year - years + end.month // 12, end.month % 12 + 1, 1)
    want = scn.get("period_start")
    if want:
        f = dt.date(int(want[:4]), int(want[5:7]), 1)
        if bars[0]["date"] <= f.isoformat() and f <= first:
            first = f
        else:
            print(f"  ! no price data for a {years}-year story from {want}; using the latest {years} years")
    last = dt.date(first.year + years, first.month, 1)
    rows = [b for b in bars if first.isoformat() <= b["date"] < last.isoformat()]
    if not rows or rows[0]["date"][:7] != first.isoformat()[:7]:
        raise SystemExit("Not enough price history for the full period")
    return first, rows


def analyze(scn: dict, bars: list[dict], saver: str) -> dict:
    spender = NAMES[1] if saver == NAMES[0] else NAMES[0]
    first_month, rows = window(scn, bars)
    end = dt.date.fromisoformat(rows[-1]["date"])
    plan = scn.get("plan", "steady") if scn.get("plan", "steady") in PLANS else "steady"

    # the fund's biggest fall along the way (daily adjusted prices)
    peak, best = rows[0], None
    for r in rows:
        if r["adj"] > peak["adj"]:
            peak = r
        drop = 1 - r["adj"] / peak["adj"]
        if best is None or drop > best[0]:
            best = (drop, peak["date"], r["date"])
    fall = None
    if best and best[0] >= 0.2:
        fall = {"fund_fall_pct": round(best[0] * 100), "from": best[1], "to": best[2],
                "from_label": f"{dt.date.fromisoformat(best[1]):%B %Y}", "to_label": f"{dt.date.fromisoformat(best[2]):%B %Y}"}
    if plan in ("panic_sell", "pause_in_fall") and not fall:
        plan = "steady"

    # the saver's plan, month by month: buy, keep as cash, or not save at all (late start); a sale at the bottom
    amt = scn["invest_monthly"]
    buys = [r for i, r in enumerate(rows) if i == 0 or r["date"][:7] != rows[i - 1]["date"][:7]]
    months = len(buys)
    # a choice paid for a limited time (a degree, a course) and a payback the spender invests (assumed, e.g. a raise)
    spend_months = int(scn.get("spend_months") or months)
    pay, pay_from = float(scn.get("payback_monthly") or 0), int(scn.get("payback_from_month") or months)
    # a mid-life switch: the spender changes his mind at switch_month, stops spending and from then puts the same
    # amount into the same fund (both twins invest from there; the saver goes on with his plan)
    switch = int(scn.get("switch_month") or 0)
    if switch:
        pay, pay_from = amt, switch
    spend_stop = min(spend_months, switch or months)
    series = []  # month-end values for the chart
    shares = cash = put = 0.0
    sp_shares = sp_put = 0.0
    sold, k = False, 0
    for i, r in enumerate(rows):
        if k < len(buys) and r["date"] == buys[k]["date"]:
            month = r["date"][:7]
            if pay and k >= pay_from:
                sp_shares += pay / r["adj"]
                sp_put += pay
            if k >= spend_months:
                pass  # the spending is over: neither twin has a difference to put away
            elif plan == "late_start" and k < 60:
                pass  # he spends it, like his twin
            elif sold or (plan == "pause_in_fall" and fall["from"][:7] <= month <= fall["to"][:7]):
                cash += amt
                put += amt
            else:
                shares += amt / r["adj"]
                put += amt
            k += 1
        if plan == "panic_sell" and not sold and r["date"] == fall["to"]:
            cash += shares * r["adj"]
            shares, sold = 0.0, True
        if i == len(rows) - 1 or rows[i + 1]["date"][:7] != r["date"][:7]:
            point = {"d": r["date"], "v": round(shares * r["adj"] + cash, 2), "p": put, "s": scn["spend_monthly"] * min(k, spend_stop)}
            if pay:
                point.update(sv=round(sp_shares * r["adj"], 2), sp=sp_put)
            series.append(point)
    value = shares * rows[-1]["adj"] + cash
    put_in = put
    spent = scn["spend_monthly"] * min(months, spend_stop)
    sp_value = sp_shares * rows[-1]["adj"]

    by_age = []  # one row per birthday; age counts the months since the first deposit at 25
    for i, p in enumerate(series):
        if (i + 1) % 12 == 0 or p is series[-1]:
            by_age.append({"age": START_AGE + (i + 1) // 12, "month": f"{dt.date.fromisoformat(p['d']):%B %Y}",
                           f"{saver}_fund_value": money(p["v"]), f"{saver}_put_in": money(p["p"]),
                           f"{spender}_spent": money(p["s"]), **({f"{spender}_fund_value": money(p["sv"])} if pay else {})})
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
        "years": months // 12,
        "months": months,
        "start_age": START_AGE,
        "end_age": START_AGE + months // 12,
        f"{saver}_put_in": money(put_in),
        f"{saver}_fund_value": money(value),
        f"{saver}_gain": f"${r3(value) - r3(put_in):,.0f}" if value >= put_in else None,  # from the rounded figures, so they add up
        f"{saver}_loss": f"${r3(put_in) - r3(value):,.0f}" if value < put_in else None,
        "saver_plan": PLANS[plan] if spend_months >= months else
            PLANS[plan] + f" (only while the spender pays for his choice: the first {spend_months} months)",
        **({"spender_payback": {"what": scn.get("payback_label", "what his choice pays back"), "per_month": _per_month(pay),
                                "from_age": START_AGE + pay_from // 12, "invested_in_the_same_fund": True},
            f"{spender}_fund_value": money(sp_value), f"{spender}_put_in_from_payback": money(sp_put)} if pay and not switch else {}),
        **({"spender_switch": {"at_age": START_AGE + switch // 12, "why": scn.get("switch_label", "he changes his mind"),
                               "stops_spending_and_invests_per_month": _per_month(amt), "invested_in_the_same_fund": True},
            f"{spender}_fund_value": money(sp_value), f"{spender}_put_in_after_switch": money(sp_put)} if switch else {}),
        "_plan": plan,
        "_window": [rows[0]["date"], rows[-1]["date"]],
        f"{saver}_value_times_put_in": round(value / put_in, 1),
        f"{spender}_spent": money(spent),
        "fund_biggest_fall": fall,
        "by_age": by_age,
        "habit_scene": scn["habit_scene"],
        "basis": "Hypothetical. S&P 500 index fund (SPY) prices adjusted for splits and dividends, dividends "
                 "reinvested, bought on the first trading day of each month. Not adjusted for inflation, taxes or fees.",
        "_series": series,
        "_values": {"value": value, "put_in": put_in, "spent": spent, "spender_value": sp_value},
        "_icon": scn["icon"],
        "_scenario": scn,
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
SCENES = ["apartment", "office", "cafe", "bar", "shop", "street", "kitchen", "beach", "storm", "stage", "park",
          "plane", "restaurant", "party", "wedding"]
ACTIONS = ["idle", "walk", "sip", "dance", "phone", "shop", "cook", "work", "sleep", "cheer", "shock", "facepalm",
           "shrug", "count", "worry", "relax", "talk", "think", "point", "wave", "laugh"]

SCHEMA = {
    "type": "object",
    "properties": {
        "title": {"type": "string", "description": "YouTube title, max 70 characters"},
        "hook_text": {"type": "string", "description": "On-screen line for the first seconds, max 8 words"},
        "segments": {"type": "array", "items": {"type": "object", "properties": {
            "kind": {"type": "string", "enum": KINDS},
            "age": {"type": "integer", "description": "Max and Sam's age in this scene"},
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

WRITER_SYSTEM = """You write a short animated story for "{channel}", a funny but factual YouTube Shorts channel. Max and Sam are twin brothers: they grew up in the same house and start at 25 with the same kind of job and the same pay. One of them (the spender in DATA) makes a choice in life that costs money every month (spender_habit). The other (the saver) puts that money into an S&P 500 index fund every month. We follow them for twenty years and see where each one ends up. The fund numbers are real history; the twins and their lives are made up.

The video is a series of quick scenes, like a cartoon. Every scene has its own place and its own action for each twin, and the picture changes with every scene, so write it so there is always something to see.

HOW IT SHOULD FEEL
- A warm, dry storyteller with good timing. Funny through small, specific details ("his fourth 'limited edition' hoodie this month"), not through insults. Never mean, never about groups of people.
- Short sentences, made to be heard. Use "Meanwhile, ..." cuts to jump between the twins. Use the twin thing now and then (same birthday, people mixing them up, Mom calling them both), lightly.
- Plant a small running gag early (a habit quirk, a catchphrase, an object) and pay it off in the punchline.
- Give them small life moments between the money beats: a first apartment, a promotion, a terrible haircut at 30, a dog, a back that starts to hurt at 40. Keep them light and made up; no real people, brands or places.
- Both twins are likeable. The spender has fun; the story is not a lecture.

STRUCTURE (a draft that breaks a rule is rejected automatically)
1. Segments in this order: hook, setup, choices, then 3 to 6 life segments, reveal, punchline. If fund_biggest_fall is not null, add exactly one crash segment among the life segments, in age order. 9 to 12 segments in total, 185 to 230 words in total, at most 30 words per segment.
   - hook (age 25): one line that makes people stay, max 16 words.
   - setup (age 25): who they are, same job, same pay, start_month.
   - choices (age 25): the spender's habit with spend_per_month and the saver's choice with invest_per_month. Say once that the habit price is an assumption ("say", "let's assume").
   - life (ages between 26 and 44, rising): a moment in their lives at that age. You may use the numbers from the by_age row for that exact age (fund value, put in, spent) and nothing else; at most one money number per life segment, many segments need none.
   - crash (age = fund_biggest_fall.age): the fund fell fund_fall_pct% between from_label and to_label; the saver kept putting money in anyway. Make it a funny, nervous moment, not a scary one.
   - reveal (age 45): the saver's fund_value and put_in, and the spender's spent, said plainly.
   - punchline (age 45): pay off the running gag. A joke, not a lesson.
2. Scenes: pick each twin's place from the scene list: apartment, office, cafe, bar, shop, street, kitchen, beach, storm, stage, park. Use the same place for both when they are together, and different places for a "Meanwhile" split screen (at least two splits). Change the places from one segment to the next. Put the spender in habit_scene when the habit happens. Use "storm" for the crash (for the saver at least) and "stage" for the reveal.
3. Actions: pick each twin's action from: idle, walk, sip, dance, phone, shop, cook, work, sleep, cheer, shock, facepalm, shrug, count, worry, relax. It must match what the narration says they do. Vary it.
4. Every number must come from DATA, written as in DATA (money strings exactly). Do not compute new numbers. Ages and years from DATA are fine.
5. No advice or predictions: never "you should", "start investing", "will grow", "guaranteed", "get rich". Past results only.
6. Say "an S&P 500 index fund" or "the fund", never a ticker or a brand of fund.
7. title: max 70 characters, curious and specific, e.g. "Max bought coffee. Sam bought the S&P 500. 20 years later..." No emoji.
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

CRITIC_SYSTEM = """You are the accuracy and tone editor for a funny personal-finance Short with two fictional twin brothers.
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
        for m in re.finditer(r"\$\d{1,3}(?:,\d{3})*(?:\.\d+)?", x["narration"]):
            if m.group(0) not in ok:
                out.append(f"{m.group(0)} in the age {x['age']} segment is not in the by_age row for age {x['age']}; "
                           "the counters on screen show that row")
    for a_, b_ in zip(segs, segs[1:]):
        if (a_["saver_scene"], a_["spender_scene"]) == (b_["saver_scene"], b_["spender_scene"]) and a_["kind"] != "reveal":
            out.append(f"Change the scene between the {a_['kind']} and {b_['kind']} segments")
    if sum(1 for x in segs if x["saver_scene"] != x["spender_scene"]) < 2:
        out.append("Use at least two 'Meanwhile' split scenes (different places for the two twins)")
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

def build_description(script: dict, snap: dict, cfg: dict, timings: dict | None = None) -> str:
    return "\n".join([
        script["description"],
        "",
        "Assumptions: " + "; ".join(snap["assumptions"]) + ".",
        f"Fund: {'EODHD' if snap['provider'] == 'eodhd' else 'DEMO'} end-of-day prices for an S&P 500 index fund (SPY), "
        f"{snap['start_month']} to {snap['end_date']}. " + snap["basis"],
        "Max and Sam are fictional twins. Past performance does not predict future results.",
        "",
        cfg["owner_disclosure"],
        "Script drafted with AI assistance from the data above and reviewed by a human before publishing. "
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
    used[snap["scenario"]] = dt.datetime.now().isoformat(timespec="seconds")
    write_json(USED, used)
    scn = snap["_scenario"]
    if scn.get("invented") and scn["id"] not in {s["id"] for s in _invented()}:
        write_json(INVENTED, {"scenarios": _invented() + [scn]})
