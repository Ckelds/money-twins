"""Format "twins-long": a 5-20 minute, 16:9 Money Twins video about one money decision, told in chapters.

The topic comes from studio/twopaths.py (Claude invents a pair of life choices; code computes the amounts). The fund
history is computed in code from EODHD's dividend-adjusted SPY prices, as for the Shorts, plus more facts for a long
video: every birthday, each calendar year's return, the biggest fall and how long the fund took to get back, and a
few "what if" versions of the plan (started at 30, sold at the bottom, paused during the fall, the spender switched
at 35). Every number on screen and in the narration comes from that DATA.

Writing follows the long-form pattern: an outline (cold open, 4-7 chapters, ending) whose length Claude picks from
how much there is to tell, then the chapters one after another (each sees the ones already written, so jokes and
structure do not repeat), then only the chapters with problems are written again, each seeing all the others.

Each chapter is a shot list. A shot is one picture from a fixed library (SHOTS below; drawn in video/src/TwinsLong.tsx)
for 3-10 seconds of narration, and its events are pinned to spoken words ("cues"): the price tag lands on "$250",
the fall is drawn on "60%". The writer picks the shot first and writes the narration for what is on screen, so the
words and the picture tell the same thing. Numbers in a shot come from DATA in code (a by_age row, a card, a what-if
path); the narration says them, and the checks hold both to DATA.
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
from .tts import caption_lines

COMPOSITION = "TwinsLong"
THUMBNAIL = "Thumbnail"
EXTRA_THUMBNAILS = {"ThumbB": "thumbnail-b.png", "ThumbC": "thumbnail-c.png"}  # the other two layouts, for "Test & compare"
SIZE = (1920, 1080)
SFX = True  # sound effects on the cue words (studio/sfx.py)
VISUAL_CHECK = True  # Claude looks at frames of every shot after rendering (studio/visualcheck.py)
NAMES = tp.NAMES
START_AGE, YEARS = tp.START_AGE, tp.YEARS
END_AGE = START_AGE + YEARS
DATED_SHOTS = {"chart", "calendar", "jar", "money", "race"}
WPM = 130  # Kokoro am_puck at speed 0.92 (~158 words a minute), read in paragraphs, with the pauses
IDENTS = [""]  # no fixed spoken ident line (audit 8 Dec: a recurring line reads as a template); "" = no title shot
SCENES = [s for s in tp.SCENES]
ACTIONS = tp.ACTIONS

# The shot library. "cues": events the shot can pin to a spoken word (required ones first, then optional).
SHOTS = {
    "fork": dict(cues=["left", "right"], use="The choice itself: both twins at a signpost; the left sign is Max's path, the right sign Sam's (signs from the plan). On 'left' Max walks off his way, on 'right' Sam walks off his. Once, in the cold open or the first chapter."),
    "pricetag": dict(cues=["hit", "react"], use="The spender's monthly price (spend_per_month) as a big tag that drops on 'hit' (the word that says the price) while he is in his place; on 'react' he switches to react. Narration says the price as an assumption. At most twice."),
    "jar": dict(cues=["first", "rest"], use="The saver drops the monthly amount into a glass jar: the first coin on 'first' (say the amount), the other 11 months of that year from 'rest' while a calendar flips; the jar label counts the fund. Shows the 12 months that end at this shot's age (age 25 or 26 = the first year). At most twice."),
    "race": dict(cues=["spent", "fund", "putin"], use="Left: what the spender has spent so far, a pile of his things and a counter; right: the saver's jar, put in and the fund value, at this shot's age (the by_age row). The screen shows the numbers: say what they mean, or one of them if it is the chapter's turn. On 'spent' the pile and counter build, on 'putin' the put-in label shows, on 'fund' the fund counter rolls."),
    "bignumber": dict(cues=["number", "react"], use="One number from card_keys (set card) rolls up to its value on 'number' (the word that says it); a twin pops in; on 'react' the other twin reacts. For the strongest numbers: the cold-open teaser, a what-if, the reveal."),
    "chart": dict(cues=["top", "bottom", "drop", "hit"], use="The fund's own price, drawn from from_age to age while you talk; the camera follows the line. If the range holds the biggest fall: 'top' marks the old high, 'bottom' the low, 'drop' slams the fall % (say it). Otherwise 'hit' shows the sticker. For how the fund moved."),
    "money": dict(cues=["hit"], use="The race of the two totals from from_age to age: the saver's fund (green) against what the spender has spent (coral) and what the saver put in (dashed); on 'hit' both end values pop (from the by_age row at age). The screen shows the numbers: say what they mean, or say one only if it is the chapter's turn."),
    "whatif": dict(cues=["ghost", "number"], use="A what-if version (card = a whatif_* key): the real fund line is drawn, then on 'ghost' the what-if line draws next to it as a dashed ghost, and on 'number' its end value pops (say it)."),
    "closeup": dict(cues=["hit"], use="One twin (twin) close up in place doing action; on 'hit' he switches to react and the sticker pops. For a punchline, a reaction, a line of dialogue, a feeling. Short shots (3-6 s) are fine."),
    "together": dict(cues=["hit"], use="Both twins in one place (place), Max left doing action, Sam right doing action2; on 'hit' they switch to react / react2 and the sticker pops. Birthdays, family dinners, moving day, the gate."),
    "split": dict(cues=["hit"], use="Two lives at the same moment: left half Max in place doing action, right half Sam in place2 doing action2; on 'hit' they switch to react / react2 and the sticker pops."),
    "mirror": dict(cues=["left", "right", "hit"], use="A mirror moment: Max's half slides in on 'left' (place), Sam's on 'right' (place2), both doing action; on 'hit' BOTH switch to the same react at the same instant with a jolt, and the sticker pops. 2 or 3 in the video, at real turning points."),
    "calendar": dict(cues=["hit"], use="Time skips: calendar years flip from from_age to age while the twins age on screen (hair greys, Sam's beard grows). Use it to jump several years; 'hit' lands the last page."),
    "reveal": dict(cues=["spent", "fund", "hit"], use="The final reveal at 45: on 'spent' the spender's total rolls up (coral), on 'fund' the saver's fund rolls up (green), on 'hit' the sticker pops. Only in the ending."),
}
SHOT_TYPES = list(SHOTS)
PROPS = ["boarding_pass", "guitar", "binder", "gift", "suitcase", "ring", "book", "cookie", "house_key", "phone", "laptop",
         "coffee", "party", "car", "food", "tv", "ticket", "bag", "game", "plane", "bill", "piggy", "calendar", "mug",
         "cake", "gifts", "toast", "bus", "train", "letter", "boxes", "watch"]
GUESTS = ["mom", "partner_max", "partner_sam", "kid_max", "kid_sam"]  # drawn in video/src/Character.tsx LOOKS
CUE_EVENTS = sorted({c for v in SHOTS.values() for c in v["cues"]})
TWO_TWINS = {"together", "split", "mirror"}
money = tp.money


def diff(a: float, b: float) -> str:
    """A difference of two shown amounts, from their rounded figures, so what the video says adds up."""
    return f"${tp.r3(a) - tp.r3(b):,.0f}"


# ---------------------------------------------------------------- data

def _simulate(rows: list[dict], amount: float, buy=lambda k: True, sell_at: str | None = None, cap: int = 10**6) -> dict:
    """Buy `amount` on the first trading day of month k when buy(k). If sell_at is a date, sell everything that day
    and keep every later deposit as cash. Returns the final value and what was put in."""
    shares = cash = put_in = 0.0
    k, sold = -1, False
    for i, r in enumerate(rows):
        if i == 0 or r["date"][:7] != rows[i - 1]["date"][:7]:
            k += 1
            if k >= cap:
                pass  # the spending is over, so there is no difference to put away
            elif sold:
                cash += amount
                put_in += amount
            elif buy(k):
                shares += amount / r["adj"]
                put_in += amount
        if sell_at and not sold and r["date"] == sell_at:
            cash += shares * r["adj"]
            shares, sold = 0.0, True
    return {"value": shares * rows[-1]["adj"] + cash, "put_in": put_in}


def _path(rows: list[dict], amount: float, buy=lambda k: True, sell_at: str | None = None,
          keep_skipped: bool = False, cap: int = 10**6) -> list[float]:
    """Month-end values of a plan like _simulate's (the line of a what-if version on the chart). Deposits after a
    sale are kept as cash; a skipped month's money is kept as cash only with keep_skipped (paused, not started)."""
    shares = cash = 0.0
    k, sold, out = -1, False, []
    for i, r in enumerate(rows):
        if i == 0 or r["date"][:7] != rows[i - 1]["date"][:7]:
            k += 1
            if k >= cap:
                pass
            elif sold or (not buy(k) and keep_skipped):
                cash += amount
            elif not buy(k):
                pass
            else:
                shares += amount / r["adj"]
        if sell_at and not sold and r["date"] == sell_at:
            cash += shares * r["adj"]
            shares, sold = 0.0, True
        if i == len(rows) - 1 or r["date"][:7] != rows[i + 1]["date"][:7]:
            out.append(round(shares * r["adj"] + cash, 2))
    return out


def _rows(bars: list[dict], window: list[str] | None = None) -> list[dict]:
    """The days of the story: its window (from the analysis), else the latest 20 years."""
    if window:
        return [b for b in bars if window[0] <= b["date"] <= window[1]]
    end = dt.date.fromisoformat(bars[-1]["date"])
    first_month = dt.date(end.year - YEARS + end.month // 12, end.month % 12 + 1, 1)
    return [b for b in bars if b["date"] >= first_month.isoformat()]


def extra_facts(snap: dict, bars: list[dict], scn: dict) -> dict:
    rows = _rows(bars, snap.get("_window"))
    amt = scn["invest_monthly"]
    saver, spender = snap["saver"], snap["spender"]
    cap = int(scn.get("spend_months") or 10**6)  # a choice paid for a limited time (a degree): deposits stop with it
    sim = lambda *a, **k: _simulate(*a, cap=cap, **k)  # noqa: E731
    path = lambda *a, **k: _path(*a, cap=cap, **k)  # noqa: E731

    # calendar-year returns for every year of the story the data covers through December, from the last close of the
    # year before (taken from all bars, so the story's first year counts too)
    last_all = {}
    for b in bars:
        last_all[b["date"][:4]] = b["adj"]
    in_story = {}
    for r in rows:
        in_story[r["date"][:4]] = r["date"]
    yearly = [{"year": int(y), "fund_return_pct": round((last_all[y] / last_all[str(int(y) - 1)] - 1) * 100)}
              for y in sorted(in_story) if str(int(y) - 1) in last_all and in_story[y][5:7] == "12"]
    facts: dict = {"fund_calendar_years": yearly}
    if yearly:
        best = max(yearly, key=lambda x: x["fund_return_pct"])
        worst = min(yearly, key=lambda x: x["fund_return_pct"])
        facts.update(fund_best_year=best, fund_worst_year=worst,
                     fund_down_years_whole_story=sum(1 for x in yearly if x["fund_return_pct"] < 0),
                     fund_up_years_whole_story=sum(1 for x in yearly if x["fund_return_pct"] >= 0))
        down = up = 0
        for x in yearly:  # running counts, so a chapter in 2015 can say how many down years there were by then
            down += x["fund_return_pct"] < 0
            up += x["fund_return_pct"] >= 0
            x.update(down_years_so_far=down, up_years_so_far=up)

    fall = snap["fund_biggest_fall"]
    if fall:
        peak = next(r["adj"] for r in rows if r["date"] == fall["from"])
        back = next((r for r in rows if r["date"] > fall["to"] and r["adj"] >= peak), None)
        if back:
            months = (dt.date.fromisoformat(back["date"]).year - dt.date.fromisoformat(fall["to"]).year) * 12 + \
                     dt.date.fromisoformat(back["date"]).month - dt.date.fromisoformat(fall["to"]).month
            fall.update(back_to_peak_label=f"{dt.date.fromisoformat(back['date']):%B %Y}", months_from_bottom_to_peak=months)

    what_if = {}
    late = sim(rows, amt, buy=lambda k: k >= 60)
    what_if["saver_started_at_30"] = {"fund_value_at_the_end": money(late["value"]), "put_in": money(late["put_in"])}
    switch = sim(rows, amt, buy=lambda k: k >= 120)
    what_if["spender_started_investing_at_35"] = {
        "fund_value_at_the_end": money(switch["value"]), "put_in": money(switch["put_in"]),
        "spent_before_switching": money(scn["spend_monthly"] * 120)}
    if fall:
        sold = sim(rows, amt, sell_at=fall["to"])
        what_if["saver_sold_everything_at_the_bottom"] = {
            "sold_in": fall["to_label"], "money_at_the_end_kept_as_cash": money(sold["value"]), "put_in": money(sold["put_in"])}
        lo, hi = fall["from"][:7], fall["to"][:7]
        paused = [0.0, 0.0]
        shares, k = 0.0, -1
        for i, r in enumerate(rows):
            if i == 0 or r["date"][:7] != rows[i - 1]["date"][:7]:
                k += 1
                if k >= cap:
                    continue
                if lo <= r["date"][:7] <= hi:
                    paused[0] += amt  # kept as cash
                else:
                    shares += amt / r["adj"]
                paused[1] += amt
        what_if["saver_paused_during_the_fall"] = {
            "paused_from": fall["from_label"], "paused_to": fall["to_label"],
            "money_at_the_end": money(shares * rows[-1]["adj"] + paused[0]), "put_in": money(paused[1])}
    # the insight of the fall: the saver is back to even long before the fund is back at its old high, because the
    # months at the bottom bought more of the fund (computed here, so the writer never does arithmetic)
    series = snap["_series"]
    if fall:
        low = min(r["adj"] for r in rows if fall["from"] <= r["date"] <= fall["to"])
        peak_px = next(r["adj"] for r in rows if r["date"] == fall["from"])
        fall["a_month_at_the_bottom_bought_this_many_times_more_than_at_the_top"] = round(peak_px / low, 1)
        below = [i for i, r in enumerate(series) if r["d"] >= fall["from"] and r["v"] < r["p"]]
        if below:
            even = next((series[i] for i in range(below[0], len(series)) if series[i]["v"] >= series[i]["p"]), None)
            if even:
                k = series.index(even)
                fall["saver_back_to_even"] = {"month": f"{dt.date.fromisoformat(even['d']):%B %Y}", "age": START_AGE + (k + 1) // 12}
                back = fall.get("back_to_peak_label")
                if back:
                    bk = next((j for j, r in enumerate(series) if f"{dt.date.fromisoformat(r['d']):%B %Y}" == back), None)
                    if bk is not None and bk > k:
                        fall["saver_even_this_many_months_before_the_fund_regained_its_high"] = bk - k
    real = snap["_values"]["value"]
    for key, w in (("saver_started_at_30", "fund_value_at_the_end"), ("spender_started_investing_at_35", "fund_value_at_the_end"),
                   ("saver_sold_everything_at_the_bottom", "money_at_the_end_kept_as_cash"), ("saver_paused_during_the_fall", "money_at_the_end")):
        if key in what_if:
            v = float(what_if[key][w].replace("$", "").replace(",", ""))
            what_if[key]["less_than_the_real_plan_by"] = diff(real, v) if real > v else None
    plan = snap.get("_plan", "steady")
    same = {"panic_sell": "saver_sold_everything_at_the_bottom", "pause_in_fall": "saver_paused_during_the_fall",
            "late_start": "saver_started_at_30"}.get(plan)
    if same:
        what_if.pop(same, None)
        steady = sim(rows, amt)
        what_if["saver_kept_going_every_month"] = {
            "fund_value_at_the_end": money(steady["value"]), "put_in": money(steady["put_in"]),
            "more_than_the_real_plan_by": diff(steady["value"], real) if steady["value"] > real else None}
    if cap <= 60:
        what_if.pop("saver_started_at_30", None)
    if cap < 10**6 or snap.get("end_age", END_AGE) < 40 or snap.get("spender_switch"):  # "switched at 35" needs a habit that runs on, and years after 35
        what_if.pop("spender_started_investing_at_35", None)
    if plan == "late_start":
        what_if.pop("saver_sold_everything_at_the_bottom", None)  # the fall may come before he starts
        what_if.pop("saver_paused_during_the_fall", None)
    facts["what_if"] = what_if
    # the what-if lines, by card key (money not invested counts as kept cash, as in the stated values)
    paths = {"whatif_started_at_30": path(rows, amt, buy=lambda k: k >= 60),
             "whatif_spender_switched_at_35": path(rows, amt, buy=lambda k: k >= 120)}
    if fall:
        paths["whatif_sold_at_bottom"] = path(rows, amt, sell_at=fall["to"])
        lo, hi = fall["from"][:7], fall["to"][:7]
        months = sorted({r["date"][:7] for r in rows})
        paths["whatif_paused_in_fall"] = path(rows, amt, buy=lambda k: not lo <= months[k] <= hi, keep_skipped=True)
    if "saver_kept_going_every_month" in what_if:
        paths["whatif_kept_going"] = path(rows, amt)
    facts["_whatif_paths"] = paths

    if scn.get("unit") and scn.get("units_per_month"):
        facts["habit_units_in_the_story"] = {"item": scn["unit"], "count": round(scn["units_per_month"] * min(snap["months"], cap))}
    try:  # nominal dollars over 10-20 years mislead: give the two main figures in today's money as well (US CPI)
        from . import cpi
        idx = cpi.series()
        series = snap["_series"]
        end_f, latest = cpi.today_factor(series[-1]["d"][:7], idx)
        spent_today = sum((p_["s"] - (series[j - 1]["s"] if j else 0)) * cpi.today_factor(p_["d"][:7], idx)[0]
                          for j, p_ in enumerate(series))
        facts["in_todays_money"] = {
            "what": f"adjusted for US consumer prices (CPI) to {dt.date.fromisoformat(latest + '-01'):%B %Y}",
            f"{saver}_fund_value": money(snap["_values"]["value"] * end_f),
            f"{spender}_spent": money(spent_today)}
    except Exception as e:  # noqa: BLE001  (the video works without it)
        print(f"  ! no today's-money figures ({type(e).__name__}: {e})")
    facts["saver_fund_value_minus_spender_spent"] = diff(snap["_values"]["value"], snap["_values"]["spent"]) \
        if snap["_values"]["value"] > snap["_values"]["spent"] else None
    return facts


def cards(snap: dict) -> dict:
    """Number cards the script can put on screen, by key. Values are DATA strings only."""
    s, p = snap["saver"], snap["spender"]
    c = {
        "invest_per_month": {"label": f"{s} puts in, every month (assumed)", "value": snap["invest_per_month"], "tone": "fund", "icon": "piggy"},
        "spend_per_month": {"label": f"{p} spends, every month (assumed)", "value": snap["spend_per_month"], "tone": "habit", "icon": snap["_icon"]},
        "fund_value": {"label": f"{s}'s {'fund' if snap.get('_plan', 'steady') == 'steady' else 'money'} at {snap.get('end_age', END_AGE)}",
                       "value": snap[f"{s}_fund_value"], "tone": "fund", "icon": "fund"},
        "put_in": {"label": f"what {s} put in", "value": snap[f"{s}_put_in"], "tone": "neutral", "icon": "coin"},
        "spent": {"label": f"what {p} spent in {snap.get('years', YEARS)} years", "value": snap[f"{p}_spent"], "tone": "habit", "icon": snap["_icon"]},
        **({"gain": {"label": "growth on top of what went in", "value": snap[f"{s}_gain"], "tone": "fund", "icon": "money_bag"}}
           if snap.get(f"{s}_gain") else {"loss": {"label": "less than what went in", "value": snap[f"{s}_loss"], "tone": "habit", "icon": "bill"}}),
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
    if "saver_started_at_30" in w:
        c["whatif_started_at_30"] = {"label": f"if {s} had started at 30", "value": w["saver_started_at_30"]["fund_value_at_the_end"], "tone": "neutral", "icon": "calendar"}
    if "saver_kept_going_every_month" in w:
        c["whatif_kept_going"] = {"label": f"if {s} had kept going every month", "value": w["saver_kept_going_every_month"]["fund_value_at_the_end"], "tone": "fund", "icon": "fund"}
    if "spender_started_investing_at_35" in w:
        c["whatif_spender_switched_at_35"] = {"label": f"if {p} had switched at 35", "value": w["spender_started_investing_at_35"]["fund_value_at_the_end"], "tone": "fund", "icon": "fund"}
    if "saver_sold_everything_at_the_bottom" in w:
        c["whatif_sold_at_bottom"] = {"label": f"if {s} had sold at the bottom", "value": w["saver_sold_everything_at_the_bottom"]["money_at_the_end_kept_as_cash"], "tone": "habit", "icon": "bill"}
    if "saver_paused_during_the_fall" in w:
        c["whatif_paused_in_fall"] = {"label": f"if {s} had paused during the fall", "value": w["saver_paused_during_the_fall"]["money_at_the_end"], "tone": "neutral", "icon": "piggy"}
    notes = {"whatif_started_at_30": w.get("saver_started_at_30", {}).get("put_in"),
             "whatif_kept_going": w.get("saver_kept_going_every_month", {}).get("put_in"), "whatif_spender_switched_at_35": w.get("spender_started_investing_at_35", {}).get("put_in"),
             "whatif_sold_at_bottom": w.get("saver_sold_everything_at_the_bottom", {}).get("put_in"),
             "whatif_paused_in_fall": w.get("saver_paused_during_the_fall", {}).get("put_in")}
    for key, put in notes.items():  # what went in, under a what-if's result, so "less than he put in" can be seen
        if key in c and put:
            c[key]["note"] = f"{put} put in"
    if snap.get("spender_payback") or snap.get("spender_switch"):
        why = snap["spender_payback"]["what"] if snap.get("spender_payback") else f"from {snap['spender_switch']['at_age']} on"
        c["spender_fund"] = {"label": f"{p}'s fund at {snap.get('end_age', END_AGE)}, {why}",
                             "value": snap[f"{p}_fund_value"], "tone": "habit", "icon": "fund"}
    tm = snap.get("in_todays_money")
    if tm:
        c["fund_value_today"] = {"label": f"{s}'s fund in today's money", "value": tm[f"{s}_fund_value"], "tone": "fund", "icon": "fund",
                                 "note": "adjusted for US prices (CPI)"}
        c["spent_today"] = {"label": f"what {p} spent, in today's money", "value": tm[f"{p}_spent"], "tone": "habit", "icon": snap["_icon"],
                            "note": "adjusted for US prices (CPI)"}
    u = snap.get("habit_units_in_the_story")
    if u:
        item = re.sub(r"^(a|an|the)\s+", "", u["item"])
        plural = item if item.endswith("s") else item + "s"
        if len(plural) > 28:  # a long unit ("extra cost of a designer suit over ...") does not fit the card
            plural = f"times {p} paid"
        c["habit_units"] = {"label": f"{plural} in {snap.get('years', YEARS)} years", "value": f"{u['count']:,}", "tone": "habit", "icon": snap["_icon"]}
    return c


def snapshot(provider, cfg: dict) -> dict:
    scn = tp.pick_scenario(cfg)
    saver = random.Random(f"{dt.date.today()}-{scn['id']}").choice(NAMES)
    if provider is None:
        bars = read_json(CONFIG_DIR.parent.parent / "fixtures" / cfg["data"]["fixture"])["bars"]
    else:
        first = int(scn.get("period_start", "9999")[:4])
        bars = provider.daily(tp.FUND, dt.date(min(first - 1, dt.date.today().year - YEARS - 1), 1, 1).isoformat())
    snap = tp.analyze(scn, bars, saver)
    snap.update(provider="fixture" if provider is None else "eodhd", is_demo=provider is None)
    snap.update(extra_facts(snap, bars, scn))
    snap["_bars"] = [{"date": b["date"], "adj": b["adj"]} for b in bars]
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
        "minutes": {"type": "integer", "description": "planned length, 5 to 9"},
        "why_this_length": {"type": "string"},
        "running_gag": {"type": "string", "description": "one escalating gag built on something the animation draws (a prop, a place, the twins, the family) or on spoken lines only; never an animal or object outside the drawn set"},
        "angle": {"type": "string", "description": "the specific question or surprise of THIS video, in one sentence (e.g. 'Can a twin who panics once still beat one who never saved?')"},
        "life": {"type": "string", "description": "4-6 life events with ages that the chapters hang on (new job, a partner, moving, a wedding, a kid, mom's birthday...; no one's age but the twins'), the same for the whole video"},
        "spine": {"type": "object", "properties": {
            "question": {"type": "string", "description": "the angle as the one question the viewer waits on, asked in the cold open's first sentence, answered in the ending"},
            "saver_crisis": {"type": "string", "description": "age and moment when the saver nearly stops (the fall or the flattest stretch)"},
            "spender_pushback": {"type": "string", "description": "age and moment when the spender argues back or nearly switches"},
            "insight": {"type": "string", "description": "what happened, in one plain sentence from DATA (a fact about this story, not a lesson for the viewer)"}},
            "required": ["question", "saver_crisis", "spender_pushback", "insight"], "additionalProperties": False},
        "pronounce": {"type": "array", "description": "names that are not plain English (people, places), with how English speakers say them as a simple respelling without hyphens; empty if none",
                      "items": {"type": "object", "properties": {"name": {"type": "string"}, "say": {"type": "string"}},
                                "required": ["name", "say"], "additionalProperties": False}},
        "cast": {"type": "array", "description": "everyone besides the twins who appears (partners, kids, Mom), with the age of the twins when they arrive",
                 "items": {"type": "object", "properties": {"name": {"type": "string"}, "role": {"type": "string", "enum": ["mom", "partner", "kid"]},
                                                            "of": {"type": "string", "enum": list(NAMES) + ["both"]}, "from_age": {"type": "integer"}},
                           "required": ["name", "role", "of", "from_age"], "additionalProperties": False}},
        "sign_spender": {"type": "string", "description": "the spender's path on a signpost, 1-2 words, max 14 characters (e.g. BUSINESS)"},
        "sign_saver": {"type": "string", "description": "the saver's path on a signpost, 1-2 words, max 14 characters (e.g. ECONOMY)"},
        "chapters": {"type": "array", "items": {"type": "object", "properties": {
            "kind": {"type": "string", "enum": CHAPTER_KINDS},
            "title": {"type": "string", "description": "chapter title for the screen and the description, max 40 characters"},
            "age_from": {"type": "integer"},
            "age_to": {"type": "integer"},
            "words": {"type": "integer", "description": "planned narration words for this chapter"},
            "plan": {"type": "string", "description": "what happens, which DATA it uses"},
            "opening_hook": {"type": "string"},
            "ends_with": {"type": "string", "description": "the open question that pulls into the next chapter (the ending: the callback)"},
            "mood": {"type": "string", "enum": ["light", "warm", "tense"], "description": "the music under it: light (playful), warm (family, feelings), tense (the fall, nervous stretches)"}},
            "required": ["kind", "title", "age_from", "age_to", "words", "plan", "opening_hook", "ends_with", "mood"],
            "additionalProperties": False}},
        "description": {"type": "string", "description": "3-5 plain sentences for YouTube, before the chapter list"},
        "tags": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["title", "thumbnail_text", "minutes", "why_this_length", "running_gag", "angle", "life", "spine", "pronounce", "cast", "sign_spender", "sign_saver",
                 "chapters", "description", "tags"],
    "additionalProperties": False,
}


def _beat_schema(card_keys: list[str]) -> dict:
    return {
        "type": "object",
        "properties": {"draft": {"type": "string"}, "beats": {"type": "array", "items": {"type": "object", "properties": {
            "shot": {"type": "string", "enum": SHOT_TYPES},
            "narration": {"type": "string"},
            "age": {"type": "integer"},
            "from_age": {"type": "integer", "description": "chart, money, whatif, calendar: where the range starts; else = age"},
            "twin": {"type": "string", "enum": list(NAMES), "description": "closeup: who is shown"},
            "place": {"type": "string", "enum": SCENES},
            "action": {"type": "string", "enum": ACTIONS},
            "react": {"type": "string", "enum": ACTIONS},
            "place2": {"type": "string", "enum": SCENES},
            "action2": {"type": "string", "enum": ACTIONS},
            "react2": {"type": "string", "enum": ACTIONS},
            "card": {"type": "string", "enum": ["none", *card_keys]},
            "sticker": {"type": "string", "description": "max 24 characters, or empty"},
            "prop": {"type": "string", "enum": ["none", *PROPS], "description": "closeup/together/split: a thing the narration names, shown on screen"},
            "guest": {"type": "string", "enum": ["none", *GUESTS], "description": "together/split/closeup: a family member from the cast on screen"},
            "cues": {"type": "array", "items": {"type": "object", "properties": {
                "event": {"type": "string", "enum": CUE_EVENTS},
                "word": {"type": "string", "description": "one word copied from this shot's narration"}},
                "required": ["event", "word"], "additionalProperties": False}},
            "pause": {"type": "string", "enum": ["none", "short", "long"]}},
            "required": ["shot", "narration", "age", "from_age", "twin", "place", "action", "react", "place2", "action2",
                         "react2", "card", "sticker", "prop", "guest", "cues", "pause"],
            "additionalProperties": False}}},
        "required": ["draft", "beats"],
        "additionalProperties": False,
    }


def _shot_menu() -> str:
    return "\n".join(f"  - {k} (cues: {', '.join(v['cues'])}): {v['use']}" for k, v in SHOTS.items())


BASE = """You write for "{channel}", a funny but factual YouTube channel. Max and Sam are twin brothers: they grew up in the same house and start at 25 with the same kind of job and the same pay. Then they make different money decisions. In DATA, the spender ({spender}) makes a choice that costs money every month (spender_habit); the saver ({saver}) takes the cheaper path and follows saver_plan with the difference (an S&P 500 index fund). The OUTCOME comes from DATA and differs between videos: sometimes the careful twin comes out far ahead, sometimes a panic or a late start costs him most of it, sometimes he ends with less than he put in. Tell the story the data gives; never assume the saver wins. If DATA has spender_payback, the spender's choice pays him back (an assumed amount a month from an age, e.g. a raise from a degree) and he invests that in the same fund: then the spender can end ahead or level, and the story is about that bet. If DATA has spender_switch, the spender changes his mind at that age (the why is assumed): he stops spending and puts the same amount into the same fund, so from then both twins invest, and the story is about the years he waited and what the change was worth. The years (start_month to end_date) are a real stretch of market history: anchor the story in that period and its turning points. We follow them from 25 to {end_age} ({years} years). The fund numbers are real history; the twins, their lives and the prices are made up.

THE TWINS (always the same people, whoever saves in this video)
- Max: glasses, side parting, blue sweater. Careful, dry, a little formal; deadpan one-liners. Secretly sentimental.
- Sam: curly hair, a beard that grows over the years, yellow hoodie. Warm, loud laugh, says yes first and thinks later, hugs everyone.
- They tease each other like brothers and always show up for each other. The cast is fixed and has continuity (the same twins, their mom, partners and kids as the story gives them), but every video finds its own details, hobbies, jobs and running gag in its own topic and years. Never reuse a gag, object or routine from RECENT VIDEOS.

This is a long video (16:9, 5-9 minutes), not a Short. It is an animated explainer: every picture is built from the numbers or shows exactly what the narration says, and things happen on screen on the spoken word. It must feel like a story with a point, not a template: a warm, dry storyteller with good timing, small specific details, a running gag, real turning points from DATA (the biggest fall, the best and worst years, the "what if" versions). Both twins are likeable; the spender has fun and the story is not a lecture. Kind jokes only, never about groups of people.

HARD RULES (a draft that breaks one is rejected automatically)
- Every number must come from DATA, written as in DATA (money strings exactly). Do not compute new numbers. Ages and years from DATA are fine.
- A number belongs to its moment: in a scene set in a given year, use only facts known by then (the by_age row, a calendar year's own return and its *_so_far counts). Whole-story totals (fund_*_whole_story, fund_best_year, fund_worst_year) only in the ending or as an explicit flash-forward.
- The prices of the twins' choices are assumptions: say so ("say", "let's assume") the first time a price comes up and whenever the setup is repeated.
- No advice, predictions or promises: never "you should", "start investing", "will grow", "guaranteed", "get rich". Past results only; it is one hypothetical plan, not a recommendation of any fund.
- Say "an S&P 500 index fund" or "the fund", never a ticker or a brand. No real people, brands, shops or places.

VOICE & DELIVERY (narration is read aloud by a synthetic English voice; write for the ear)

Flow
- Write like a narrator talks: contractions (it's, didn't), plain words, active verbs.
- Avoid noun stacks. Not "the monthly fund transfer plan" but "the plan to move money into the fund every month".
- Use normal spelling for compound words ("high school", "stock market"); the code fixes how they sound.

Rhythm
- One idea per sentence, mostly 6-18 words. Vary the length: after a long sentence, a short one.
- A full stop is a beat; a comma is a breath. For a pause, use a full stop or a comma.
- Never use dashes (—, –, -, --) between words in narration: the voice ignores them and runs on.
- A colon can set up a reveal ("The answer: nothing."). Use "..." at most once per video, for real suspense.
- No parentheses, no semicolons, no headline fragments, no lists read aloud.

Pronunciation
- Write words the way they are said: "versus", "for example", "that is", "the US". No symbols except $ and % (no &, /, +, ~, arrows).
- Give at most two figures per sentence. Round when the exact number does not matter ("about 3 billion").
- Years as digits (the code says them correctly).
- Capitals do not add emphasis. To stress a word, put it at the end of the sentence or alone in a short one: "It was never about the coffee. It was about the walk."

Before/after
- Before: "Max - always the planner (really!) - bought the upgrade vs. Sam's old one."
- After: "Max was always the planner. So he bought the upgrade. Sam kept his old one."

STORY
- One video, one question (the angle). The cold open asks it in its first sentence; the video answers it before the end.
- A causal shape: who and what is at stake, the turn (the fall, the doubt, the pushback), the decisive moment, the answer and what it meant for the twins. Link beats with "but", "so", "which meant", never a list of "and then".
- Concrete beats summaries: a name, a place, a date, one number that matters and why. At most one figure per sentence.
- Every shot changes something the viewer can see: a new place, an action, a chart reveal, a turning point. If a line has nothing new to show, cut the line. Nothing on screen holds more than about 9 seconds without a new event (pin a cue later in a long shot, or split it).
- The picture is the thing the voice names, when it names it.
- End on the answer and the callback. No summary of what we just saw.

MONEY IN OTHER CURRENCIES
- Every amount is in US dollars. If a story ever names another currency, give the US-dollar figure from DATA right after it; never convert or estimate yourself. Without one, compare instead ("about a month's rent").

NAMES
- Official spelling on screen. Any name that is not plain English goes into `pronounce` with a simple respelling without hyphens ({{"Siobhan": "Shivawn"}}).

HOW IT SHOULD SOUND
- A storyteller, not a ledger. The numbers are the spine, the twins' lives are the story: jobs, partners, moving, birthdays, family. Money moments land because we care about the people.
- Years: write them as digits (2008, the 1990s); the voice reads them the American way ("two thousand eight", "twenty twelve", "nineteen oh-five", "the nineteen nineties"). Never spell a year out yourself or write "the year 2,008".
- Dollars in DATA are nominal (the money of each year). If DATA has in_todays_money, say once, where it helps, what the main figure is worth in today's money ("about $X in today's money"); never compute it yourself.
- Few spoken numbers. The screen shows the totals in its number shots; the narration says only the numbers that matter in that moment (about 3 per chapter, more only in a what-if game or the ending). Never read out a year-by-year list of returns.
- Every joke has a setup and a payoff, built from a concrete detail of this story and its years, not a random quip. Fewer, better jokes.
- Full, natural sentences with varied length, the way a person tells a story out loud. No telegraph fragments ("Silence. Couch. Window."), no captions-as-jokes.
- Dialogue in quotes is welcome: a line from Max or Sam often says more than narration.
- Avoid stock AI phrasing: "somehow", "a clock nobody could see", "he just kept going", "didn't X. Didn't Y either.", "little did they know", finance-guru cliches ("here's the thing", "the power of compound interest", "game-changer", "time in the market", "pay yourself first", "financial freedom"), colon reveals ("Back to 25: two passes") more than once a chapter. Each exact money amount is said at most twice in the whole video."""

OUTLINE_SYSTEM = BASE + """

YOUR JOB NOW: plan the video.
- minutes: pick 5 to 9 from how much good material DATA really has. A thin story gets 5-6 minutes; never stretch. Narration runs about 118 words a minute with the pauses, so the chapters' words must add up to about minutes x 118.
- angle: the specific question or surprise of this video, from its period and the saver's plan in DATA, different from RECENT VIDEOS. The cold open asks it, the ending answers it.
- spine first: the question the viewer waits on (the angle itself, put as a question to the viewer, not a generic 'who has more'), the saver's crisis (when he nearly stops: the fall or the flattest stretch), the spender's pushback (when he argues back or nearly switches) and the insight: what happened, in one plain sentence (a fact of this story, never a lesson for the viewer). It comes from DATA, e.g. fund_biggest_fall.saver_back_to_even and saver_even_this_many_months_before_the_fund_regained_its_high, or a what-if's less_than_the_real_plan_by. Each chapter raises the stakes over the last.
- cast: name everyone besides the twins who appears (partners, kids, Mom) once, here; the chapters keep them consistent (a partner who marries in stays in the story).
- chapters: first a cold_open (max 45 words, it can flash forward): its FIRST sentence asks the angle, the spine's question (not a generic 'who has more at 35' when the angle is about a rule, a panic or a late start); then set up the bet (what the spender gets and what it costs, said as an assumption) and the scariest moment ahead; it may end on the question again. NEVER the final fund value, the gain or any whole-story total there: the ending pays that off. No greeting. Then 4 to 7 chapters in age order covering 25 to {end_age}, then one ending (age {end_age}) with the reveal (fund value, put in, spent), the answer to the question and a callback to the cold open. The ending does not judge either choice as right.
- The twins disagree out loud at least twice in the video, and a question one twin asks is answered in that chapter or the next.
- Comedy: ONE running gag that escalates, plus at most 2 other recurring props. Every joke must work with the sound only (the viewer may not be looking).
- A price paid once a year is said as yearly first ("say $3,000 a year more, about $250 a month").
- life: plan the twins' lives first (4-6 events with ages). Each chapter is built around a life moment AND one real money turn from DATA (the fall, a big year, a what-if, the reveal); a chapter that is only "the fund went up again" is not a chapter.
- Each chapter: its own opening hook, real material from DATA (by_age rows, the fall, calendar years, what_if versions, card_keys), and an ending that pulls into the next one.
- No template feel (YouTube does not pay for repetitive, mass-produced videos): build the chapters differently. One can be a what-if game, one a flash-forward, one a single day in each twin's life, one a race against the clock of the fall. Endings vary too: an open question at most twice in the whole video; otherwise a twist, a reveal of a number, a cut to the other twin, a line of dialogue.
- The running gag shows up in at most 4 chapters, in a new form each time; no catchphrase or refrain is repeated. "By December..." style year-end updates at most twice in the whole video.
- Plan 2 or 3 mirror moments at real turning points (the fall, a big year, the reveal): both twins doing exactly the same thing at the same moment, twins being twins. Write them into those chapters' plans.
- Plan when the twins are together (birthdays, family dinners, helping each other move) and when they are apart; the picture changes with it.
- sign_spender / sign_saver: the two paths as signpost words (the fork shot shows them).
- title: max 70 characters; says the two choices and the time span in plain words, no final number (e.g. "He Flew Business Every Year for 20 Years. His Twin Flew Economy."). thumbnail_text: 2-4 words that raise a question the title does not answer, never the final fund value (e.g. "$60,000 OF LEGROOM?"). description: 3-5 plain sentences that say the result and that the prices are assumptions. tags: 6-10 plain words.
- Vary against RECENT VIDEOS: a different angle, different chapter builds, a different running gag, other what-ifs."""

CHAPTER_SYSTEM = BASE + """

YOUR JOB NOW: write one chapter of the planned video, in two steps.
1. draft: write the chapter as the storyteller would say it, start to finish, as plain text: the story, the jokes, the dialogue, the few numbers that matter. Read it aloud in your head; it must flow and be funny on its own.
2. beats: cut the draft into a SHOT LIST, like an animator. Each shot is one picture while its narration (one or two sentences of the draft, nearly word for word) is spoken. Pick the shot that shows exactly what those words say; if a sentence talks about something no shot can show, rewrite it so it can be shown, or drop it.
- narration: 6 to 26 words (about 3-10 seconds) per shot.
- shot, from this library (Max is always on the left, Sam on the right):
{shots}
- cues: pin the shot's events to words. Each cue is an event the shot has and one word copied exactly from this shot's narration (its first occurrence is used): the word on which it should happen, usually the number or the key word. Give the shot's first listed cues (they make it work); the others when they help.
- age: the twins' age at the end of the shot; from_age: where a range starts (chart, money, whatif, calendar), else the same as age. Ages rise through the chapter. A money number in a shot must be from the by_age row for its age (or a card, or what_if).
- twin, place, action, react, place2, action2, react2: who and what is on screen (see each shot). Places: apartment, office, cafe, bar, shop, street, kitchen, beach, storm, stage, park; the spender is in habit_scene when his choice happens; "storm" for the fall, "stage" for the big reveal. Actions: idle, walk (standing; only the fork shot really walks), sip, dance, phone, shop, cook, work, sleep, cheer (one jump, then arms up), shock (a take), facepalm, shrug, count, worry, relax, talk, think, point, wave, laugh. Each gesture happens once on its cue and then holds, so pick the one the moment needs. react is the action after the 'hit' cue (same as action if nothing changes). A twin's line in quotes makes his mouth move with the voice; say who speaks just before the quote ("Max says, '...'"). Fill every field; unused ones are ignored.
- Things the narration names must be on screen. place: plane (a cabin with business seats, a curtain, economy seats), restaurant, party (balloons, a cake), wedding (an arch, chairs) and the rest. prop: one object the narration names (boarding_pass, guitar, binder, gift, suitcase, ring, book, cookie, house_key, phone, laptop, coffee, ...; cake = a birthday cake with candles, gifts = two wrapped presents, toast = two glasses clinking, party = a cocktail glass with confetti, not a cake; bus, train, letter = an envelope, boxes = two moving boxes, watch = a wristwatch), popping up on 'hit' (or from the start); in a split it shows in `twin`'s half. Mirror, chart, money and calendar shots show no prop, so do not name a thing the viewer must see there (two presents, a raised glass): use a closeup or together shot with the prop. guest: one family member of the cast in together, split or closeup shots (in a closeup they stand beside the twin). A picture shows at most one family member, so a together, split, closeup or mirror shot names only the guest it shows (or none): say other family members' names on a shot without people (chart, money, pricetag, calendar ...): mom, partner_max / partner_sam (the twin's partner), kid_max / kid_sam (the twin's kid); only after they arrive in the story. Only the cast is drawn: other people (a receptionist, a photographer, a waiter, the bride's grandmother, a choir friend) are never seen; they speak from off screen or a twin tells what they did. If a joke needs a thing no place or prop can show, rewrite it so it works with what can be shown or with sound only. Props have one fixed drawing (the car is a small red car, the bus a bus): do not give them a colour, make or look the drawing does not have ("a silver hatchback"), and do not have them move ("rolled past"): a prop appears, it does not drive. People stand side by side: nobody is drawn carrying, lifting, hugging or holding another person (a baby in his arms, a kid on his shoulders, zipped inside his coat), so the narration does not show it.
- card: a card key for bignumber and whatif (whatif_* keys), else "none". The narration must say that number.
- sticker: usually "". At most one shot in four gets one: a word that adds to the picture ("SAME FACE", a sign, a label), never one that explains the joke. Max 24 characters; numbers in it follow the same rules.
- pause: "short" or "long" lets a picture land after a big number or a punchline; mostly "none".
- Rhythm: vary shot types and lengths; never the same shot three times in a row; a closeup, together or split between number shots. Number shots (race, money, bignumber, chart) carry their numbers on screen: the narration does not have to read them out.
- Do not reuse a joke line or a sentence pattern from earlier in the plan; no "At N, X's fund is $Y" line in every chapter.
- Hit the chapter's planned words within about 15 percent. Start with the chapter's opening hook; end with its open question (the ending: the callback)."""


def _plan_text(outline: dict) -> str:
    sp = outline.get("spine", {})
    cast = ", ".join(f"{c['name']} ({c['role']} of {c['of']}, from age {c['from_age']})" for c in outline.get("cast", []))
    return (f"Angle: {outline.get('angle', '')}\nLife: {outline.get('life', '')}\nCast: {cast or 'only the twins'}\nSpine: question: {sp.get('question', '')}; "
            f"saver's crisis: {sp.get('saver_crisis', '')}; spender's pushback: {sp.get('spender_pushback', '')}; "
            f"insight: {sp.get('insight', '')}\n") + "\n".join(
        f"{i}. [{c['kind']}] {c['title']} (ages {c['age_from']}-{c['age_to']}, ~{c['words']} words): {c['plan']}"
        for i, c in enumerate(outline["chapters"]))


def _outline(snap: dict, cfg: dict, history: list[str], feedback: list[str]) -> dict:
    fb = ("\nYOUR PREVIOUS PLAN WAS REJECTED. Fix these problems:\n- " + "\n- ".join(feedback) + "\n") if feedback else ""
    from .originality import recent
    past = recent(cfg["id"], 10)
    shown = "\n".join(f"- {v['title']} | angle: {v.get('angle', '')} | {v.get('structure', '')} | gag: {v.get('gag', '')} | "
                      f"what-ifs: {', '.join(v.get('whatifs', [])) or 'none'} | chapters: {' / '.join(v.get('chapters', []))}"
                      for v in past) or "\n".join(f"- {t}" for t in history[-15:]) or "- (none yet)"
    prompt = (f"DATA (JSON):\n{json.dumps(llm_view(snap), indent=1)}\n\nRECENT VIDEOS (vary the angle, structure, chapter "
              f"builds, running gag and what-ifs against these):\n{shown}\n{fb}\nPlan the video now.")
    return llm.structured(system=OUTLINE_SYSTEM.format(**_names(snap, cfg)), prompt=prompt, schema=OUTLINE_SCHEMA,
                          model=cfg["llm"]["writer_model"], backend=cfg["llm"]["backend"], effort="high")


EDITOR_SCHEMA = {"type": "object", "properties": {
    "verdict": {"type": "string", "enum": ["go", "revise"]},
    "notes": {"type": "array", "items": {"type": "string"}}}, "required": ["verdict", "notes"], "additionalProperties": False}

EDITOR_SYSTEM = """You are the story editor of a YouTube channel of funny, factual money stories about two fictional twin brothers. You get DATA and the PLAN of one video before any chapter is written. Fixing the plan is cheap; fixing written chapters is not. Say "revise" if any of these is weak, with one concrete note per problem:
- Hook: does the cold open set up a bet and a question a viewer wants answered, without giving away the final result? Do the title and thumbnail text state the bet plainly and make you curious?
- Stakes: does each chapter raise them? Is there a real moment where the saver nearly stops and one where the spender pushes back? Do the twins disagree out loud?
- Middle: does any stretch of chapters repeat the same build (a quirk, a family scene, a year-end balance, a button line)?
- Payoff: does the ending answer the question and call back to the cold open? Is the insight clear, from DATA, said once?
- People: is the cast consistent (partners and kids who arrive stay), are the twins' lives specific?
- Comedy: one escalating running gag, few other recurring props, jokes that work with sound only.
- Drawable: the animation draws only these props: {props}; these places: {places}; and the twins, mom, partners and kids. A running gag or recurring object outside that set (an animal, a gadget, a golf course) must be changed to one inside it, or to a spoken line. The story's own habit item counts as drawn (it is shown as the topic's icon), and so does what the people wear.
Otherwise "go" with no notes. Be strict but do not ask for things the rules forbid (new numbers, advice)."""


def _edit_outline(snap: dict, cfg: dict, outline: dict) -> dict:
    prompt = (f"DATA (JSON):\n{json.dumps(llm_view(snap), indent=1)}\n\nPLAN:\n{json.dumps(outline, indent=1)}\n\n"
              "Review the plan now.")
    return llm.structured(system=EDITOR_SYSTEM.format(props=", ".join(PROPS), places=", ".join(SCENES)), prompt=prompt,
                          schema=EDITOR_SCHEMA, model=cfg["llm"]["critic_model"],
                          backend=cfg["llm"]["backend"], effort="medium")


def _names(snap: dict, cfg: dict) -> dict:
    return {"channel": cfg["channel_name"], "saver": snap["saver"], "spender": snap["spender"],
            "end_age": snap.get("end_age", END_AGE), "years": snap.get("years", YEARS)}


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
        fb += ("\nYOUR PREVIOUS VERSION OF THIS CHAPTER WAS REJECTED. Fix these problems and keep what worked. Where a problem contradicts THE PLAN (its question, a date, an event), the problem wins: change that part of the plan in this chapter:\n- "
              + "\n- ".join(feedback) + "\nPrevious version:\n" + json.dumps(previous, indent=1) + "\n")
    prompt = (f"DATA (JSON):\n{json.dumps(llm_view(snap), indent=1)}\n\nTHE PLAN (title: {outline['title']}; "
              f"running gag: {outline['running_gag']}):\n{_plan_text(outline)}\n\nWRITE CHAPTER {i}: {json.dumps(ch)}\n{fb}\n"
              "Write it now.")
    out = llm.structured(system=CHAPTER_SYSTEM.format(**_names(snap, cfg), shots=_shot_menu()), prompt=prompt,
                         schema=_beat_schema(list(snap["_cards"])), model=cfg["llm"]["writer_model"],
                         backend=cfg["llm"]["backend"], effort="high")
    return {"title": ch["title"], "kind": ch["kind"], "draft": out["draft"], "beats": out["beats"]}


def check_outline(o: dict, snap: dict | None = None) -> list[str]:
    out = []
    if snap:
        final = snap[f"{snap['saver']}_fund_value"]
        if final in o["title"] + " " + o["thumbnail_text"]:
            out.append(f"The title or thumbnail text gives away the final fund value {final}; state the bet and ask the question instead")
    if len(o["thumbnail_text"].split()) > 5:
        out.append("thumbnail_text must be 2-4 words")
    kinds = [c["kind"] for c in o["chapters"]]
    if not kinds or kinds[0] != "cold_open" or kinds[-1] != "ending" or kinds.count("cold_open") != 1 or kinds.count("ending") != 1:
        out.append("Chapters must be one cold_open first, then chapters, then one ending last")
    if not 4 <= kinds.count("chapter") <= 7:
        out.append(f"Use 4 to 7 middle chapters; got {kinds.count('chapter')}")
    if not 5 <= o["minutes"] <= 9:
        out.append("minutes must be 5 to 9")
    for k in ("sign_spender", "sign_saver"):
        if not 1 <= len(o[k]) <= 14:
            out.append(f"{k} must be 1-14 characters")
    words = sum(c["words"] for c in o["chapters"])
    if abs(words - o["minutes"] * WPM) > 0.15 * o["minutes"] * WPM:
        out.append(f"The chapters plan {words} words but {o['minutes']} minutes is about {o['minutes'] * WPM}")
    if len(o["title"]) > 75:
        out.append("Title is over 70 characters")
    if any(len(c["title"]) > 44 for c in o["chapters"]):
        out.append("A chapter title is over 40 characters")
    return out


def _norm(word: str) -> str:
    return re.sub(r"^[^\w$]+|[^\w%]+$", "", word.lower())


def cue_index(narration: str, word: str) -> int | None:
    """Index of the first word of the narration that matches the cue word (punctuation and case ignored)."""
    words = [_norm(w) for w in narration.split()]
    target = _norm(word)
    return next((i for i, w in enumerate(words) if w == target), None) if target else None


def _required_cues(b: dict, snap: dict) -> list[str]:
    shot = b["shot"]
    if shot == "chart":
        f = snap["fund_biggest_fall"]
        return ["drop"] if f and b["from_age"] <= f["age"] - 1 and b["age"] >= f["age"] else []
    return {"fork": ["left", "right"], "pricetag": ["hit"], "jar": ["first"], "race": ["spent", "fund"],
            "bignumber": ["number"], "money": ["hit"], "whatif": ["ghost", "number"], "mirror": ["hit"],
            "reveal": ["spent", "fund"]}.get(shot, [])


def _check_chapter(ch: dict, plan: dict, snap: dict) -> list[str]:
    out = []
    beats = ch["beats"]
    if not beats:
        return ["The chapter has no shots"]
    words = sum(len(b["narration"].split()) for b in beats)
    if plan["kind"] == "cold_open" and words > 50:
        out.append(f"The cold open is {words} words; max 45 (about 20 seconds)")
    elif abs(words - plan["words"]) > max(35, 0.3 * plan["words"]):  # the spoken length is checked as a whole later
        out.append(f"The chapter is {words} words; the plan says {plan['words']}")
    ages_with_row = {r["age"] for r in snap["by_age"]}
    for k, b in enumerate(beats):
        n = len(b["narration"].split())
        name = f"Shot {k} ({b['shot']})"
        if n < 4 or n > 32:
            out.append(f"{name} has {n} words; use 6 to 26")
        end = snap.get("end_age", END_AGE)
        if not START_AGE <= b["from_age"] <= b["age"] <= end:
            out.append(f"{name} has from_age {b['from_age']} and age {b['age']}; use {START_AGE} <= from_age <= age <= {end}")
        allowed = SHOTS[b["shot"]]["cues"]
        for c in b["cues"]:
            if c["event"] not in allowed:
                out.append(f"{name} has a '{c['event']}' cue; this shot's cues are {', '.join(allowed)}")
            elif cue_index(b["narration"], c["word"]) is None:
                out.append(f"{name}: the cue word '{c['word']}' is not a word of its narration")
        have = {c["event"] for c in b["cues"]}
        missing = [e for e in _required_cues(b, snap) if e not in have]
        if missing:
            out.append(f"{name} needs cues for {', '.join(missing)}")
        if b["shot"] in ("bignumber", "whatif"):
            if b["card"] not in snap["_cards"] or (b["shot"] == "whatif" and not b["card"].startswith("whatif_")):
                out.append(f"{name} needs a card key{' starting with whatif_' if b['shot'] == 'whatif' else ''}; got '{b['card']}'")
            else:
                core = snap["_cards"][b["card"]]["value"].strip("−+%x")
                if core not in b["narration"]:
                    out.append(f"{name} shows {snap['_cards'][b['card']]['value']} but the narration does not say it")
        if b["shot"] in ("race", "money") and b["age"] not in ages_with_row:
            out.append(f"{name} is at age {b['age']}, which has no by_age row")
        if b["shot"] in ("chart", "money", "whatif", "calendar") and b["from_age"] >= b["age"] and b["shot"] != "whatif":
            out.append(f"{name} needs from_age below age (the range it draws)")
        if b["shot"] == "mirror" and b["react"] != b["react2"]:
            out.append(f"{name} is a mirror moment: react and react2 must be the same")
        if b["shot"] == "reveal" and plan["kind"] != "ending":
            out.append(f"{name}: the reveal shot belongs in the ending")
        if b.get("guest", "none") != "none":
            role, of = ("mom", "both") if b["guest"] == "mom" else (b["guest"].split("_")[0], b["guest"].split("_")[1].capitalize())
            cast = [c for c in plan.get("_cast", []) if c["role"] == role and (role == "mom" or c["of"] == of)]
            if not cast:
                out.append(f"{name} shows guest {b['guest']}, who is not in the plan's cast")
            elif b["age"] < cast[0]["from_age"]:
                out.append(f"{name} shows {cast[0]['name']} at age {b['age']}, before they arrive at {cast[0]['from_age']}")
            if b["shot"] not in ("together", "split", "closeup"):
                out.append(f"{name}: a guest can only be shown in together, split or closeup shots")
        if len(b["sticker"]) > 24:
            out.append(f"{name}: sticker is over 24 characters")
        if b["shot"] in ("together", "split", "closeup", "mirror"):  # a named family member must be in the picture
            for c in plan.get("_cast", []):
                shown = b.get("guest", "none") != "none" and (
                    c["role"] == "mom" if b["guest"] == "mom" else
                    (c["role"], c["of"]) == (b["guest"].split("_")[0], b["guest"].split("_")[1].capitalize()))
                if not shown and re.search(rf"\b{re.escape(c['name'])}\b", b["narration"]):
                    out.append(f"{name} names {c['name']} but does not show them (guest is {b.get('guest', 'none')}); a picture "
                               "shows one family member at most: name only the one shown, or say it on a shot without people")
    if plan["kind"] != "cold_open":
        ages = [b["age"] for b in beats]
        if any(b2 < b1 for b1, b2 in zip(ages, ages[1:])):
            out.append(f"Ages must not go down inside the chapter; got {ages}")
    stickers = sum(1 for b in beats if b["sticker"])
    if stickers > len(beats) // 4 + 1:
        out.append(f"{stickers} of {len(beats)} shots have a sticker; at most one in four, and only where it adds to the picture")
    spoken = len(re.findall(r"\$\d[\d,]*(?:\.\d+)?|\d+(?:\.\d+)?%", " ".join(b["narration"] for b in beats)))
    games = sum(1 for b in beats if b["shot"] in ("whatif", "bignumber"))
    budget = 2 if plan["kind"] == "cold_open" else 6 if plan["kind"] == "ending" else 3 + min(games, 3)
    if spoken > budget:
        out.append(f"The narration says {spoken} money amounts and percentages; keep it to {budget} or fewer: the number shots "
                   "show the totals on screen, so say only the ones that matter")
    for k, (a, b) in enumerate(zip(beats, beats[1:])):  # the same picture twice in a row looks like a frozen video
        if a["shot"] == b["shot"] and a["shot"] in ("closeup", "together", "split") and a["place"] == b["place"] \
                and a["action"] == b["action"] and a["twin"] == b["twin"]:
            out.append(f"Shots {k} and {k + 1} are the same picture ({a['shot']}, {a['place']}, {a['action']}); change the place, "
                       "the pose or the shot")
    kinds = [b["shot"] for b in beats]
    for a, b, c in zip(kinds, kinds[1:], kinds[2:]):
        if a == b == c:
            out.append(f"Three '{a}' shots in a row; vary the shots")
            break
    # a by_age amount said in the same shot as a different year is tied to the wrong moment
    year_of: dict[str, set[str]] = {}
    for r in snap["by_age"]:
        for v in r.values():
            if isinstance(v, str) and v.startswith("$"):
                year_of.setdefault(v, set()).add(r["month"][-4:])
    for k, b in enumerate(beats):
        years = set(re.findall(r"\b(?:19|20)\d{2}\b", b["narration"]))
        for m in re.findall(r"\$\d[\d,]*", b["narration"]):
            if years and m in year_of and not (years & year_of[m]):
                out.append(f"Shot {k} says {m} together with {', '.join(sorted(years))}, but {m} is the value in "
                           f"{' / '.join(sorted(year_of[m]))}; match the number to its year")
    rows = {r["age"]: r for r in snap["by_age"]}
    allowed = {snap["spend_per_month"], snap["invest_per_month"]} | {c["value"] for c in snap["_cards"].values()}
    allowed |= {v for v in all_strings(snap["what_if"])}
    for k, b in enumerate(beats):
        if plan["kind"] == "ending":
            break
        ok = allowed | {v for v in rows.get(b["age"], {}).values() if isinstance(v, str)}
        for m in re.finditer(r"\$\d{1,3}(?:,\d{3})*(?:\.\d+)?(?: million)?", b["narration"] + " " + b["sticker"]):
            if m.group(0) not in ok:
                out.append(f"{m.group(0)} in shot {k} (age {b['age']}) is not in the by_age row for age {b['age']}, a card or what_if; "
                           "the screen shows that row")
    return out


def _all_text(script: dict) -> list[str]:
    return [script["title"], script["thumbnail_text"], script["description"],
            *(b["narration"] for ch in script["chapters"] for b in ch["beats"]),
            *(b["sticker"] for ch in script["chapters"] for b in ch["beats"]),
            *(ch["title"] for ch in script["chapters"])]


def _check_numbers(texts: list[str], snap: dict) -> list[str]:
    view = llm_view(snap)
    values = list(all_numbers(view))
    literals: set[float] = {1.0, 2.0, 500.0, float(snap.get("years", YEARS)), *map(float, range(START_AGE, snap.get("end_age", END_AGE) + 1)),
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


# The twins are story characters: they never advise the viewer or present themselves as experts. Lines in quotes are
# the twins talking to each other, so "you should" there is story; outside quotes it is advice to the viewer.
ADVICE = [r"\byou (?:should|could|need to|have to|ought to|might want to|can too)\b", r"\bhere'?s (?:how|why you|what you)\b",
          r"\b(?:the|our|my|a) (?:lesson|takeaway|moral)\b", r"\bpro tip\b", r"\b(?:i|we) recommend\b",
          r"\bstart (?:saving|investing) (?:now|today|early)\b", r"\bdon'?t be like\b", r"\bsmart move\b",
          r"\bbest way to\b", r"\bif you\b", r"\byour (?:money|portfolio|savings|future|own)\b", r"\btakeaways?\b",
          r"\bstay(?:ed|ing)? invested\b", r"\btime in the market\b", r"\bthe moral\b", r"\bremember,? (?:kids|folks|everyone)\b"]
PERSONA = [r"\bfinancial (?:advis[eo]r|expert|planner|coach)\b", r"\bas an? (?:expert|advis[eo]r|professional)\b",
           r"\b(?:trust me|take it from me)\b"]


def _check_advice(texts: list[str]) -> list[str]:
    out = []
    for text in texts:
        outside = re.sub(r"[\"“][^\"”]*[\"”]|(?<!\w)'[^']*'(?!\w)", " ", text).lower()
        for pat in ADVICE:
            m = re.search(pat, outside)
            if m:
                out.append(f"'{m.group(0)}' speaks to the viewer like advice; the twins are story characters, never advisers")
        for pat in PERSONA:
            m = re.search(pat, text.lower())
            if m:
                out.append(f"'{m.group(0)}' makes someone an expert; nobody in the story presents as a financial expert")
    return out


CURRENCIES = r"(?:yen|won|euros?|€|£|pounds? sterling|pounds?|kroner|krone|kronor|krona|guilders?|francs?|yuan|rupees?|pesos?|rubles?|marks?)"


def _check_currency(texts: list[str]) -> list[str]:
    """Owner's rule: an amount in another currency needs its US-dollar figure next to it (this channel has none in DATA)."""
    for t in texts:
        m = re.search(rf"(?:[€£]\s?\d[\d,.]*|\b\d[\d,.]*\s*(?:million|billion|thousand)?\s*{CURRENCIES}\b)", t, re.I)
        if m and not re.search(r"\$\d|\bdollars?\b", t):
            return [f"'{m.group(0)}' is not in US dollars: use dollar amounts from DATA only (or a comparison)"]
    return []


def check_holds(script: dict, timings: dict, limit: float = 9.0) -> list[str]:
    """Quality gate: no shot holds longer than `limit` seconds without a new event (start, a cue, the end)."""
    words: dict[int, list[dict]] = {}
    for w in timings["words"]:
        words.setdefault(w["segment"], []).append(w)
    out = []
    for i, (seg, t) in enumerate(zip(script["segments"], timings["segments"])):
        if seg["kind"] in ("pause", "title"):
            continue
        ws = words.get(i, [])
        marks = [t["start"], t["end"]]
        for c in seg.get("cues", []):
            k = cue_index(seg["narration"], c["word"])
            if k is not None and k < len(ws):
                marks.append(ws[k]["start"])
        marks.sort()
        gap = max(b - a for a, b in zip(marks, marks[1:]))
        if gap > limit:
            out.append(f"The {seg.get('shot', 'shot')} shot \"{seg['narration'][:50]}...\" holds {gap:.0f}s with nothing new on "
                       f"screen (max {limit:.0f}s): split it into two shots or pin a cue later in it")
    return out


def _check_words(texts: list[str]) -> list[str]:
    out = _check_advice(texts) + _check_currency(texts)
    lowered = " ".join(texts).lower()
    for pat in RISKY:
        m = re.search(pat, lowered)
        if m:
            out.append(f"Advice/prediction wording not allowed: '{m.group(0)}'")
    if re.search(r"\bSPY\b", " ".join(texts)):
        out.append("Say 'an S&P 500 index fund', not the ticker")
    return out


AI_TELLS = [r"\bsomehow\b", r"nobody could see", r"\bjust kept going\b", r"little did (he|they) know", r"\bin the end,",
            # finance-guru cliches (audit 8 Dec)
            r"here'?s the thing", r"(power|magic|miracle) of compound(ing| interest)?", r"game.?changer", r"time in the market",
            r"pay yourself first", r"financial freedom", r"slow and steady", r"latte factor", r"make your money work",
            r"eighth wonder", r"the real (lesson|secret)", r"let that sink in", r"and that'?s the point",
            r"\bit turns out\b", r"\bbuckle up\b", r"\bspoiler\b"]


def _ngrams(text: str, n: int = 3) -> list[str]:
    w = [x for x in re.findall(r"[a-z']+", text.lower()) if x not in STOP and x not in ("max", "sam")]
    return [" ".join(w[i:i + n]) for i in range(len(w) - n + 1)]


def _whole_video_problems(script: dict, snap: dict) -> dict[int, list[str]]:
    """Problems that only show across chapters; each is filed under the chapter that should change."""
    probs: dict[int, list[str]] = {}
    add = lambda i, m: probs.setdefault(i, []).append(m)  # noqa: E731
    chs = script["chapters"]
    s, p = snap["saver"], snap["spender"]
    # the cold open sets up the question; the ending pays it off
    final = {snap[f"{s}_fund_value"], snap[f"{s}_gain"], f"{snap[f'{s}_value_times_put_in']}"}
    cold = " ".join(b["narration"] + " " + b["sticker"] for b in chs[0]["beats"])
    for v in final:
        if v and v in cold:
            add(0, f"The cold open says {v}, the final result; set up the bet and the question instead and keep the answer for the ending")
    if any(b["card"] in ("fund_value", "gain", "times_put_in") for b in chs[0]["beats"]):
        add(0, "The cold open shows the final result card; keep it for the ending")
    # phrases repeated across chapters (template feel)
    seen: dict[str, list[int]] = {}
    for i, ch in enumerate(chs):
        for g in set(_ngrams(" ".join(b["narration"] for b in ch["beats"]))):
            seen.setdefault(g, []).append(i)
    for g, where in seen.items():
        if len(where) >= 3:
            for i in where[2:]:
                add(i, f"The phrase '{g}' is in chapters {where}; say it differently here")
    # each exact amount at most twice
    said: dict[str, list[int]] = {}
    for i, ch in enumerate(chs):
        for m in re.findall(r"\$\d[\d,]*(?:\.\d+)?", " ".join(b["narration"] for b in ch["beats"])):
            said.setdefault(m, []).append(i)
    for m, where in said.items():
        if len(where) > 2:
            add(where[-1], f"{m} is said {len(where)} times in the video; say it at most twice (the screen can show it)")
    # balance read-outs and closeups
    tallies = [(i, k) for i, ch in enumerate(chs) for k, b in enumerate(ch["beats"]) if b["shot"] in ("race", "money")]
    if len(tallies) > 5:
        add(tallies[-1][0], f"{len(tallies)} race/money shots in the video; use at most 5, the rest of the story is people")
    for i, ch in enumerate(chs):
        close = sum(b["shot"] == "closeup" for b in ch["beats"])
        if len(ch["beats"]) >= 6 and close > 0.5 * len(ch["beats"]):
            add(i, f"{close} of {len(ch['beats'])} shots are closeups; vary with together, split and number shots")
        text = " ".join(b["narration"] for b in ch["beats"]).lower()
        for pat in AI_TELLS:
            m = re.search(pat, text)
            if m:
                add(i, f"Stock phrasing '{m.group(0)}'; say it in a fresher, more specific way")
        if len(re.findall(r"\w: [A-Za-z]", " ".join(b["narration"] for b in ch["beats"]))) > 1:
            add(i, "More than one colon reveal ('X: Y') in the chapter; vary the sentence shapes")
        for b in ch["beats"]:
            if b["shot"] == "chart" and any(c["event"] == "drop" for c in b["cues"]) and "%" in b["sticker"]:
                add(i, "A chart with the fall must not carry a second percentage sticker; leave the sticker empty")
    return probs


_TWIN_AGE_RE = re.compile(r"\b(?:twins|brothers|both|Max|Sam|they)\s+(?:were|was|are|turned|turn)\s+(\d{2})\b", re.I)


def _check_year_ages(texts: list[str], snap: dict) -> list[str]:
    """A sentence that names a year and the twins' age must agree with the story's calendar ("In 2023, when the
    twins were 33" is wrong when they turn 33 in January 2024)."""
    if not snap.get("start_month"):
        return []
    first = dt.datetime.strptime(snap["start_month"], "%B %Y")
    out = []
    for text in texts:
        for sent in re.split(r"(?<=[.!?])\s+", text):
            ages = [int(a) for a in _TWIN_AGE_RE.findall(sent)]
            years = [int(y) for _, y in _DATE_RE.findall(sent)]
            for y in years:
                ok = {int(START_AGE + ((y - first.year) * 12 + m - first.month) / 12) for m in range(1, 13)}
                for a in ages:
                    if a not in ok:
                        out.append(f'"{sent.strip()}": in {y} the twins were {" or ".join(map(str, sorted(ok)))}, not {a}')
    return out


_FUND_OWNER_RE = re.compile(r"\b(Max|Sam)'s (?:fund|money|account|pot)\b([^.?!$]{0,40})(\$\d{1,3}(?:,\d{3})*)")


def _check_fund_owner(texts: list[str], snap: dict) -> list[str]:
    """"Max's fund ... stood at $X" must use one of Max's own fund values, not another figure from DATA that happens
    to be there (the gap to a what-if, a total spent)."""
    def vals(o, name):
        if isinstance(o, dict):
            for k, v in o.items():
                if k.startswith(f"{name}_") and ("fund" in k or "value" in k) and isinstance(v, str):
                    yield v
                yield from vals(v, name)
        elif isinstance(o, list):
            for v in o:
                yield from vals(v, name)
    out = []
    for text in texts:
        for name, mid, amount in _FUND_OWNER_RE.findall(text):
            if re.search(r"\b(would|if|could)\b", mid):
                continue  # a what-if, said as one
            own = set(vals(snap, name))
            if own and amount not in own:
                out.append(f'"{name}\'s fund ... {amount}": {amount} is not {name}\'s fund in DATA ({", ".join(sorted(own))[:160]})')
    return out


def chapter_problems(script: dict, snap: dict) -> dict[int, list[str]]:
    """Problems per chapter index; -1 holds problems of the whole video."""
    probs: dict[int, list[str]] = {}
    for i, (ch, plan) in enumerate(zip(script["chapters"], script["outline"]["chapters"])):
        texts = [b["narration"] for b in ch["beats"]] + [b["sticker"] for b in ch["beats"] if b["sticker"]]
        p = _check_chapter(ch, {**plan, "_cast": script["outline"].get("cast", [])}, snap) + _check_numbers(texts, snap) + _check_words(texts)
        p += _check_year_ages(texts, snap) + _check_fund_owner(texts, snap)
        if p:
            probs[i] = list(dict.fromkeys(p))
    whole = _check_numbers([script["title"], script["thumbnail_text"], script["description"]], snap)
    whole += _check_words([script["title"], script["description"]])
    words = sum(len(b["narration"].split()) for ch in script["chapters"] for b in ch["beats"])
    target = script["outline"]["minutes"] * WPM
    if abs(words - target) > 0.2 * target:
        whole.append(f"The video is {words} words; {script['outline']['minutes']} minutes needs about {target}")
    narration = " ".join(b["narration"] for ch in script["chapters"] for b in ch["beats"])
    forks = sum(b["shot"] == "fork" for ch in script["chapters"] for b in ch["beats"])
    if forks > 1:
        whole.append(f"The fork shot is used {forks} times; once is enough")
    for name in NAMES:
        if name not in narration:
            whole.append(f"{name} is never named in the narration")
    for i, ps in _whole_video_problems(script, snap).items():
        probs[i] = list(dict.fromkeys(probs.get(i, []) + ps))
    if whole:
        probs[-1] = whole
    return probs


PAUSE = {"none": 0.0, "short": 0.35, "long": 0.8}
CHAPTER_GAP = 0.5  # a breath between chapters


def _assemble(outline: dict, chapters: list[dict]) -> dict:
    """Voice segments: one per shot, silences for pauses, the spoken title after the cold open."""
    segments = []
    for i, ch in enumerate(chapters):
        ident = IDENTS[sum(map(ord, outline.get("title", ""))) % len(IDENTS)]
        if i == 1 and ident:
            stamp = "Money" if "Money" in ident else ident.split()[-1]
            segments.append({"kind": "title", "shot": "title", "narration": ident, "chapter": -1, "age": START_AGE,
                             "from_age": START_AGE, "cues": [{"event": "stamp", "word": stamp}], "sticker": ""})
            segments.append({"kind": "pause", "narration": "", "silence": 0.4, "chapter": -1})
        for k, b in enumerate(ch["beats"]):
            segments.append({**b, "kind": f"{ch['kind']}:{i}", "chapter": i, "first": k == 0})
            gap = PAUSE.get(b.get("pause", "none"), 0.0) + (CHAPTER_GAP if k == len(ch["beats"]) - 1 else 0.0)
            if gap:
                segments.append({"kind": "pause", "narration": "", "silence": gap, "chapter": i})
    return {"title": outline["title"], "thumbnail_text": outline["thumbnail_text"], "description": outline["description"],
            "tags": outline["tags"], "outline": outline, "chapters": chapters, "segments": segments}


_STATE: dict = {}


NUMBER_SHOTS = {"jar", "chart", "money", "race", "bignumber", "calendar", "reveal", "whatif", "pricetag"}


def _trim_stickers(chapter: dict) -> dict:
    """At most one sticker in four shots (plus one): extra stickers are decoration, so code drops them instead of
    sending the chapter back. Stickers on number shots are kept first, then the earliest others."""
    beats = chapter.get("beats", [])
    room = len(beats) // 4 + 1
    have = [k for k, b in enumerate(beats) if b.get("sticker")]
    if len(have) > room:
        keep = set(sorted(have, key=lambda k: (beats[k]["shot"] not in NUMBER_SHOTS, k))[:room])
        for k in have:
            if k not in keep:
                beats[k]["sticker"] = ""
    return chapter


def write_script(snap: dict, cfg: dict, history_titles: list[str], feedback: list[str] | None = None) -> dict:
    """Outline, then chapters in parallel, then rewrite only the chapters with problems (twice at most).
    With feedback from the pipeline (critic or length), only the chapters it names are rewritten."""
    tagged = {}
    for f in feedback or []:
        m = re.search(r"\[chapter (\d+)\]", f)
        if m:
            tagged.setdefault(int(m.group(1)), []).append(f)
    polish = bool(feedback) and all("(polish)" in f for f in feedback)
    before = None
    # a thing the animation cannot draw in five or more places comes from the plan (the running gag): plan again
    undrawable = sum("which this shot does not show" in f for f in (feedback or []))
    if undrawable >= 5:  # a few separate misses are fixed chapter by chapter; many come from the plan
        feedback = [f for f in feedback if "which this shot does not show" in f] + [
            "The plan relies on something the animation cannot draw (see above); change the running gag or the recurring "
            "object to one from the drawn set, or to spoken lines"]
        tagged = {}
    if feedback and _STATE.get("outline") and (tagged or any("words" in f for f in feedback)) and undrawable < 5:
        outline, chapters = _STATE["outline"], _STATE["chapters"]
        before = [dict(c) for c in chapters]
        todo = tagged or {i: [f for f in feedback] for i in range(len(chapters)) if chapters[i]["kind"] == "chapter"}
    else:
        outline, problems, edited = None, list(feedback or []), False
        _STATE.pop("critic_seen", None)
        for _ in range(cfg["llm"]["max_attempts"]):
            print("   outline ...")
            outline = _outline(snap, cfg, history_titles, problems)
            problems = check_outline(outline, snap)
            if not problems and not edited:
                edited = True  # one story-editor pass on the plan, before any chapter is written
                review = _edit_outline(snap, cfg, outline)
                if review["verdict"] == "revise" and review["notes"]:
                    problems = [f"Story editor: {n}" for n in review["notes"]]
            if not problems:
                break
            print("   outline rejected:", *problems, sep="\n   - ")
        print(f"   {outline['minutes']} min, {len(outline['chapters'])} parts: {outline['title']}")
        # one after another, so each chapter sees the ones before it and does not repeat them
        chapters = []
        for i in range(len(outline["chapters"])):
            print(f"   chapter {i} ...")
            chapters.append(_trim_stickers(_write_chapter(snap, cfg, outline, i, others=dict(enumerate(chapters)))))
        todo = {}
    for _ in range(3):
        if todo:
            print(f"   rewriting chapters {sorted(todo)} ...")
            for i in sorted(todo):  # each rewrite sees all the other chapters as they are now
                others = {k: c for k, c in enumerate(chapters) if k != i}
                chapters[i] = _trim_stickers(_write_chapter(snap, cfg, outline, i, todo[i], chapters[i], others))
        script = _assemble(outline, chapters)
        todo = {i: p for i, p in chapter_problems(script, snap).items() if i >= 0}
        if not todo:
            break
    if polish and before and chapter_problems(_assemble(outline, chapters), snap):
        print("   the polish broke a check; keeping the version that passed")
        chapters = before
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
- the first sentence does not ask the video's question (the angle), or the story is a list of events ("and then") with no turn and no decisive moment;
- a line has nothing new to show (no new place, action, number or turn on screen) and could be cut;
- a price of the twins' choices is presented as a fact instead of an assumption;
- it gives investment advice, a prediction or a promise ("you should", "will", "guaranteed");
- a joke is mean, or about a group of people;
- a chapter repeats another chapter almost word for word, or the video feels like a template (every chapter built the same way);
- a chapter reads like a ledger (numbers one after another with no story) or has no life moment of the twins at all;
- the video does not deliver its angle (the question is never asked clearly or never answered);
- a twin or the narrator gives the viewer advice, a tip, a lesson or a recommendation ("you", "your money", "the takeaway", "stay invested", "time in the market"), or someone presents as an expert: they are story characters, not advisers;
- three or more chapters share the same build; the cold open gives away the final result; the narrator states a lesson to the viewer ("that's why you should...", "the lesson: start early"). A twin's own opinion about his choice, said in character, is fine (at most "low");
- a shot's picture (shot type, place, sticker) cannot show what its narration says (e.g. a plane cabin moment drawn on a beach);
- a line contradicts what the story already said (a twin "kept adding money" after he stopped, "exactly" for numbers that only come close, a date that does not fit the order of events);
- more than 3 jokes in a chapter do not land.
Mark "low" for other style problems, single jokes that do not land (say how to fix them), stock AI phrasing and small picture mismatches. Give the chapter index of each issue (-1 for title or description). verdict = "revise" only if there is at least one high issue."""


def critic_review(snap: dict, script: dict, cfg: dict, system: str | None = None) -> dict:
    demo = ("NOTE: this is a pipeline test on fictional demo prices; the video is watermarked DEMO and never "
            "published. Do not flag the demo status itself.\n\n" if snap.get("is_demo") else "")
    shown = {"title": script["title"], "thumbnail_text": script["thumbnail_text"], "description": script["description"],
             "angle": script["outline"].get("angle"),
             "spine": script["outline"].get("spine"), "cast": script["outline"].get("cast"),
             "chapters": [{"index": i, "title": c["title"],
                           "shots": [f"[{b['shot']} | {b['place']}/{b['place2']} | {b['sticker']}] {b['narration']}" for b in c["beats"]]}
                          for i, c in enumerate(script["chapters"])]}
    r = llm.structured(system=system or CRITIC_SYSTEM, prompt=f"{demo}DATA:\n{json.dumps(llm_view(snap), indent=1)}\n\nTEXT:\n"
                       f"{json.dumps(shown, indent=1)}", schema=CRITIC_SCHEMA, model=cfg["llm"]["critic_model"],
                       backend=cfg["llm"]["backend"], effort="medium")
    r["issues"] += check_drawable(script, cfg, snap)  # long videos and Shorts: the script against the drawn set
    if any(i["severity"] == "high" for i in r["issues"]):
        r["verdict"] = "revise"
    for i in r["issues"]:  # the pipeline only sees "problem": tag it so only that chapter is rewritten
        if i["chapter"] >= 0:
            i["problem"] = f"[chapter {i['chapter']}] {i['problem']}"
    # once per video, the low notes on chapters count too: one polishing rewrite of those chapters
    lows = [i for i in r["issues"] if i["severity"] == "low" and i["chapter"] >= 0]
    first = not _STATE.get("critic_seen")
    _STATE["critic_seen"] = True
    if lows and first and not any(i["severity"] == "high" for i in r["issues"]):
        for i in lows:
            i["severity"] = "high"
            i["problem"] += " (polish)"
        r["verdict"] = "revise"
    return r


DRAWN_SCHEMA = {"type": "object", "properties": {"missing": {"type": "array", "items": {"type": "object", "properties": {
    "chapter": {"type": "integer"}, "shot": {"type": "integer"}, "thing": {"type": "string"}, "use_prop": {"type": "string"}},
    "required": ["chapter", "shot", "thing", "use_prop"], "additionalProperties": False}}}, "required": ["missing"], "additionalProperties": False}

DRAWN_SYSTEM = """You check an animated video's shot list against what the animation can draw. Everything on screen is
drawn from a fixed set. For every shot, find each physical thing or place the narration asks the viewer to SEE at that
moment (an object someone holds, gives, opens, reads or points at; a shop or place they are in; a person who acts).
List it under "missing" only if the moment DEPENDS on seeing it (the joke or the beat needs the picture) and the shot
cannot show it: it is not the shot's prop, not its place or place2, not its guest or one of the twins, and not a
number, chart, card or sticker the shot type draws. Do not list things that are only mentioned, background details
(a letter he got, a statement, a station he passes), feelings, ideas, money amounts or sounds. If a drawn prop fits,
give it in "use_prop" (the writer then only sets the shot's prop); else "use_prop" is "none". Things that are merely close are missing (a cake is
not "party", a label maker is not "binder", a barber or a gym is not "shop", two presents are not "gift").

THE DRAWN SET
props: {props}
places: {places}
people: Max, Sam, guests {guests}
{habit}
What people wear (a suit, a jacket, pajamas, glasses, a dress) and how they look is part of their drawing: never list it.
Ordinary actions the people do with their hands or bodies (measuring, pointing, carrying a thing) need no prop. But
people are only drawn standing side by side: a person carried, lifted, held in someone's arms or inside someone's
coat is missing whenever the moment shows it (give the moment, e.g. "Elsie zipped inside his coat")."""


def check_drawable(script: dict, cfg: dict, snap: dict | None = None) -> list[dict]:
    """Things the narration shows that the animation has no drawing for (audit 8 Dec: the missing cake, glasses and
    presents, and the label maker). Returned as high critic issues on their chapters, so the writer rewrites them."""
    lines = []
    for i, c in enumerate(script["chapters"]):
        for k, b in enumerate(c["beats"]):
            lines.append(f"chapter {i} shot {k} [{b['shot']} | place {b.get('place')}/{b.get('place2')} | prop {b.get('prop', 'none')} | "
                         f"guest {b.get('guest', 'none')}] {b['narration']}")
    habit = (f"The story's habit ({snap['spender_habit']}) is drawn as the prop '{snap['_icon']}': a moment that needs "
             f"the thing the spender buys uses that prop.") if snap else ""
    r = llm.structured(system=DRAWN_SYSTEM.format(props=", ".join(PROPS), places=", ".join(SCENES), guests=", ".join(GUESTS), habit=habit),
                       prompt="SHOTS:\n" + "\n".join(lines), schema=DRAWN_SCHEMA, model=cfg["llm"]["critic_model"],
                       backend=cfg["llm"]["backend"], effort="low")
    out = []
    for m in r["missing"]:
        try:
            beat = script["chapters"][m["chapter"]]["beats"][m["shot"]]
        except (IndexError, KeyError):
            continue
        if m["use_prop"] in PROPS and beat["shot"] in PROP_SHOTS:
            # a drawn prop fits: set it here instead of sending the chapter back to the writer
            beat["prop"] = m["use_prop"]
            for seg in script["segments"]:
                if seg.get("chapter") == m["chapter"] and seg.get("narration") == beat["narration"]:
                    seg["prop"] = m["use_prop"]
            print(f"   prop set: chapter {m['chapter']} shot {m['shot']} -> {m['use_prop']} ({m['thing']})")
            continue
        out.append({"severity": "high", "chapter": m["chapter"],
                    "problem": f"Shot {m['shot']} needs the viewer to see '{m['thing']}', which this shot does not show: rewrite "
                               f"the moment so it works without seeing it, or put it in a closeup, together or split shot with a drawn prop."})
    return out


PROP_SHOTS = {"closeup", "together", "split"}  # the shots that draw a prop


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


def _music_spans(script: dict, timings: dict) -> list[tuple[float, float, str]]:
    """(start, end, mood) per chapter in voice time; the title belongs to the cold open."""
    moods = [c.get("mood", "light") for c in script["outline"]["chapters"]]
    starts: dict[int, float] = {}
    for seg, t in zip(script["segments"], timings["segments"]):
        ch = seg.get("chapter", -1)
        if ch >= 0 and ch not in starts:
            starts[ch] = 0.0 if not starts else t["start"]
    order = sorted(starts)
    return [(starts[c], starts[order[k + 1]] if k + 1 < len(order) else timings["duration"], moods[c] if c < len(moods) else "light")
            for k, c in enumerate(order)]


def mix_music(voice_wav, script: dict, timings: dict, cfg: dict) -> list[dict]:
    from . import musicbed
    return musicbed.mix(voice_wav, _music_spans(script, timings), script["title"], tail=END_CARD)


def music_credits(script: dict) -> list[str]:
    from . import musicbed
    moods = [c.get("mood", "light") for c in script["outline"]["chapters"]]
    used, seen = [], set()
    for t in musicbed.pick(moods, script["title"]):
        if t["file"] not in seen:
            seen.add(t["file"])
            used.append(t)
    return musicbed.credits(used)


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
        "Script drafted with AI assistance from the data above and reviewed by a human before publishing. "
        "Voice is synthetic (AI). Characters and animation made in code.",
        "",
        *(["Music:", *credits] if (credits := music_credits(script)) else ["Music: the Money Twins theme, made in code."]),
        "For information and entertainment only. Not financial advice.",
        "",
        "#personalfinance #investing #moneytwins",
    ]
    return "\n".join(lines)


def _transition(shots: list[dict], i: int) -> str:
    """How shot i comes in: a paper sheet at a new chapter, an iris into the title, else a cut or a whip pan."""
    x = shots[i]
    if i == 0:
        return "cut"
    if x["type"] == "title":
        return "iris"
    if x["first"] or shots[i - 1]["type"] == "title":
        return "paper"
    numbers = {"bignumber", "race", "money", "whatif", "chart", "jar", "pricetag", "reveal", "calendar"}
    if x["type"] in ("closeup", "mirror") or (x["type"] in numbers) != (shots[i - 1]["type"] in numbers):
        return "cut"
    return "whip" if i % 2 else "cut"


def _prices(bars: list[dict], fall: dict | None, window: list[str] | None = None) -> list[dict]:
    """The fund's price for the chart shot: the last close of each week, plus the exact top and bottom days."""
    rows = _rows(bars, window)
    keep = {fall["from"], fall["to"]} if fall else set()
    out = []
    for i, r in enumerate(rows):
        week_end = i == len(rows) - 1 or dt.date.fromisoformat(rows[i + 1]["date"]).isocalendar()[1] != \
            dt.date.fromisoformat(r["date"]).isocalendar()[1]
        if week_end or r["date"] in keep:
            out.append({"d": r["date"], "c": round(r["adj"], 4)})
    return out


STOP = {"the", "a", "an", "and", "or", "but", "of", "to", "in", "on", "at", "for", "with", "from", "by", "it", "its",
        "was", "were", "is", "are", "be", "been", "had", "has", "have", "he", "she", "they", "them", "his", "her",
        "their", "that", "this", "then", "than", "as", "so", "not", "no", "about", "into", "over", "after", "still"}


def _accents(ws: list[dict]) -> list[float]:
    """Stressed words (absolute times) for nods: 1 per phrase, 2 in a long one. Numbers, names and long words win."""
    out, phrase = [], []

    def flush():
        scored = []
        for j, w in enumerate(phrase):
            k = _norm(w["text"])
            if not k or k in STOP:
                continue
            score = len(k) / 8 + (3 if any(c.isdigit() for c in k) else 0) + (2 if j and w["text"][:1].isupper() else 0)
            scored.append((score, w["start"]))
        for _, at in sorted(scored, reverse=True)[:2 if len(phrase) >= 8 else 1]:
            if all(abs(at - o) > 0.6 for o in out):
                out.append(at)
        phrase.clear()

    for w in ws:
        phrase.append(w)
        if re.search(r"[.?!,;:]['\"’”]?$", w["text"]):
            flush()
    flush()
    return sorted(round(a, 2) for a in out)


ORIGINALITY_GATE = True  # the same fall+plan as a recent video stops the job; the same insight goes back to the writer
END_CARD = 3.0  # seconds of end card after the last line; the music plays through it
ENVELOPE = True  # the pipeline stores the voice loudness per frame (mouths) before the music goes in


def envelope(wav_path, fps: int = 30) -> str:
    """Voice loudness per video frame as one digit 0-9: RMS per frame, scaled to the loud end, with a gate so
    pauses read as a closed mouth."""
    import numpy as np
    import soundfile as sf
    voice, sr = sf.read(str(wav_path))
    mono = voice.mean(axis=1) if voice.ndim > 1 else voice
    hop = sr / fps
    n = int(len(mono) / hop)
    rms = np.array([np.sqrt(np.mean(mono[int(i * hop):int((i + 1) * hop)] ** 2) + 1e-12) for i in range(n)])
    ref = np.percentile(rms, 95) or 1.0
    lvl = np.clip(rms / ref, 0, 1)
    lvl[lvl < 0.12] = 0
    return "".join(str(int(round(x * 9))) for x in lvl)


def _talk(narration: str, ws: list[dict], default: str, who: dict[str, str] | None = None) -> list[dict]:
    """Who speaks when: words inside quotes are a line of the person named just before or after it (a twin or the
    cast, mapped to the drawn look by `who`), else `default`."""
    who = who or {n: n for n in NAMES}
    words = narration.split()
    out, inside, start, speaker = [], False, 0, default
    for k, w in enumerate(words):
        opens = w.startswith(("'", '"', "‘", "“"))
        closes = w.rstrip(".,!?;:").endswith(("'", '"', "’", "”")) and (len(w) > 1 or inside)
        if opens and not inside:
            inside, start = True, k
            near = [x.strip(".,!?;:'\"").capitalize() for x in words[max(0, k - 4):k]]
            speaker = next((who[n] for n in reversed(near) if n in who), None)
        if inside and (closes and (k > start or w.count("'") + w.count('"') >= 2)):
            inside = False
            if speaker is None:
                after = [x.strip(".,!?;:'\"").capitalize() for x in words[k + 1:k + 4]]
                speaker = next((who[n] for n in after if n in who), default)
            if k < len(ws):
                out.append({"who": speaker, "start": ws[start]["start"], "end": ws[k]["end"]})
    return out


_MONTH_NAMES = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october",
                "november", "december"]
_DATE_RE = re.compile(r"(?:\b(" + "|".join(_MONTH_NAMES) + r")\s+(?:\d{1,2},?\s+)?)?\b((?:19|20)\d\d)\b(?!s)", re.I)


SUIT_RE = re.compile(r"\b(suits?|tie|ties|tuxedos?|blazers?)\b", re.I)


def named_ages(text: str, start_month: str, end_age: float) -> tuple[float, float] | None:
    """The span of ages that the dates named in `text` cover ("March 2020", "2019", "February 19, 2020"): from the
    first named month (January for a bare year) to the end of the last (December for a bare year), clipped to the
    story. None when no date inside the story is named. Shots are planned at whole ages, so a line about February 2020
    at age 32 would otherwise draw a chart or calendar that stops in mid-2019."""
    first = dt.datetime.strptime(start_month, "%B %Y")  # "June 2012"
    y0, m0 = first.year, first.month
    spans = []
    for mon, yr in _DATE_RE.findall(text):
        y = int(yr)
        a, b = (_MONTH_NAMES.index(mon.lower()) + 1,) * 2 if mon else (1, 12)
        lo = START_AGE + ((y - y0) * 12 + a - m0) / 12
        hi = START_AGE + ((y - y0) * 12 + b - m0) / 12  # the start of the last named month
        if hi > START_AGE and lo < end_age:
            spans.append((max(START_AGE, lo), min(end_age, hi)))
    return (min(a for a, _ in spans), max(b for _, b in spans)) if spans else None


def build_props(job_id: str, snap: dict, script: dict, timings: dict, cfg: dict) -> dict:
    segs, seg_t = script["segments"], timings["segments"]
    words: dict[int, list[dict]] = {}
    for w in timings["words"]:
        words.setdefault(w["segment"], []).append(w)
    voiced = [i for i, x in enumerate(segs) if x["kind"] != "pause"]
    s, p = snap["saver"], snap["spender"]
    o = script["outline"]
    rows = {r["age"]: r for r in snap["by_age"]}
    # names that can speak: the twins, and the cast by their drawn look
    who = {n: n for n in NAMES}
    for c in o.get("cast", []):
        who[c["name"].split()[0].capitalize()] = "mom" if c["role"] == "mom" else f"{c['role']}_{('max' if c['of'] == 'Max' else 'sam')}"
    shots = []
    for n, i in enumerate(voiced):
        x, t = segs[i], seg_t[i]
        ws = words.get(i, [])
        cue_at = {}
        for c in x.get("cues", []):
            k = cue_index(x["narration"], c["word"])
            if k is not None and k < len(ws):
                cue_at.setdefault(c["event"], ws[k]["start"])
        ch = script["chapters"][x["chapter"]] if x["chapter"] >= 0 else None
        age = x.get("age", START_AGE)
        from_age = x.get("from_age", age)
        named = named_ages(x["narration"], snap["start_month"], snap.get("end_age", END_AGE))
        if named and x.get("shot") == "calendar":
            from_age, age = named  # a calendar shows the year the line names
        elif named and x.get("shot") in DATED_SHOTS:
            # the picture covers the months the line names (charts, counters)
            from_age, age = min(from_age, named[0]) if from_age < age else from_age, max(age, named[1])
        shots.append({
            "type": x.get("shot", "closeup"), "start": 0.0 if n == 0 else t["start"],
            "end": seg_t[voiced[n + 1]]["start"] if n + 1 < len(voiced) else timings["duration"],
            "chapter": x["chapter"], "chapterKind": ch["kind"] if ch else "title", "first": bool(x.get("first")),
            "age": age, "fromAge": from_age, "twin": x.get("twin", s),
            "place": x.get("place", "park"), "action": x.get("action", "idle"), "react": x.get("react", "idle"),
            "place2": x.get("place2", "park"), "action2": x.get("action2", "idle"), "react2": x.get("react2", "idle"),
            "card": x.get("card", "none"), "sticker": x.get("sticker", ""), "prop": x.get("prop", "none"),
            "guest": x.get("guest", "none"), "cueAt": cue_at,
            # the twins dress up when the line is about suits or ties, and at weddings
            "suit": bool(SUIT_RE.search(x["narration"])) or "wedding" in (x.get("place"), x.get("place2")),
            "words": [{"text": w["text"], "start": w["start"], "end": w["end"]} for w in ws],
            "talk": _talk(x["narration"], ws, x.get("twin", s), who) if x.get("shot") != "title" else [],
            "accents": _accents(ws),
        })
    for i in range(len(shots)):
        shots[i]["transition"] = _transition(shots, i)
    chapters = []
    for i, ch in enumerate(script["chapters"]):
        first = next((x for x in shots if x["chapter"] == i and x["first"]), None)
        if first is None:
            continue
        row = rows.get(max(START_AGE + 1, first["age"]))
        chapters.append({"index": i, "kind": ch["kind"], "title": ch["title"], "start": first["start"],
                         "spent": row[f"{p}_spent"] if row and ch["kind"] == "chapter" else "",
                         "fund": row[f"{s}_fund_value"] if row and ch["kind"] == "chapter" else ""})
    used = {x["card"] for x in shots if x["card"].startswith("whatif_")}
    v = snap["_values"]
    spender_left = p == NAMES[0]
    return {
        "channelName": cfg["channel_name"],
        "title": script["title"],
        "thumbText": script["thumbnail_text"],
        # thumbnails show the dilemma, never the final number; the poses come from the outcome, and the layout that
        # is uploaded rotates per video
        "outcome": ("spender_ahead" if v.get("spender_value", 0) > v["value"] else
                    "saver_up" if v["value"] > v["put_in"] else "saver_down"),
        "thumbLayout": sum(map(ord, script["title"])) % 3,
        "isDemo": bool(snap.get("is_demo")),
        "audioSrc": f"jobs/{job_id}/voice.wav",
        "sfxDir": f"jobs/{job_id}/sfx",
        "durationSec": timings["duration"] + END_CARD,
        "shots": shots,
        "chapters": chapters,
        "captions": caption_lines(timings["words"]),
        "saver": s, "spender": p,
        "signs": [o["sign_spender"] if spender_left else o["sign_saver"], o["sign_saver"] if spender_left else o["sign_spender"]],
        "icon": snap["_icon"],
        "habitScene": snap["habit_scene"],
        "spendLabel": snap["spender_habit"], "saveLabel": snap["saver_habit"],
        "spendPerMonth": snap["spend_per_month"], "investPerMonth": snap["invest_per_month"],
        "startAge": START_AGE, "startYear": snap["start_year"], "startMonth": dt.datetime.strptime(snap["start_month"], "%B %Y").month, "endAge": snap.get("end_age", END_AGE),
        "series": snap["_series"],
        "prices": _prices(snap["_bars"], snap["fund_biggest_fall"], snap.get("_window")),
        "whatIfs": {k: snap["_whatif_paths"][k] for k in used if k in snap["_whatif_paths"]},
        "cards": snap["_cards"],
        "final": {"value": snap[f"{s}_fund_value"], "putIn": snap[f"{s}_put_in"], "spent": snap[f"{p}_spent"],
                  "valueNum": v["value"], "spentNum": v["spent"], "spenderValueNum": v.get("spender_value", 0),
                  "valueToday": (snap.get("in_todays_money") or {}).get(f"{s}_fund_value", "")},
        "fall": snap["fund_biggest_fall"],
        "envelope": timings.get("envelope", ""),
        "footer": "Hypothetical · SPY with dividends (EODHD) · assumed prices · nominal dollars · not advice" if snap["provider"] == "eodhd" else "DEMO prices",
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
             f"Running gag: {script['outline']['running_gag']}", f"Thumbnail text: {script['thumbnail_text']}",
             f"Signs: {script['outline']['sign_spender']} / {script['outline']['sign_saver']}", ""]
    for i, ch in enumerate(script["chapters"]):
        lines += [f"### {i}. {ch['title']} ({ch['kind']})", ""]
        for b in ch["beats"]:
            who = {"closeup": f"{b['twin']} {b['place']}/{b['action']}->{b['react']}",
                   "together": f"{b['place']}: Max {b['action']}->{b['react']}, Sam {b['action2']}->{b['react2']}",
                   "split": f"Max {b['place']}/{b['action']}->{b['react']}, Sam {b['place2']}/{b['action2']}->{b['react2']}",
                   "mirror": f"Max {b['place']}, Sam {b['place2']}, both {b['action']}->{b['react']}"}.get(b["shot"], "")
            extra = ", ".join(x for x in [who, b["card"] if b["card"] != "none" else "", f"'{b['sticker']}'" if b["sticker"] else "",
                                          f"ages {b['from_age']}-{b['age']}" if b["from_age"] != b["age"] else f"age {b['age']}",
                                          "cues " + " ".join(f"{c['event']}={c['word']}" for c in b["cues"])] if x)
            lines.append(f"- **{b['shot']}** *({extra})* {b['narration']}")
        lines.append("")
    return lines
