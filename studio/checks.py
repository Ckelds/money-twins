"""Deterministic checks shared by the formats: every number must trace back to DATA, no advice wording."""
from __future__ import annotations

import re

NUM_RE = re.compile(r"(?<![A-Za-z])\$?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?")

# Wording that turns a story into investment advice, a prediction or a promise.
RISKY = [
    r"\byou should\b", r"\byou must\b", r"\bstart investing\b", r"\binvest now\b", r"\bbuy (?:the|this|these|shares|stocks?)\b",
    r"\bwill (?:rise|fall|grow|soar|crash|go up|keep|continue|double)", r"\bguarantee", r"\bget rich\b",
    r"\bto the moon\b", r"\bdon'?t miss\b", r"\bnot financial advice\b", r"\brisk[- ]free\b", r"\bfree money\b",
]

CRITIC_SCHEMA = {
    "type": "object",
    "properties": {
        "verdict": {"type": "string", "enum": ["pass", "revise"]},
        "issues": {"type": "array", "items": {"type": "object", "properties": {
            "severity": {"type": "string", "enum": ["high", "low"]},
            "problem": {"type": "string"}}, "required": ["severity", "problem"], "additionalProperties": False}},
    },
    "required": ["verdict", "issues"],
    "additionalProperties": False,
}


def all_strings(obj):
    if isinstance(obj, str):
        yield obj
    elif isinstance(obj, dict):
        for v in obj.values():
            yield from all_strings(v)
    elif isinstance(obj, list):
        for v in obj:
            yield from all_strings(v)


def all_numbers(obj):
    if isinstance(obj, bool):
        return
    if isinstance(obj, (int, float)):
        yield float(obj)
    elif isinstance(obj, dict):
        for v in obj.values():
            yield from all_numbers(v)
    elif isinstance(obj, list):
        for v in obj:
            yield from all_numbers(v)


def number_ok(value: float, decimals: int, data_values: list[float], literals: set[float]) -> bool:
    """A written number matches a data value if it is that value rounded to the decimals written."""
    if value in literals:
        return True
    tol = 0.5 * 10 ** (-decimals) + 1e-9
    return any(abs(abs(v) - value) <= tol for v in data_values)
