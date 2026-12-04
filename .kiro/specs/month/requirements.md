# This month — Requirements

## Overview

Omens so far grades one old story. This board asks the same question of three stories people are arguing about now: **did new wallets bet before the news?** It answers from `fixtures/omens/month.json` with the same honesty rules: every number comes from the file, nothing is typed in, no text gives advice (`.kiro/steering/honesty.md`), and a tell with too few settled markets is never graded.

## Data

`month.json` holds `rules` (a fill counts at $500 or more; a wallet is fresh when its first Polymarket activity was within 7 days before the fill; a 72 h window), `stories[]` (each with `news[]` and `markets[]`) and `coverage` (topics we looked for and could not read, and why).

- A news item has a `firstSeen` (GDELT's first-seen time, which may be null) and a source (domain, title, url).
- A market has an `anchor` (the earlier of GDELT's first-seen time and the first hour the price moved 30 points toward the outcome; `kind` is `gdelt` or `price`) and `beforeNews`, measured over the 72 h before `anchor.at`: new-wallet dollars on YES and NO, the price 72 h and 1 h before, and how many hours the market had been open. Both may be null.
- `hourly[]` is the market's price and new-wallet dollars by hour.

## R1 The story page

One story per lead cell, picked in the left rail. It shows the title and a chart of each market's hourly price, with new-wallet dollars as small bars under it: YES-side above the axis, NO-side below, with a legend. A vertical mark sits at each news item's `firstSeen`, labelled, and pressing it shows the source headline and domain with a link.

## R2 Replay

A replay bar plays the story's own time span. Nothing about a news item appears before its `firstSeen`, and no outcome appears before the market settles. A news item with no `firstSeen` is never drawn; the page says only that GDELT has no first-seen time for it.

## R3 The market moved first

When a market's `anchor.kind` is `price`, the anchor time is marked on that market's chart and said plainly, with both times from the data: "The market moved before the press: the price jumped at 14:00 UTC, GDELT first saw the news at 21:30."

## R4 Before the news

`beforeNewsLine(market, story)` is a pure function over `beforeNews`. It says what new wallets put on YES and NO in the 72 h before the first report and how the price moved. A market opened after the report says it can't show early bets. A market open for less than 72 h says how long and gives the dollars for those hours.

## R5 A plain verdict per market

New money leaned YES when YES is at least `LEAN_SHARE` (60 %) of it, NO when NO is, otherwise it was split. With none, the verdict says so. A settled market adds how it settled; an open one says "Still open."

## R6 The story's record

"New money leaned the right way on k of n settled markets this month", where n counts only markets with a lean and the split and empty ones are counted separately. Markets that share one news item are called one test, not several. Then: too few to grade; a tell needs 30 settled markets before it gets a weight. The state is Collecting. Never Killed.

## R7 The Keeper

The Keeper narrates from the data: the start, each news item as it is first seen, each market as it settles, and a closing line built from the outcomes ("Hack? Iran? Foreign actor? AI? Every one of those markets settled NO."). The caption function is pure.

## R8 Coverage

Under the stories, the rail lists what is not covered and why, from `coverage`.

## R9 Asserts

The asserts panel recomputes the board's own claims from the data: no news before its first-seen time, the before-the-news dollars and prices recomputed from the hourly rows, the lean and the record recomputed, and no advice.

## R10 Landing and site

The landing page links to the board next to the Layoffs one: "This month: Nvidia's CEO, the FAA outage, RSA-2048", with the names taken from the story titles. The app builds with the site, with its base path and og meta.
