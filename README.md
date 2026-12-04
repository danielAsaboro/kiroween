# Omens

Every war has its omens. Omens grades each one against prediction markets that already settled.

- Landing page: https://danielasaboro.github.io/kiroween/
- Geopolitics board (US strikes Iran): https://danielasaboro.github.io/kiroween/app-one/
- Layoffs board: https://danielasaboro.github.io/kiroween/app-two/
- This month (Nvidia's CEO, the FAA outage, RSA-2048): https://danielasaboro.github.io/kiroween/app-three/

![Omens: every war has its omens, with the verdict figures](docs/omens.png)

## What it does

Each odd public signal (a "tell") is a lane on the board, drawn under the market line for one question. The Geopolitics board replays "US strikes Iran by February 28, 2026?" hour by hour from Feb 20 to the settle, with the fused line next to the market line and the gap between them. A score card for each tell shows its hits, misses and false alarms and its n, the number of settled markets scored. Tells that failed the preregistered kill rule read **Killed**, and tells with no settled history read **Ungraded**. The Forward tab reads live readings from Nostr relays. Every Killed tell gets an epitaph cut from its own numbers ("Here lies Tankers. 14 hits, 47 false alarms, 84 misses."), and a small ghost, the Keeper, narrates the replay as it plays. On a first visit the board asks you to call it first ("Yes, it's coming" or "No, it's routine"), then answers from the data at the settle. Every count is a button that opens the cases behind it (the evidence drawer), every market has a case file you can link to (`#market=<id>`), every Killed tell says why it died, every count also shows the separate weeks behind it (one tanker surge is seen by every market open that week, so it is counted once per market and once per week), and "Who moves first?" draws the lead-lag evidence as bars (`#tell=fresh-wallets&view=lead`), and "Copy verdict" puts the verdict on your clipboard with a link that reopens it (`#tell=tankers`).

The verdict in the data: 96 settled markets and 318 forecasts graded. Fresh wallets are Killed and tankers are Killed. The fused line (market plus both tells) scores Brier 0.2258 against 0.1975 for the market alone, a Brier skill of −0.143 [−0.233, −0.068]. The pizza index is still collecting and is not graded. The Layoffs board is ungraded. Every number on the boards comes from `fixtures/omens/board-data.json`.

A third board, **This month**, asks the same question of the stories people are arguing about now (`fixtures/omens/month.json`, found by rule: see below): did new wallets put money down before the news? Each story has a replay in which no news item appears before GDELT first saw it, a plain line per market on what fresh wallets did in the 72 h before the news, and an honest record ("too few to grade"). Under each market a toggle shows the trades behind the totals (wallet labels W1, W2…, no address), and a wallet label opens a drawer with every trade it made (`#wallet=W73`). Rows say what was done ("Sold NO $16k") and totals say "toward YES", because selling NO moves money toward YES. Under each before-the-news line, a baseline line sets the total against the market's own earlier 72-hour windows ("more than in 82 of its 137 earlier windows … Ordinary for this market"), or says there is too little history.

### This month finds its own stories

`pnpm month:refresh [--days 30] [--until YYYY-MM-DD]` rewrites `fixtures/omens/month.json` by rule, with nothing typed in. The rules are written into the file under `rules` and shown on the board behind a "?" under the stories:

- **Candidates:** Polymarket events opened in the last 30 days with at least $250k volume, minus scheduled and price-ladder markets (sports, crypto prices, weather, mentions and the like).
- **Stories:** events that share a rare tag (one carried by at most 25 of the 2,000 fetched events) are one story; the top 6 by volume are examined, each named after its most common rare tag.
- **News times:** from GDELT coverage of the story's top two tags. A day is a spike at 4 times the median of the 7 days before and at least 20 articles; the hour is the earliest article whose headline holds every word of the query. A story GDELT does not answer for is said to be unanswered, never "no spike".
- **Privacy:** raw answers and wallet addresses stay in `.cache/month/` (not committed). Before writing, the script fails on an address or a time finer than the hour. Wallets are W1, W2…

GDELT refused every request on Dec 4, so the board also shows `pnpm month:refresh --no-news` output (`fixtures/omens/trending.json`): the stories found by rule, with their markets and new-wallet money, under "Found by rule" in the rail, and no news times. GDELT allows one request per 5 s and throttles hard, so a run is slow; every answer is cached and a rerun only fetches what is missing. Delete `.cache/month/` to start over. The spec is in [`.kiro/specs/month-refresh/`](.kiro/specs/month-refresh/). A manual workflow, `month-refresh.yml`, runs it and opens a pull request; it never pushes to main.

`fixtures/omens/month.hand-picked.json` is the file the board showed before the refresh (stories and headlines chosen by hand). It is kept as it was so the board's tests, which pin its numbers (82 of 137 earlier windows, $25k toward YES and $26k toward NO), keep checking them.

### A guide on every page

The landing page opens with "Start here" in three lines and one line under each board link, built from the data. Each board has a **Tour** button in its top bar: a 5 to 7 step tour (driver.js, styled in the board's palette) that starts on a first visit and on `?tour=1`, and a "Try this" panel of three worked examples, each a question with one click and an answer from the data. Terms such as Killed, Brier, base rate, fill and toward YES get a dotted underline the first time they appear in a cell, with a one-sentence definition on hover, focus or tap. The definitions live in one module, [`skeleton/src/onboarding/glossary.ts`](skeleton/src/onboarding/glossary.ts). The spec is in [`.kiro/specs/onboarding/`](.kiro/specs/onboarding/). `SITE_BASE=/ pnpm build && pnpm e2e:onboarding` runs the tour on each board in Chrome at 1440×900 and 390×844.

## Why this is a Frankenstein entry

Parts that normally never meet, stitched into one static page:

- **ADS-B flight archives** (adsb.lol), turned into daily KC-135 and KC-46 tanker counts in a Europe and Middle East box.
- **Polymarket** price tapes and trades, for the market line and the fresh-wallet signal.
- **GDELT** first-seen press timing, for the notes in the margin.
- **Nostr relays as the database.** Readings are signed notes with a hash-chained head, and the board's Forward tab reads them back from public relays. There is no server and no account.
- **An MCP server** that lets an AI agent ask the board what is lining up, read from the same grader output.

## How Kiro was used

Everything under [`.kiro/`](.kiro/).

- **Specs** ([`.kiro/specs/`](.kiro/specs/)): `requirements.md`, `design.md` and `tasks.md` for the grader, the board, the board cell, the desk, the forward feed, the two apps, and one per tell (`tell-fresh-wallets`, `tell-tankers`, `tell-pizza`). The code follows them.
- **Steering** ([`.kiro/steering/`](.kiro/steering/)): `product.md`, `tell-contract.md` and `honesty.md` are always on. `nostr.md` loads when a file under `skeleton/src/nostr/` is open. `add-a-tell.md` is a manual guide that turns one sentence into a tell.
- **Hooks** ([`.kiro/hooks/`](.kiro/hooks/)):
  - `grade-new-tell`: on saving `skeleton/src/tells/<name>.ts`, runs `pnpm grade --from-hook`, which writes `fixtures/omens/cards/<name>.json` and prints the score card.
  - `grader-tests-on-save`: on saving anything under `skeleton/src/grader/` or a `tell-*` spec, runs `pnpm test`.
  - `no-advice`: before any file write, blocks text that uses the four advice words from the honesty rules as advice.
- **MCP server** ([`skeleton/mcp/`](skeleton/mcp/), registered in [`.kiro/settings/mcp.json`](.kiro/settings/mcp.json)): one tool, `what_is_lining_up`, returns for each question the gap between the fused tells and the market, the lead source, and every tell's verdict and n.
- **Tests:** 885 tests in 53 files (`pnpm test`), including fast-check property tests for the grader, the fit check and the board cell.
- **Use Omens in your own Kiro:** the folder [`power/omens/`](power/omens/) is a Kiro Power (Agent Plugins format).
  1. Clone this repo, run `pnpm install`, and set `OMENS_REPO` to the clone's path.
  2. In Kiro: Powers panel, Add Custom Power, Import power from a repository URL, and enter `https://github.com/danielasaboro/kiroween/tree/main/power/omens`.
  3. Ask: "Did the tankers call the Iran strike?" It calls `what_is_lining_up` and answers with the record: hits, false alarms on separate weeks, misses and ΔBrier vs the market with a base-rate shift.

## Layout

```
skeleton/        tell contract, grader, fusion, Nostr publisher, board UI kit, MCP server
apps/app-one/    Geopolitics: US strikes Iran
apps/app-two/    Layoffs: Microsoft, Meta
apps/app-three/  This month: did new wallets put money down before the news?
scripts/month/   the refresh that finds the stories and writes month.json
site/            landing page and the share image
fixtures/omens/  board data and score cards written by the grader (never edited by hand)
.kiro/           specs, steering, hooks, MCP settings
```

## Run

Needs Node 24 and pnpm.

```bash
pnpm install
pnpm dev
pnpm test
pnpm lint
pnpm typecheck
pnpm build
```

`pnpm month:refresh` finds this month's stories (slow: it waits on GDELT). `pnpm grade <tell>` rewrites a score card. `pnpm og` redraws the share image (needs Chrome).

## Honesty rules

Omens never gives trading advice. It shows signals and the gap to the market, and the reader interprets them. Every score card shows its n, and a card with n below 5 carries a "low n" badge. Grading uses settled markets only, walk-forward, with no lookahead. A killed tell stays on the board with weight 0. The full rules are in [`.kiro/steering/honesty.md`](.kiro/steering/honesty.md).

## Data and licences

The code is MIT (see [LICENSE](LICENSE)). The data has its own terms, set out in [DATA-LICENSE.md](DATA-LICENSE.md):

- Tanker counts come from [adsb.lol](https://adsb.lol), made available under the ODbL 1.0. The fixture values derived from them are also under the ODbL: `fixtures/omens/board-data.json` and `fixtures/omens/cards/tankers.json`.
- Market prices and wallet figures come from Polymarket's public APIs. Press timing comes from the GDELT Project.
- No wallet addresses, ENS names or other personal identifiers are stored. Wallet readings carry only age, size and timing.
