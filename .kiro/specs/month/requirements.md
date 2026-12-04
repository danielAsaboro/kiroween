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

`beforeNewsLine(market, story)` is a pure function over `beforeNews`. It says what new-wallet fills moved toward YES and toward NO in the 72 h before the first report and how the price moved. A market opened after the report says it can't show early bets. A market open for less than 72 h says how long and gives the dollars for those hours.

## R5 A plain verdict per market

New-wallet fills leaned YES when YES is at least `LEAN_SHARE` (60 %) of it, NO when NO is, otherwise it was split. With none, the verdict says so. A settled market adds how it settled; an open one says "Still open."

## R6 The story's record

"New-wallet fills leaned the right way on k of n settled markets this month", where n counts only markets with a lean and the split and empty ones are counted separately. Markets that share one news item are called one test, not several. Then: too few to grade; a tell needs 30 settled markets before it gets a weight. The state is Collecting. Never Killed.

## R7 The Keeper

The Keeper narrates from the data: the start, each news item as it is first seen, each market as it settles, and a closing line built from the outcomes ("Hack? Iran? Foreign actor? AI? Every one of those markets settled NO."). The caption function is pure.

## R8 Coverage

Under the stories, the rail lists what is not covered and why, from `coverage`.

## R9 Asserts

The asserts panel recomputes the board's own claims from the data: no news before its first-seen time, the before-the-news dollars and prices recomputed from the hourly rows, the lean and the record recomputed, and no advice.

## R10 Landing and site

The landing page links to the board next to the Layoffs one: "This month: Nvidia's CEO, the FAA outage, RSA-2048", with the names taken from the story titles. The app builds with the site, with its base path and og meta.

## R11 The trades behind the totals

Each market carries `freshTrades[]` in `month.json`: hour-rounded time, a wallet label (`W1`, `W2`…), side, dollars rounded to $10, wallet age in hours, and whether it fell in the 72 h before the market's anchor. There is no address, and `parseMonth` rejects a label that is not `W<number>`.

- Under each market card with trades, a button "Show the n new-wallet fills" is collapsed by default (`aria-expanded`, `aria-controls`). Rows are time, wallet, wallet age, side and dollars, oldest first. Once the news is seen, rows in the window get a quiet marker and sit under a "Before the news" heading. These rows are called fills everywhere, because the bare noun "trade" is an advice word.
- A wallet label opens a drawer with every trade that label made on the board and a plain header from the data. The drawer has a focus trap, Esc, a named close button, focus restored to the opener, and the hash `#wallet=W73`.
- `notable(story, data)` is pure and returns up to three lines, each linked to its wallet drawer: the largest single trade in a window, a wallet under 24 h old trading before the news, and one wallet on 3 or more markets of the story. A line shows only once the news it mentions is seen. "took", not "bet".
- Generated text never uses "insider", "knew", "cheat", "fraud", "suspicious" or "manipulation". The no-advice assert and `story-text.test.ts` block them.
- The assert "Trades sum to the totals" checks that each market's in-window trades add up to its `beforeNews` dollars within $10 a fill, and that each flag agrees with the time.
- The footer says: "Wallets are labelled W1, W2…; no address is stored. Times are rounded to the hour and dollars to $10."

## R12 What a fill did

A fill's `side` is the direction of its exposure: buying YES or selling NO is YES-side, buying NO or selling YES is NO-side. Each row also carries `action` (bought or sold) and `shares` (YES or NO), and `parseMonth` rejects a row where the three disagree. Almost half the fills are sales, so the board says what was done and uses "toward" for the totals.

- Rows and the wallet drawer read "Bought YES" or "Sold NO" with the dollars, and the side as a quiet second cue ("→ YES").
- `notable` lines say what was done: "…a 4-day-old wallet sold $16k of NO it had bought on Nov 18, under an hour after its first activity." The earlier purchase is named by its date, never by a duration from it, and only when the wallet's own age puts it after the wallet's first activity. The tail is built from the same wallet's earlier rows on that market.
- Totals read "new-wallet fills moved $X toward YES and $Y toward NO", and the lean reads "New-wallet fills leaned YES".
- A "?" by the totals and a footer line say: "Buying YES or selling NO both move money toward YES."
- The assert "Trades sum to the totals" also checks that each side follows from action and shares.

## R13 Counts and wallet ages read true

- One formatter gives a wallet's age everywhere (`ageLabel`, `ageAdjective`): whole hours up to two days, then whole days, rounded down, so an age never reads longer than it is. A test over every notable line checks that no wallet duration in a line exceeds the wallet's age, and that a named purchase is not dated before the wallet's first activity.
- A card says what its fill count covers: "1,015 fills of $500+ in these weeks · 126 from new wallets", or "No fills of $500+ in these weeks". The count is the market's own, so new-wallet fills can never exceed it.
- The wallet header reads "W36: 2 fills on 1 market, 1 toward YES and 1 toward NO. Its first Polymarket activity was under an hour before its first fill here." and drops "in n stories" for one story.
- Story names in the drawer are in one style: no leading "the" (`storyName`).
- Below 600 px the drawer shows each fill as a short stacked block (what was done, dollars, side, time; the market; wallet age and "Before the news") and does not scroll sideways.
