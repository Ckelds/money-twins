"""Prepare topics ahead, so the channel never runs out: one per planned upload slot plus a buffer.

    python scripts/plan_topics.py --from 2026-12-07 --to 2026-12-31 --buffer 3

Long videos on Monday, Wednesday and Friday (big money decisions with enough story for 5-9 minutes); a Short every
day (smaller everyday choices). Every topic is invented and checked the same way as on a normal run (Claude picks
the choice, items and prices; code computes the monthly amounts and writes the assumption sentences; an editor checks
the prices and that it is kind and new). Written to config/topic-plan.json, which the pipeline reads first
(studio/twopaths.py next_planned). Topics only: no fund data. Re-running adds to the plan and keeps what is there.
"""
import argparse
import datetime as dt
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from studio import twopaths as tp  # noqa: E402
from studio.config import read_json, write_json  # noqa: E402

LONG_DAYS = {0, 2, 4}  # Monday, Wednesday, Friday
# Every episode gets its own stretch of market history and its own saver's plan, so the outcome varies (YouTube does
# not monetise "the same situation with the same outcome"): never the same plan twice in a row within a format, and
# the long video and the Short of the same day differ. Windows start where 20 years of fund prices exist.
PLAN_CYCLE = ["steady", "panic_sell", "late_start", "pause_in_fall"]
ENGINE_CYCLE = ["habit", "habit", "switch"]  # every third long story: the spender changes his mind half way


def slot_setup(kind: str, n: int) -> tuple[str, int, str]:
    """The n-th topic of a format gets its stretch of history (first month, years) and story engine BEFORE it is
    invented, so the topic can fit its years (audit 8 Dec: no rideshare in 1997)."""
    start, years = tp.WINDOWS[(n if kind == "long" else n * 7 + 3) % len(tp.WINDOWS)]
    return start, years, ENGINE_CYCLE[n % len(ENGINE_CYCLE)] if kind == "long" else "habit"


def assign(plan: dict) -> None:
    """Give every planned topic a saver's plan in rotation (idempotent); topics invented before periods came first
    get a period here (they should be invented again with --reinvent)."""
    for kind, offset in (("long", 0), ("short", 2)):
        items = [x for x in plan["slots"] if x["format"] == kind] + [x for x in plan["buffer"] if x["format"] == kind]
        long_plan = {x["date"]: x["scenario"]["plan"] for x in plan["slots"] if x["format"] == "long" and "plan" in x["scenario"]}
        prev = None
        for n, x in enumerate(items):
            # rotate, but never the same plan as the one before, nor as the same day's long video
            options = [PLAN_CYCLE[(n + offset + i) % len(PLAN_CYCLE)] for i in range(len(PLAN_CYCLE))]
            pick = next(o for o in options if o != prev and (kind == "long" or o != long_plan.get(x["date"])))
            x["scenario"]["plan"] = prev = pick
            if "years" not in x["scenario"]:
                x["scenario"]["period_start"], x["scenario"]["years"], _ = slot_setup(kind, n)
LONG_AREAS = ["where they live", "how they get around", "holidays and travel", "home and furniture",
              "gifts and celebrations", "memberships and subscriptions", "food and drink", "sports and fitness",
              "learning and side projects", "clothes and looks", "convenience services", "pets"]
LONG_HINT = ("THIS TOPIC IS FOR A LONG VIDEO (5-9 minutes): a bigger money decision a person makes once and lives with, "
             "or a habit large enough to matter (roughly $150-$900 a month), with room for life events around it.")
SHORT_HINT = "THIS TOPIC IS FOR A SHORT: an everyday choice anyone recognises at once (roughly $30-$300 a month)."


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--from", dest="start", default=dt.date.today().isoformat())
    ap.add_argument("--to", dest="end", default="2026-12-31")
    ap.add_argument("--buffer", type=int, default=3)
    ap.add_argument("--assign-only", action="store_true", help="only (re)assign plans and periods to the topics there")
    ap.add_argument("--redo", default="", help="comma-separated DATE:format slots to invent again (e.g. 2026-12-20:short)")
    ap.add_argument("--avoid", default="", help="themes the new topics must stay away from (too many already)")
    ap.add_argument("--reinvent", action="store_true", help="invent every planned topic again (period first, then the topic)")
    a = ap.parse_args()
    cfg = read_json(tp.CONFIG_DIR / "two-paths.json")
    plan = read_json(tp.PLAN) if tp.PLAN.exists() else {"_comment": __doc__.strip().splitlines()[0], "slots": [], "buffer": []}
    redo = {tuple(x.split(":")) for x in a.redo.split(",") if x}
    keep = {(x["date"], x["format"]): x["scenario"] for x in plan["slots"] if (x["date"], x["format"]) in redo}  # its years stay
    if a.reinvent:
        redo |= {(x["date"], x["format"]) for x in plan["slots"]}
        plan["buffer"] = []
    plan["slots"] = [x for x in plan["slots"] if (x["date"], x["format"]) not in redo]
    if a.assign_only:
        assign(plan)
        write_json(tp.PLAN, plan)
        return
    have = {(x["date"], x["format"]) for x in plan["slots"]}
    pool = read_json(tp.SCENARIOS)["scenarios"] + tp._invented() + [x["scenario"] for x in plan["slots"] + plan["buffer"]]
    d, end = dt.date.fromisoformat(a.start), dt.date.fromisoformat(a.end)
    wanted = []
    while d <= end:
        if d.weekday() in LONG_DAYS:
            wanted.append((d.isoformat(), "long"))
        wanted.append((d.isoformat(), "short"))
        d += dt.timedelta(days=1)
    wanted = [w for w in wanted if w not in have]
    wanted += [("buffer", "long")] * max(0, a.buffer - sum(1 for b in plan["buffer"] if b["format"] == "long"))
    wanted += [("buffer", "short")] * max(0, a.buffer - sum(1 for b in plan["buffer"] if b["format"] == "short"))
    for n, (date, kind) in enumerate(wanted):
        areas = LONG_AREAS if kind == "long" else tp.AREAS
        area = areas[(len(plan["slots"]) + len(plan["buffer"]) + n) % len(areas)]
        print(f"{date} {kind}: {area}")
        avoid = f" The plan already has enough topics about: {a.avoid}; choose something clearly different." if a.avoid else ""
        k = sum(1 for x in plan["slots"] + plan["buffer"] if x["format"] == kind)
        start, years, engine = slot_setup(kind, k)
        old = keep.get((date, kind))
        if old and old.get("years"):  # a redone slot keeps its stretch of history and its story engine
            start, years = old["period_start"], old["years"]
            engine = "switch" if old.get("switch_month") else "habit"
        print(f"   {start}, {years} years, {engine}")
        scn = tp.invent_scenario(cfg, pool, area=area, hint=(LONG_HINT if kind == "long" else SHORT_HINT) + avoid,
                                 period_start=start, years=years, engine=engine)
        scn["planned_for"] = date
        pool.append(scn)
        entry = {"date": date, "format": kind, "scenario": scn}
        (plan["buffer"] if date == "buffer" else plan["slots"]).append(entry)
        plan["slots"].sort(key=lambda x: (x["date"], x["format"]))
        write_json(tp.PLAN, plan)  # saved after every topic, so a stop loses nothing
    assign(plan)
    write_json(tp.PLAN, plan)
    print(f"{len(plan['slots'])} slots and {len(plan['buffer'])} in the buffer in {tp.PLAN}")


if __name__ == "__main__":
    main()
