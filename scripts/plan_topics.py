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
    a = ap.parse_args()
    cfg = read_json(tp.CONFIG_DIR / "channels" / "two-paths.json")
    plan = read_json(tp.PLAN) if tp.PLAN.exists() else {"_comment": __doc__.strip().splitlines()[0], "slots": [], "buffer": []}
    have = {(x["date"], x["format"]) for x in plan["slots"]}
    pool = read_json(tp.SCENARIOS)["scenarios"] + tp._invented() + tp._planned()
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
        scn = tp.invent_scenario(cfg, pool, area=area, hint=LONG_HINT if kind == "long" else SHORT_HINT)
        scn["planned_for"] = date
        pool.append(scn)
        entry = {"date": date, "format": kind, "scenario": scn}
        (plan["buffer"] if date == "buffer" else plan["slots"]).append(entry)
        plan["slots"].sort(key=lambda x: (x["date"], x["format"]))
        write_json(tp.PLAN, plan)  # saved after every topic, so a stop loses nothing
    print(f"{len(plan['slots'])} slots and {len(plan['buffer'])} in the buffer in {tp.PLAN}")


if __name__ == "__main__":
    main()
