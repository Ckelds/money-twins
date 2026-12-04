# Bob & Ib (money-twins)

A semi-autonomous pipeline for a second YouTube Shorts channel, separate from Market Rewind (shorts-studio).
Funny but factual personal-finance stories: two cartoon friends, Bob and Ib, start at 25 with the same pay. One
spends money on a habit every month (takeaway coffee, nights out, a new phone every year, ...), the other puts that
money into an S&P 500 index fund. Twenty years later we see where each of them stands.

- Format `two-paths` (`studio/twopaths.py`, composition `TwoPaths`): the habit and its price come from the story bank
  `config/scenarios.json` and are always said as assumptions. The fund is computed in code from EODHD's split- and
  dividend-adjusted SPY prices, bought on the first trading day of every month (dividends reinvested): pot value,
  total put in, total spent, checkpoints every 5 years and the fund's biggest fall along the way.
- Claude writes a light, funny narration (hook, setup, choices, years, reveal, punchline); code checks every number
  against DATA, and a second Claude pass checks facts, the "assumption" wording and that no joke is mean.
- Characters, icons and chart are drawn in code (`video/src/TwoPaths.tsx`): warm paper look, the friends age
  (hair greys, Ib's beard grows), counters climb, Bob or Ib reacts at the reveal. Voice: Kokoro `bm_fable`.
- Which friend saves is random per video, so neither is always "the bad one". Scenarios rotate: never-used first,
  then the one used longest ago (`history/two-paths/used.json`).

## Commands

```bash
bash scripts/setup.sh && . .venv/bin/activate
python -m studio run two-paths --demo                   # fictional fund prices (watermarked DEMO)
EODHD_API_KEY=... python -m studio run two-paths [--topic coffee]
python -m studio queue | approve <job_id> [--publish-at ...] | reject <job_id> --reason "..."
python -m studio auth youtube                           # once, for this channel's own YouTube account
```

## Non-negotiable content rules

1. Never invent numbers. Fund figures come from data.json; habit prices are assumptions from the story bank and are
   said as assumptions ("say", "let's assume") on screen, in the narration and in the description.
2. No investment advice, predictions or promises ("you should", "will grow", "guaranteed", "get rich"). The story
   shows what happened in the past with one hypothetical plan. Not a recommendation of any specific fund.
3. Bob and Ib are fictional. No real people, brands, logos or copyrighted clips. Jokes stay kind.
4. A human approves every video before it goes public. Automated uploads are private only.
5. Disclose AI assistance and the synthetic voice (description + `containsSyntheticMedia`).
6. Never publish a video made from demo/fixture data (`approve` refuses it).
7. This channel has its own look and story format. Do not copy another creator's characters, scripts or style;
   inspiration from the genre only.

## Layout

- `studio/`: pipeline (shared pieces copied from shorts-studio: `llm.py`, `tts.py`, `align.py`, `render.py`,
  `youtube.py`, `eodhd.py`; `checks.py` holds the number and wording checks).
- `config/channels/two-paths.json`, `config/scenarios.json` (add stories here: id, icon, labels, monthly amounts,
  assumptions).
- `video/`: Remotion project (1080x1920, 30 fps).
- `.github/workflows/two-paths.yml`: daily run, uploads as private for review.

## When changing code

- After changing prompts or checks: `python -m studio run two-paths --demo --no-render` and read `out/<job>/REVIEW.md`.
- After changing `video/src`: `cd video && npx tsc -p .` and render a still to look at.
- Use the `humanizer` skill for viewer-facing text; follow `karpathy-guidelines` for code.
