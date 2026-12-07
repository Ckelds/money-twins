"""Voice-over with Kokoro (local, Apache-2.0, free for commercial use) plus word timings.

Each segment is synthesized separately, so segment boundaries are exact. Word timings
inside a segment are first estimated from character weights; studio/align.py then replaces
them with times measured by Whisper where the transcript matches the script.
"""
from __future__ import annotations

import re
from pathlib import Path

import numpy as np
import soundfile as sf

from .config import MODELS_DIR

LEAD_IN = 0.35     # seconds of silence before the first word
GAP = 0.12         # pause between segments
TAIL = 0.6         # silence after the last word

_kokoro = None


def _engine():
    global _kokoro
    if _kokoro is None:
        from kokoro_onnx import Kokoro
        model = MODELS_DIR / "kokoro-v1.0.onnx"
        voices = MODELS_DIR / "voices-v1.0.bin"
        if not model.exists():
            raise SystemExit("Kokoro model missing. Run scripts/setup.sh first.")
        _kokoro = Kokoro(str(model), str(voices))
    return _kokoro


_MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December"

_ONES = ("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen "
         "sixteen seventeen eighteen nineteen").split()
_TENS = {2: "twenty", 3: "thirty", 4: "forty", 5: "fifty", 6: "sixty", 7: "seventy", 8: "eighty", 9: "ninety"}
_ORD_IRREGULAR = {"one": "first", "two": "second", "three": "third", "five": "fifth", "eight": "eighth",
                  "nine": "ninth", "twelve": "twelfth"}


def ordinal_words(n: int) -> str:
    """1 -> "first", 8 -> "eighth", 22 -> "twenty-second" (1-99)."""
    if n < 20:
        parts = [_ONES[n]]
    else:
        tens, ones = divmod(n, 10)
        parts = [_TENS[tens]] + ([_ONES[ones]] if ones else [])
    last = parts[-1]
    parts[-1] = _ORD_IRREGULAR.get(last) or (last[:-1] + "ieth" if last.endswith("y") else last + "th")
    return "-".join(parts)


def _spoken_dates(t: str) -> str:
    """Dates and ordinals as words, so the voice says "the eighth of October" and never "8" or "t h"."""
    day = r"(\d{1,2})(?:st|nd|rd|th)?"
    # "8 Oct", "Oct. 8" -> full month name first
    abbr = {"Jan": "January", "Feb": "February", "Mar": "March", "Apr": "April", "Jun": "June", "Jul": "July",
            "Aug": "August", "Sep": "September", "Sept": "September", "Oct": "October", "Nov": "November",
            "Dec": "December"}
    ab = "|".join(abbr)
    t = re.sub(rf"\b{day}\s+({ab})\b", lambda m: m[0].split()[0] + " " + abbr[m[2]], t)
    t = re.sub(rf"\b({ab})\b\.?\s+(?=\d{{1,2}}\b)", lambda m: abbr[m[1]] + " ", t)
    ok = lambda d: 1 <= int(d) <= 31
    # "8 October", "8th of October", "the 8 October" -> "the eighth of October"
    t = re.sub(rf"\b(?:[Tt]he\s+)?{day}\s+(?:of\s+)?({_MONTHS})\b",
               lambda m: f"the {ordinal_words(int(m[1]))} of {m[2]}" if ok(m[1]) else m[0], t)
    # "October 8", "October 8th, 1784" -> "October eighth" (a four-digit year is left alone)
    t = re.sub(rf"\b({_MONTHS})\s+{day}\b(?![\d.,]\d)",
               lambda m: f"{m[1]} {ordinal_words(int(m[2]))}" if ok(m[2]) else m[0], t)
    # any other "10th", "21st", "the 3rd" -> "tenth", "twenty-first", "the third"
    return re.sub(r"\b(\d{1,2})(st|nd|rd|th)\b", lambda m: ordinal_words(int(m[1])) if int(m[1]) > 0 else m[0], t)



def _two(n: int) -> str:
    """0-99 as words ("seven", "forty-two")."""
    if n < 20:
        return _ONES[n]
    tens, ones = divmod(n, 10)
    return _TENS[tens] + (f"-{_ONES[ones]}" if ones else "")


def year_words(y: int) -> str:
    """A year the way an American says it (owner's rule): 1995 "nineteen ninety-five", 1905 "nineteen oh-five",
    1900 "nineteen hundred", 2000-2009 "two thousand (eight)", 2012 "twenty twelve"."""
    if 2000 <= y <= 2009:
        return "two thousand" + (f" {_ONES[y - 2000]}" if y > 2000 else "")
    hi, lo = divmod(y, 100)
    if lo == 0:
        return f"{_two(hi)} hundred"
    return f"{_two(hi)} {'oh-' + _ONES[lo] if lo < 10 else _two(lo)}"


def _decade_words(y: int) -> str:
    """1990 -> "nineteen nineties", 2000 -> "two thousands", 1900 -> "nineteen hundreds"."""
    if y == 2000:
        return "two thousands"
    hi, lo = divmod(y, 100)
    if lo == 0:
        return f"{_two(hi)} hundreds"
    w = _two(lo)
    return f"{_two(hi)} {w[:-1] + 'ies' if w.endswith('y') else w + 's'}"


def _spoken_years(t: str) -> str:
    """Years and decades as words; money ("$1,995", "1995 dollars"), percentages and counts with commas stay numbers."""
    t = re.sub(r"(?<![\d$,.])(1\d|20)(\d0)'?s\b", lambda m: _decade_words(int(m[1] + m[2])), t)
    return re.sub(r"(?<![\d$,.£€])(1\d\d\d|20\d\d)(?!\d|,\d|\.\d|\s?%|\s?(?:dollars|percent)\b)",
                  lambda m: year_words(int(m[1])), t)


# Words the voice gets wrong, spelled the way it should say them (shared with the owner's other channels).
SAY_AS = {"pokémon": "Pokemon", "Monkey D. Luffy": "Monkey Dee Loofy", "Gol D. Roger": "Gol Dee Roger", "Luffy": "Loofy",
          "Usopp": "Oosop", "Pikachu": "Peekachoo", "Shueisha": "Shooaysha"}
INITIALISMS = {"ETF", "USA", "CEO", "ATM", "FAQ", "NASA", "GDP", "IRA", "SUV", "TV", "DIY"}


def _say_as(t: str) -> str:
    for word, said in SAY_AS.items():
        t = re.sub(rf"\b{re.escape(word)}\b", said, t, flags=re.I)
    return t


# Compound nouns the voice stresses twice ("HIGH. SCHOOL."): joined they get one stress. Only pairs tested on
# Kokoro/espeak (studio voice guide); joining breaks others (interest rate, price tag, gas station, every day).
COMPOUNDS = ["high school", "stock market", "bull market", "bear market", "credit card", "real estate", "gold rush",
             "break even", "video game", "card game", "bubble burst", "web site", "middle class", "health care",
             "short squeeze", "hedge fund", "bank run", "chip maker", "car maker", "drug maker", "news paper",
             "work force", "head quarters", "life savings", "pay check"]
ABBREVIATIONS = {"vs.": "versus", "vs": "versus", "e.g.": "for example", "i.e.": "that is", "etc.": "and so on",
                 "approx.": "about", "U.S.": "US", "U.K.": "UK"}
_ROMAN = {"II": 2, "III": 3, "IV": 4, "V": 5, "VI": 6, "VII": 7, "VIII": 8, "IX": 9, "X": 10, "XI": 11, "XII": 12,
          "XIII": 13, "XIV": 14, "XV": 15, "XVI": 16, "XVII": 17, "XVIII": 18, "XIX": 19, "XX": 20}


def _delivery(t: str) -> str:
    """Studio voice guide, rules 1-4: compounds, dashes, parentheses, abbreviations, Roman numerals after names."""
    for a, b in ABBREVIATIONS.items():
        t = re.sub(rf"(?<![\w.]){re.escape(a)}(?=\s|$|[,;:!?)])", b, t)
    # "World War II" -> "World War Two"; "Louis XIV" -> "Louis the Fourteenth"
    t = re.sub(r"\b(War) (" + "|".join(sorted(_ROMAN, key=len, reverse=True)) + r")\b",
               lambda m: f"{m[1]} {_two(_ROMAN[m[2]]).capitalize()}", t)
    t = re.sub(r"\b([A-Z][a-z]+) (" + "|".join(sorted(_ROMAN, key=len, reverse=True)) + r")\b",
               lambda m: f"{m[1]} the {ordinal_words(_ROMAN[m[2]]).capitalize()}", t)
    # dashes between words: a breath (a full stop when a new sentence starts after it)
    t = re.sub(r"\s*(?:—|–|--)\s*(?=[A-Z])|\s+-\s+(?=[A-Z])", ". ", t)  # "... crash - Then ..." -> a full stop
    t = re.sub(r"\s*(?:—|–|--)\s*|\s+-\s+", ", ", t)
    # parentheses: breaths around the aside
    t = re.sub(r"\s*\(\s*([^()]*?)\s*\)\s*", lambda m: f", {m[1]}, ", t)
    t = re.sub(r",\s*([.!?:;])", r"\1", t)
    t = re.sub(r"(,\s*){2,}", ", ", t)
    for c in COMPOUNDS:  # plurals too ("stock markets")
        a, b = c.split()
        t = re.sub(rf"\b({a}) ({b})(s?)\b", lambda m: m[1] + m[2] + m[3], t, flags=re.I)
    return t


def _pronounce(t: str, pronounce: dict | None) -> str:
    """The script's own respellings (names the voice gets wrong), spoken text only; longest first."""
    for name in sorted(pronounce or {}, key=len, reverse=True):
        t = re.sub(rf"(?<!\w){re.escape(name)}(?!\w)", pronounce[name], t)
    return t


def speakable(text: str, delivery: bool = True, pronounce: dict | None = None) -> str:
    """Make numbers and symbols read naturally. delivery=False skips the compound/dash rules (word by word use)."""
    t = _say_as(_pronounce(text, pronounce))
    if delivery:
        t = _delivery(t)
    else:  # one caption word, compared with Whisper's words (it writes "versus" and "for example", but keeps "XIV")
        t = ABBREVIATIONS.get(t.strip(",;:!?"), t)
        t = re.sub(r"^[-—–]+$", "", t)
    t = _spoken_years(_spoken_dates(t))
    # a shouted word ("SAM", "BUSINESS") is read as a word, not spelled out; real initialisms stay
    t = re.sub(r"\b[A-Z]{3,}\b", lambda m: m[0] if m[0] in INITIALISMS else m[0].capitalize(), t)
    # "$3.6 million" / "$3.6M" -> "3.6 million dollars" (the amount first, then "dollars")
    scale = {"k": "thousand", "m": "million", "b": "billion", "bn": "billion", "t": "trillion"}
    t = re.sub(r"\$(\d(?:[\d,]*\d)?(?:\.\d+)?)\s?(thousand|million|billion|trillion|bn|[KMBT])\b",
               lambda m: f"{m[1]} {scale.get(m[2].lower(), m[2].lower())} dollars", t, flags=re.I)
    t = re.sub(r"\$(\d(?:[\d,]*\d)?(?:\.\d+)?)", r"\1 dollars", t)
    t = re.sub(r"(\d)%", r"\1 percent", t)
    t = re.sub(r"(\d),(\d{3})", r"\1\2", t)
    t = t.replace("&", " and ")
    t = t.replace("ETF", "E T F")
    return re.sub(r"\s+", " ", t).strip()


def _word_weights(words: list[str]) -> list[float]:
    weights = []
    for w in words:
        spoken = speakable(w, delivery=False)
        weight = max(len(re.sub(r"[^\w]", "", spoken)), 1) + 1.5
        if w.endswith((".", "!", "?")):
            weight += 4.0
        elif w.endswith((",", ";", ":")):
            weight += 2.0
        weights.append(weight)
    return weights


def synthesize(segments: list[dict], voice: str, speed: float, out_wav: Path, gap: float | None = None,
               pronounce: dict | None = None) -> dict:
    kokoro = _engine()
    sr_out = None
    chunks: list[np.ndarray] = []
    t = LEAD_IN
    seg_timings = []
    words_out = []
    for i, seg in enumerate(segments):
        text = seg["narration"].strip()
        if seg.get("silence"):  # a pause with no voice, e.g. under a title card
            sr = sr_out or 24000
            audio = np.zeros(int(seg["silence"] * sr), dtype=np.float32)
        else:
            audio, sr = kokoro.create(speakable(text, pronounce=pronounce), voice=voice, speed=speed, lang="en-us")
        sr_out = sr_out or sr
        if not chunks:
            chunks.append(np.zeros(int(LEAD_IN * sr), dtype=np.float32))
        dur = len(audio) / sr
        start, end = t, t + dur
        words = text.split() if text else []
        weights = _word_weights(words)
        total = sum(weights) or 1.0
        cursor = start
        for w, wt in zip(words, weights):
            wd = dur * wt / total
            words_out.append({"text": w, "start": round(cursor, 3), "end": round(cursor + wd, 3), "segment": i})
            cursor += wd
        seg_timings.append({"index": i, "kind": seg["kind"], "start": round(start, 3), "end": round(end, 3)})
        chunks.append(audio.astype(np.float32))
        pause = (GAP if gap is None else gap) if i < len(segments) - 1 else TAIL
        chunks.append(np.zeros(int(pause * sr), dtype=np.float32))
        t = end + pause
    wav = np.concatenate(chunks)
    out_wav.parent.mkdir(parents=True, exist_ok=True)
    sf.write(out_wav, wav, sr_out)
    return {"duration": round(len(wav) / sr_out, 3), "segments": seg_timings, "words": words_out}


_GLUE = {"a", "an", "the", "to", "of", "in", "on", "at", "for", "with", "from", "by", "into", "and", "or", "but", "his",
         "her", "their", "my", "your", "its", "our", "that", "this", "than", "as", "is", "was", "be", "not", "no"}


def caption_groups(words: list[dict], max_words: int = 3) -> list[dict]:
    """Group words into short on-screen captions, never crossing a sentence end or segment, and never ending a group
    on a small word ("a", "the", "into"...) that belongs with the next one."""
    groups, cur = [], []
    for w in words:
        full = len(cur) >= max_words and re.sub(r"\W", "", cur[-1]["text"].lower()) not in _GLUE
        if cur and (full or len(cur) >= max_words + 2 or cur[-1]["segment"] != w["segment"]):
            groups.append(cur)
            cur = []
        cur.append(w)
        if w["text"].endswith((".", "!", "?", ",")):
            groups.append(cur)
            cur = []
    if cur:
        groups.append(cur)
    return [{"text": " ".join(x["text"] for x in g), "start": g[0]["start"], "end": g[-1]["end"],
             "words": g} for g in groups]
