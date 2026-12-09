"""US consumer prices (CPI-U, FRED series CPIAUCSL, monthly) for "in today's money" figures. Public data, fetched
from FRED and kept in history/cpi.csv between runs; without it the video simply has no today's-money figures."""
from __future__ import annotations

import csv
import datetime as dt
import io

import requests

from .config import HISTORY_DIR

URL = "https://fred.stlouisfed.org/graph/fredgraph.csv?id=CPIAUCSL"
CACHE = HISTORY_DIR / "cpi.csv"


def series() -> dict[str, float]:
    """{"YYYY-MM": index}. Fetched again when the cache is older than 20 days."""
    fresh = CACHE.exists() and dt.datetime.now().timestamp() - CACHE.stat().st_mtime < 20 * 86400
    if not fresh:
        try:
            r = requests.get(URL, timeout=30)
            r.raise_for_status()
            CACHE.parent.mkdir(parents=True, exist_ok=True)
            CACHE.write_text(r.text)
        except requests.RequestException as e:
            if not CACHE.exists():
                raise RuntimeError(f"no CPI data ({type(e).__name__})") from e
    out = {}
    for row in csv.DictReader(io.StringIO(CACHE.read_text())):
        v = row.get("CPIAUCSL") or row.get("VALUE")
        if v and v != ".":
            out[row[next(iter(row))][:7]] = float(v)
    return out


def today_factor(month: str, cpi: dict[str, float]) -> tuple[float, str]:
    """How many of today's dollars one dollar of `month` ("YYYY-MM") is worth, and the latest CPI month used."""
    latest = max(cpi)
    return cpi[latest] / _at(month, cpi), latest


def _at(month: str, cpi: dict[str, float]) -> float:
    """The index for `month`, or for the nearest month before it when FRED has none (release lag, the 2025 gap)."""
    if month in cpi:
        return cpi[month]
    earlier = [m for m in cpi if m < month]
    return cpi[max(earlier)] if earlier else cpi[min(cpi)]
