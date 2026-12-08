# Money Twins (money-twins)

A semi-autonomous pipeline for a second YouTube Shorts channel, separate from Market Rewind (shorts-studio).
Funny but factual personal-finance stories: cartoon twin brothers, Max and Sam, start at 25 with the same pay. Then
they make very different choices in life. One spends money on his choice every month (a downtown apartment, takeaway
coffee, a new phone every year, ...), the other takes the cheaper path and puts the difference into an S&P 500 index
fund. Ten to twenty years later we see where each of them stands. American names and US prices.

- Main format `twins-long` (channel `money-twins`, `studio/twinslong.py`, composition `TwinsLong`, 1920x1080,
  5-9 min, Monday/Wednesday/Friday): one money decision followed from 25 for 10, 15 or 20 years in chapters, as an animated explainer
  where every picture is built from the numbers or shows exactly what is said. Facts are computed in code: every
  birthday, calendar-year returns, the biggest fall and the months back to the old high, and "what if" versions
  (started at 30, sold at the bottom, paused during the fall, the spender switched at 35) with their month-by-month
  lines. Writing: an outline (cold open max ~20 s, 4-7 chapters, ending with a callback; ~118 words a minute with pauses), then
  chapters written one after another (each sees the others, so nothing repeats) as SHOT LISTS, then only the chapters
  with problems are rewritten. A shot is one picture from the library `SHOTS` in `studio/twinslong.py` (fork,
  pricetag, jar, race, bignumber, chart, money, whatif, closeup, together, split, mirror, calendar, reveal; drawn in
  `video/src/TwinsLong.tsx`); the writer picks the shot first and writes the narration for it, and pins the shot's
  events to spoken words ("cues": the tag drops on "$250", the fall is drawn on "60%"). Code checks cue words, ages,
  cards and every number. The composition adds a moving camera, cuts/whip pans/iris/paper transitions, sound effects
  on the cues (`studio/sfx.py`, made in code), a chapter tag with the score, an age ruler and small burned-in
  subtitles. Description gets chapter timestamps. Thumbnails (`video/src/Thumbnails.tsx`, 1280x720): three layouts
  (the fork, VS portraits, the unlabelled lines) that show the dilemma and never the final number; `Thumbnail` (the
  layout `thumbLayout` picks) is uploaded with the video (needs a phone-verified channel); `ThumbB` and `ThumbC` are
  rendered next to it for YouTube Studio's "Test & compare".
- Shorts format `twins-short` (`studio/twinsshort.py`, composition `TwinsShort`, channel `two-paths`): one Short a day
  in the long videos' style (same shots, twins, checks; the picture in the middle of a 9:16 frame, the topic on top,
  word-by-word captions below; it ends with the answer and loops). The older `two-paths` format (`studio/twopaths.py`,
  composition `TwoPaths`) is kept but no longer used. One Short a day
  (`.github/workflows/daily-short.yml`, 17:37 UTC), uploaded private and scheduled to go public 24 hours later
  (`--publish-in-hours 24`); the owner watches it in YouTube Studio and stops it there if needed. Owner's rules for
  every Short: it resolves what it sets up (the payoff in the voice-over and on screen); 60-90 s, longer when the story
  needs it (up to 3 min); it loops seamlessly (the last line and frame lead straight back into the first: no fade to
  black, no dead frames, at most ~1 s or one line pointing to the long video at the end). Later: Shorts cut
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
  card and draws the chart. Voice: Kokoro `am_puck` at speed 0.92 for the narrator (an American voice no other channel
  of the owner uses), the twins' lines in quotes in their own voices (Max `am_echo`, Sam `am_liam`; `voice.characters`
  in the channel config), read a paragraph at a time with each shot's start found by Whisper (`paragraphs`), not shot by
  shot with fixed gaps.
- Palette (`video/src/theme.tsx`): ledger-green paper `#EEF1DD`, green-black ink `#1F2B25`, money green `#2E9E6A`
  (the fund), coral `#EC6A48` (the habit), Max blue `#3E7BD0`, Sam yellow `#F3B73F`. Fonts: Lilita One + Nunito (OFL).
- Episodes must not become a template (YouTube does not monetise "the same situation with the same outcome", templated
  storylines, or AI personas giving financial advice). Each topic has its own stretch of market history
  (`period_start` and `years`: 10, 15 or 20 years from that month, where fund prices exist) and its own saver's plan (`plan`: steady,
  panic_sell, late_start, pause_in_fall; `PLANS` in `studio/twopaths.py`), so the outcome differs: sometimes the careful
  twin wins big, sometimes a panic or a late start costs him most of it, sometimes he ends with less than he put in. Some topics are bets that pay back (`spend_months`, `payback_monthly`, `payback_from_month`, `payback_label` on a scenario: a course or degree paid for a limited time, then an assumed raise the spender puts in the same fund), so the spender can end ahead or level.
  `scripts/plan_topics.py` assigns them in rotation (never the same plan twice in a row, the day's Short differs from
  its long video). Every video has an `angle` (its own question or surprise) that the narration asks and answers and
  the critic checks. The twins are story characters: they never advise the viewer or present as experts (`ADVICE`
  and `PERSONA` checks in `studio/twinslong.py`). `studio/originality.py` compares each video with the channel's
  last 50 (history/<channel>/archive.json): narration 5-gram Jaccard over 0.30, title over 80 % alike, the same
  six-word opening, the same structure three in a row; flags go into REVIEW.md.
- Topics are planned ahead in `config/topic-plan.json` (made by `scripts/plan_topics.py`): the pipeline takes the next
  unused topic for its format, so there is never a gap; inventing a topic and the story bank are fallbacks.
- Which twin saves is random per video, so neither is always "the bad one". Without invented topics
  (`"invent_topics": false` in the channel config) scenarios rotate: never-used first, then the one used longest ago
  (`history/two-paths/used.json`).

## The studio (all channels)

Three-month test (owner's decision, to 7 Mar 2027): long videos Mon/Wed/Fri once the owner approves the first one, no
Shorts until then. A video that fails the review is skipped, not used to fill a slot: no job with an open HIGH finding
(needs_attention) is uploaded, manual runs included (audit of 8 Dec). The decision is made on average % viewed, CTR,
returning viewers and subscribers per 1,000 views.

Anti-template rules for this channel (owner-approved audit, 8 Dec 2026; after 2-3 videos a viewer must not see a template):
- Topics fit their years: the stretch of history is chosen FIRST (`WINDOWS` in `studio/twopaths.py`: 10, 15 or 20
  years, about half after 2008, so 2008 is not every climax), then a topic that existed and was common in the start year,
  priced in that year's dollars (`invent_scenario(period_start, years)`; `existed_since`; the topic critic rejects
  anachronisms). The story's span runs through the code and the composition (`snap["years"]`, `end_age`, the ruler).
- More than one story engine: the habit, the bet that pays back, and the mid-life switch (`switch_month`,
  `switch_label`: the spender stops at half way and invests too). `scripts/plan_topics.py` rotates engines and windows.
- Originality blocks, not only flags (`studio/originality.py`): the same fall + plan + engine as one of the last 3
  videos stops the job before writing; the same kind of insight as the last 2 sends the script back.
- The script is checked against what can be drawn (`check_drawable`: props, places, people); a thing the narration
  shows that has no drawing is a HIGH issue for the writer. The visual check looks 1 s after every cue of every shot.
- Thumbnails show the dilemma, never the final number; poses follow the outcome; three layouts rotate per video.
- Money is rounded to three significant figures on screen and in DATA ($12,757 -> $12,800); the main figures are also
  given in today's money (US CPI from FRED, `studio/cpi.py`). Full-line subtitles (two rows at most) and a
  `captions.srt` per job.
- No fixed gags, idents or catchphrases in the prompts; the cast is fixed with continuity (twins, mom, partners, kids),
  each video finds its own details. Finance-guru cliches are rejected (`AI_TELLS`).
- Music: the channel's own theme made in code (`studio/theme.py`, a variation per mood), not stock library tracks.

This channel is one of the owner's channels; shared rules and a change log are kept in the owner's private repos
(STUDIO.md), and the coordinator session keeps this repo in step. Pronunciation fixes go in `SAY_AS` in
`studio/tts.py` (shared with the other channels). Owner's rule for years in speech: `speakable()` in `studio/tts.py` turns years and
decades into words before the voice, the American way: split in pairs (1995 "nineteen ninety-five", 2012 "twenty
twelve"), a zero in the tens is "oh" (1905 "nineteen oh-five"), century years use "hundred" (1900 "nineteen hundred",
never "hundred and"), 2000-2009 are whole numbers (2008 "two thousand eight"), decades too (1990s "nineteen nineties",
the 2000s "the two thousands"). Money, percentages and counts with commas stay numbers; captions and on-screen text
keep digits (`align.py` maps Whisper's digits to the same words). Voice & delivery (studio guide, measured on Kokoro): the writer prompt has the
"VOICE & DELIVERY" block (no dashes or parentheses in narration, plain spoken words, short varied sentences, caps add no
emphasis); `speakable()` joins only the tested compound nouns in `COMPOUNDS` ("high school" -> one stress; never join
others: interest rate, price tag, every day break), turns dashes into commas or full stops, parentheses into commas,
`ABBREVIATIONS` (vs., e.g., U.S.) into words and Roman numerals after names into words. Spoken text only; alignment
and caption timing use `speakable(..., delivery=False)` word by word. Owner's four rules of 7 Dec 2026 (studio quality rules): (1) foreign currency: every amount is
in US dollars; another currency needs its USD figure from DATA next to it (`_check_currency` rejects it otherwise).
(2) Names: `SAY_AS` carries the shared starter list (Luffy, Pikachu, ...); the outline's `pronounce` list holds the
script's own respellings (no hyphens), applied to the spoken text only; after the voice, `align.name_check` lists names
Whisper did not hear as written under "Names" in REVIEW.md. (3) Story: the writer prompt's STORY block (one question
asked in the first sentence, a causal shape, every shot changes what is seen, the picture is what the voice names);
the critic flags a hook without the question, a list-of-events story and lines with nothing new to show; the gate
`check_holds` rejects a shot that holds over 9 s (Shorts 5 s) with no new event; after the render ONE combined review
(`visualcheck.review`, owner's decision) covers the pictures (contact sheets), the story, the sound (dead air measured
in the final mix) and the metadata; high findings mark the job needs_attention. (4) No screen shake anywhere: `Cam` has no jolt; an impact is a scale punch of at most 3 %,
a flash or a sound; a character's tremble stays on the character (about 1.5 px at most).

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
  - `TwinsLong.tsx`: the long 16:9 composition (the shot library, camera, transitions, sound effects). `Thumbnails.tsx`: the thumbnails. `Branding.tsx`: channel avatar and banner.
  - `TwoPaths.tsx`: the old Shorts composition (paper-slide cuts, split "Meanwhile" screens, counters, age ruler, chart, captions).
  - `theme.tsx`: palette, boil/grain filters, ink text, tags. `fonts.ts` + `public/fonts/` (licences included).
  - `Character.tsx`: Max and Sam, the 21 actions of `ACTIONS` in `studio/twopaths.py`, ageing. Poses are held and
    change on keys; `motion.ts` (the same motion layer as our Odd Footnotes rig) gives springs with anticipation,
    follow-through, small moving holds, eye targets, blinks, a mouth from the voice envelope, nods on stressed words
    and walking locked to the ground. A gesture plays once on its key; nothing loops except dancing, sleeping and
    small busy hands (typing, stirring). `CharTest` is a short acted scene for checking the motion by eye.
  - `Places.tsx`: the 15 places of `SCENES` in `studio/twopaths.py` (incl. plane cabin, restaurant, party, wedding).
    `Objects.tsx`: every scenario `icon` plus story props (`PROPS` in `studio/twinslong.py`).
  - Family who can appear in long videos (`GUESTS`, drawn in `Character.tsx` LOOKS): mom, each twin's partner and kid;
    the plan's `cast` names them. `FamilySheet` shows them.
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
- When adding a shot type: add it to `SHOTS` in `studio/twinslong.py` (with its cues and when to use it) and to `SHOTS`
  and `sfxFor` in `video/src/TwinsLong.tsx`.
- After changing `video/src`: `cd video && npx tsc -p .` and render stills to look at
  (`npx remotion still src/index.ts CastSheet /tmp/cast.png`, also `PlacesSheet`, `ObjectsSheet`, or `TwoPaths`
  with `--props=out/<job>/props.json --frame=N`).
- Use the `humanizer` skill for viewer-facing text; follow `karpathy-guidelines` for code.
