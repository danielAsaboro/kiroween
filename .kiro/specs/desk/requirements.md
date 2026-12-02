# Desk — Requirements

## Overview

The desk is everything around the zoom board in `hackathon/omens-board.html`: the ticker, the event chart, the scorecard, the asserts panel, the Moving list, the footer, the Wire and Record tabs and the command bar. It lives in `skeleton/src/ui` and is mounted by `mountBoard` for both apps. Every panel follows the framed node and the playhead. Every number comes from `skeleton/src/grader` (the pure functions in `grader/desk.ts` over `board-data.json`). The desk never gives trading advice.

An app with no graded data (app-two) mounts the same desk without data. Its panels show state text and Collecting, and omit anything that needs scored markets.

---

## R1 Ticker

Brand, the Island, then: Wallets 72 h (amber when over the fire line), Fired (hours fired / hours so far), Connection fired (hours), Max gap so far with its time, Notes (count up to the playhead), Brier market and Brier ours.

## R2 Event chart (canvas)

For the framed question (or the lead question when a section or the front page is framed):

- market and tells over the whole replay, drawn up to the playhead;
- the gap band (amber where tells are above the market);
- fire lanes for fresh-wallet money at ≥ $10k and ≥ $100k, and for tankers at T ≥ 2;
- note markers (press grey, Your AI amber) for notes under the framed node;
- the strip window shaded; the playhead;
- hover reads an hour (dashed line, dots, readout); click moves the playhead.

An ungraded question shows its state in the middle and has no axis.

## R3 Live fields

- Each value shows its 6 h change (▲ / ▼ and size) on full and card cells.
- A cell flashes once on a real move: a whole point in tells or market, a fire, or a 25 % step in fresh-wallet money. Never on camera moves.
- A Moving list ranks the biggest relative 6 h changes (top four) with a size bar. Click flies to the node, or switches the notes feed to Press.

## R4 Scorecard

- Model leaderboard: Market 0.1975, + base-rate shift 0.2196, + tankers 0.2194, + fresh wallets 0.2261, + both tells 0.2258 (In use), with the headline Brier skill against the market −0.143 [−0.233, −0.068].
- The fresh-wallet card: 16 hits, 18 false alarms, 82 misses, P(YES | fired) 0.43 against a base rate of 0.31, shrunk weight +0.13 [+0.01, +0.25], ΔBrier −0.007 [−0.015, +0.001], verdict Killed. It carries n and the low-n badge when n < 5.
- The framed question's sources, each clickable to fly.

## R5 Asserts

Computed by the page at every playhead change, each with a pass mark and a count:

1. Fit before each hour (`fit_at` ≤ the hour scored).
2. Lit only at gap ≥ 5 (the lead question is never lit on the replay: the max gap is +4.97).
3. No note past the playhead (read from the notes actually listed).
4. Inputs counted once.
5. Weight 0 is dimmed (read from the cells on screen).
6. All five leaderboard Brier scores (market, base-rate shift, tankers, fresh wallets, both tells) recomputed from the 318 rows match.
7. No trading advice in any text the board shows.

## R6 Tabs under the board

- **Event** — R2.
- **Wire** — every reading, fusion, fire and note under the framed question, newest first, last 48 h; clicking a row moves the playhead.
- **Record** — the 96 settled markets as a tape (amber where ours beat the market, a dot for YES, hover details) and a reliability plot.

## R7 Command bar

Opens on Cmd-K / Ctrl-K or `/`. Lists every node (GO), the tabs (EVT, WIRE, REC), the window (WIN), the feed (NOTE), the speeds (SPD) and jumps: max gap (MAX), settle (SET), start (T0), play or pause (PLAY). Type to filter; arrows and Enter run; Esc closes it without flying out.

## R8 Footer

Prereg `94fa87ee1f17`, input hash `1b99a574633d`, model M2 and its fit date at the playhead, "318 rows · 96 markets", and the keys. All from `board-data.json`.

## Acceptance

- The pure parts (ticker numbers, moving ranking, asserts, wire rows, record aggregation, command filtering) have unit tests.
- Asserts are green on the real `board-data.json`.
- `pnpm test`, `pnpm lint`, `pnpm typecheck` pass.
