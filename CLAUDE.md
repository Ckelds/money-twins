# Money Twins (money-twins)

A semi-autonomous pipeline for a second YouTube Shorts channel, separate from Market Rewind (shorts-studio).
Funny but factual personal-finance stories: cartoon twin brothers, Max and Sam, start at 25 with the same pay. Then
they make very different choices in life. One spends money on his choice every month (a downtown apartment, takeaway
coffee, a new phone every year, ...), the other takes the cheaper path and puts the difference into an S&P 500 index
fund. Twenty years later we see where each of them stands. American names and US prices.

- Main format `twins-long` (channel `money-twins`, `studio/twinslong.py`, composition `TwinsLong`, 1920x1080,
  5-20 min, Monday/Wednesday/Friday): one money decision followed from 25 to 45 in chapters. Facts are computed in
  code: every birthday, calendar-year returns, the biggest fall and the months back to the old high, and "what if"
  versions (started at 30, sold at the bottom, paused during the fall, the spender switched at 35); number cards
  (`cards`) put those on screen. Writing: an outline (cold open max ~20 s, 4-9 chapters, ending with a callback;
  Claude picks the length from the material, ~140 words a minute), chapters written one after another as beats (each sees the others, so nothing repeats) (one
  picture per 6-10 s: `scene` split screen with Max left and Sam right, `chart`, `ledger`, `card`), then only the
  chapters with problems are rewritten. Twins in the same place are shown together in one wide place (money in
  thought bubbles); in different places the screen splits. 2-3 "mirror moments" (same action at a turning point);
  each chapter banner shows the score; a thin age ruler runs along the bottom. Description gets chapter timestamps.
  Thumbnails (`video/src/Thumbnails.tsx`, 1280x720): `Thumbnail` (the chart) is uploaded with the video (needs a
  phone-verified channel); `ThumbBigNumber` and `ThumbVersus` are rendered next to it for YouTube Studio's
  "Test & compare". Small subtitles are burned in.
- Shorts format `two-paths` (`studio/twopaths.py`, composition `TwoPaths`, channel `two-paths`): one Short a day
  (`.github/workflows/daily-short.yml`, 17:37 UTC), uploaded private and scheduled to go public 24 hours later
  (`--publish-in-hours 24`); the owner watches it in YouTube Studio and stops it there if needed. Later: Shorts cut
  from approved long videos (cold open and chapters), as Deep Dive does. Topics for both formats: Claude invents a new topic for every video
  (`invent_scenario`: it picks the items, prices and how often; code computes the monthly amounts and writes the
  assumption sentences; a second pass checks the prices are realistic and the topic is kind). Invented topics are kept
  in `history/two-paths/invented.json` so they are not repeated. The story bank `config/scenarios.json` is the
  fallback and what `--topic` picks from. Prices are always said as assumptions. The fund is computed in code from EODHD's split- and
  dividend-adjusted SPY prices, bought on the first trading day of every month (dividends reinvested): pot value,
  total put in, total spent, checkpoints every 5 years and the fund's biggest fall along the way.
- Claude writes a light, funny narration (hook, setup, choices, years, reveal, punchline); code checks every number
  against DATA, and a second Claude pass checks facts, the "assumption" wording and that no joke is mean.
- Everything on screen is drawn in code in a paper-and-ink cartoon style (the technique comes from our own Odd
  Footnotes channel; Money Twins keeps its own palette): ink outlines, flat fills, a hand-drawn line "boil", paper grain,
  scenes that slide in like paper sheets, big word-by-word captions. The twins age (hair greys, Sam's beard grows,
  laugh lines), blink, react at the reveal; counters climb, an age ruler fills, the reveal opens with a "years later"
  card and draws the chart. Voice: Kokoro `bm_fable`.
- Palette (`video/src/theme.tsx`): ledger-green paper `#EEF1DD`, green-black ink `#1F2B25`, money green `#2E9E6A`
  (the fund), coral `#EC6A48` (the habit), Max blue `#3E7BD0`, Sam yellow `#F3B73F`. Fonts: Lilita One + Nunito (OFL).
- Which twin saves is random per video, so neither is always "the bad one". Without invented topics
  (`"invent_topics": false` in the channel config) scenarios rotate: never-used first, then the one used longest ago
  (`history/two-paths/used.json`).

## The studio (all channels)

This channel is one of the owner's channels; shared rules and a change log are kept in the owner's private repos
(STUDIO.md), and the coordinator session keeps this repo in step. Pronunciation fixes go in `SAY_AS` in
`studio/tts.py` (shared with the other channels).

## Commands

```bash
bash scripts/setup.sh && . .venv/bin/activate
python -m studio run money-twins --demo --no-render      # fictional fund prices (watermarked DEMO), script only
EODHD_API_KEY=... python -m studio run money-twins [--topic coffee]
python -m studio queue | approve <job_id> [--publish-at ...] | reject <job_id> --reason "..."
python -m studio auth youtube                           # once, for this channel's own YouTube account
```

## Non-negotiable content rules

1. Never invent numbers. Fund figures come from data.json; habit prices are assumptions from the story bank and are
   said as assumptions ("say", "let's assume") on screen, in the narration and in the description.
2. No investment advice, predictions or promises ("you should", "will grow", "guaranteed", "get rich"). The story
   shows what happened in the past with one hypothetical plan. Not a recommendation of any specific fund.
3. Max and Sam are fictional twins. No real people, brands, logos or copyrighted clips. Jokes stay kind.
4. A human approves every long video before it goes public. Daily Shorts are uploaded private and scheduled public
   24 hours later, so the owner can watch and stop them first (owner's decision). Nothing is ever uploaded public.
5. Disclose AI assistance and the synthetic voice (description + `containsSyntheticMedia`).
6. Never publish a video made from demo/fixture data (`approve` refuses it).
7. This channel has its own look and story format. Do not copy another creator's characters, scripts or style;
   inspiration from the genre only.

## Layout

- `studio/`: pipeline (shared pieces copied from shorts-studio: `llm.py`, `tts.py`, `align.py`, `render.py`,
  `youtube.py`, `eodhd.py`; `checks.py` holds the number and wording checks).
- `config/channels/two-paths.json`, `config/scenarios.json` (add stories here: id, icon, labels, monthly amounts,
  assumptions).
- `video/`: Remotion project (1080x1920, 30 fps). `src/`:
  - `TwinsLong.tsx`: the long 16:9 composition. `Thumbnails.tsx`: the thumbnails. `Branding.tsx`: channel avatar and banner.
  - `TwoPaths.tsx`: the old Shorts composition (paper-slide cuts, split "Meanwhile" screens, counters, age ruler, chart, captions).
  - `theme.tsx`: palette, boil/grain filters, ink text, tags. `fonts.ts` + `public/fonts/` (licences included).
  - `Character.tsx`: Max and Sam, the 16 actions of `ACTIONS` in `studio/twopaths.py`, ageing.
  - `Places.tsx`: the 11 places of `SCENES` in `studio/twopaths.py`. `Objects.tsx`: every scenario `icon` plus props.
  - `Sheets.tsx`: contact sheets (`CastSheet`, `PlacesSheet`, `ObjectsSheet`) for checking drawings by eye.
  - The value lists in `studio/twopaths.py` (SCENES, ACTIONS) and the icons in `config/scenarios.json` must match the
    arrays exported in `video/src`. Update both when adding a drawing.
- `.github/workflows/daily-short.yml`: the daily Short (see above).
- `.github/workflows/two-paths.yml`: Money Twins long videos, Monday/Wednesday/Friday, uploads as private for
  review. Paused until the owner approves the first long video; artifacts kept 3 days.

## Public repository

This repo is public (free GitHub Actions minutes). Never commit or upload as an artifact: API keys or tokens,
fund price data from EODHD (`out/` and `history/` stay out of git; artifacts hold only `REVIEW.md` and the three
thumbnails, with the owner's OK), rendered
videos before the owner approves them, or the owner's personal details. Don't print price series in logs.
`fixtures/twopaths-demo.json` is synthetic demo data.

## When changing code

- After changing prompts or checks: `python -m studio run money-twins --demo --no-render` and read `out/<job>/REVIEW.md`.
- After changing `video/src`: `cd video && npx tsc -p .` and render stills to look at
  (`npx remotion still src/index.ts CastSheet /tmp/cast.png`, also `PlacesSheet`, `ObjectsSheet`, or `TwoPaths`
  with `--props=out/<job>/props.json --frame=N`).
- Use the `humanizer` skill for viewer-facing text; follow `karpathy-guidelines` for code.
