"""EODHD end-of-day prices (https://eodhd.com). Needs EODHD_API_KEY.

EODHD only accepts the key as the `api_token` query parameter, so it cannot be injected by a proxy
header. In GitHub Actions it comes from the EODHD_API_KEY secret. Used here for the S&P 500 index fund
price history (SPY.US, adjusted for splits and dividends).
"""
from __future__ import annotations

import os
import time

import requests

from .llm import clean_secret


class EODHD:
    BASE = "https://eodhd.com/api"

    def __init__(self, api_key: str | None = None):
        self.api_key = clean_secret(api_key or os.environ.get("EODHD_API_KEY"))
        if not self.api_key:
            raise SystemExit("EODHD_API_KEY is not set (use 'demo' to test with AAPL.US)")

    def _get(self, path: str, **params):
        for attempt in range(4):
            r = requests.get(f"{self.BASE}{path}", params={**params, "api_token": self.api_key, "fmt": "json"},
                             timeout=60)
            if r.status_code == 429:
                time.sleep(5 * (attempt + 1))
                continue
            if r.status_code in (401, 403):
                # Never echo the URL: it contains the key.
                raise SystemExit(f"EODHD refused {path} ({r.status_code}): the key or plan does not cover this symbol")
            r.raise_for_status()
            return r.json()
        raise RuntimeError(f"EODHD rate limit on {path}")

    def daily(self, symbol: str, start: str) -> list[dict]:
        """Daily bars from `start`, oldest first. adjusted_close is adjusted for splits and dividends."""
        import datetime as dt
        from zoneinfo import ZoneInfo
        rows = self._get(f"/eod/{symbol}", **{"from": start})
        now = dt.datetime.now(ZoneInfo("America/New_York"))
        if (now.hour, now.minute) < (16, 10):  # during the session today's bar is a live price, not a close
            rows = [r for r in rows if r["date"] != now.date().isoformat()]
        return [{"date": r["date"], "close": r["close"], "adj": r["adjusted_close"]} for r in rows if r.get("adjusted_close")]
