# Evidence — Requirements

## Overview

A skeptic who saw "the tankers / the insider wallets / the pizza index called the Iran strike" must be able to check every claim down to the case, in one click each: **show me the cases**, **why did it fail**, **how do I share the verdict**. Every number comes from `fixtures/omens/board-data.json`. No text gives advice (`.kiro/steering/honesty.md`).

## Data

`walkForward.rows[]` carry, besides the existing fields, `T` (tanker z-score, may be null) and `wUsd` (fresh-wallet YES dollars in the trailing 72 h). `walkForward.fireLines` names each tell's field and threshold:

- `fresh-wallets`: `wUsd >= 10000`
- `tankers`: `T >= 2`

A row **fires** for a tell when its field is at or over the line. Counting rows against those lines gives exactly the cards' numbers: fresh wallets 16 hits, 18 false alarms, 82 misses; tankers 14, 47, 84.

## R1 Evidence rows

`evidenceRows(data, tell, kind)` is a pure function. The three kinds are:

- **hit**: the tell fired and the market resolved YES
- **falseAlarm**: the tell fired and the market resolved NO
- **miss**: the tell did not fire and the market resolved YES

Properties:

1. The three kinds partition the rows that fired or resolved YES.
2. The count of each kind equals the card's hits, false alarms and misses.
3. No row appears in two kinds.
4. Rows are sorted by date, newest first.

Each row carries: week, market id, short question, the tell's reading and its line, market price, our forecast, outcome, and which was closer (market, ours or level).

## R2 Evidence drawer

On every graded tell's score card, "16 hits · 18 false alarms · 82 misses" are three buttons. On a tell cell large enough for them, the same three buttons appear. A button opens a drawer listing exactly its rows. The drawer header repeats the tell's rule text and the count. Each row is a button that opens the case file for its market.

## R3 Case file

Clicking a square in the Record grid, or a row in a drawer, opens a case file: question and outcome; a small weekly chart of market against ours with a mark on each week a tell fired; one row per week with both Briers; one verdict line built from the data ("The market was closer on 3 of 4 weeks."). Its URL hash is `#market=<id>`.

## R4 Why it died

Every Killed tell card carries one plain sentence from `whyItDied(tell)`, built from that tell's own numbers:

- Fresh wallets: the wallets move before the price (the peak lag in `scoreTable.leadlag_T2`), but by the weekly forecast the price has caught up, so adding them made forecasts worse by the ΔBrier figure.
- Tankers: how many times it fired, how many were false alarms, and that P(YES | fired) was below the base rate when it is.

## R5 Share

Every graded tell card has a "Copy verdict" button. It copies plain text, for example: "Tankers as a strike omen: 14 hits, 47 false alarms, 84 misses on 96 settled Polymarket markets. Adding it didn't beat the market. <board URL>#tell=tankers" and briefly shows "Copied". `#tell=<id>` opens the board with that tell's card in focus and its evidence drawer open (hits by default; `&kind=falseAlarm` or `&kind=miss` for the others).

## R6 Second board

The landing page keeps the Layoffs link as a secondary text link that names its status and numbers. App-two shows, in each question's empty space, one centred line saying what that question is waiting for.

## R7 Wording

ΔBrier is measured against the base-rate-shifted market (M1). Every place that shows it says "vs the market with a base-rate shift", and the epitaph says "Made forecasts 0.007 worse."

## R8 Keyboard and accessibility

Drawers and case files are modal dialogs: they trap focus, close on Esc and on a close button, and return focus to where they were opened from. Every button has an accessible name. Motion respects `prefers-reduced-motion`.

## R9 Lead-lag evidence

The card's "Leads the price" line and every sentence about who moves first are built from `scoreTable.leadlag_T2` (wallets) and `scoreTable.leadlag_T1` (tankers), never from the tell's stored `leadsPrice` string, which can come from an older run of the study. A test fails if what is shown differs from what is computed.
