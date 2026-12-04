# This month — Design

## Modules

```
skeleton/src/month/
  types.ts     MonthData and its parts
  parse.ts     parseMonth: structure checks, no network
  lines.ts     pure: beforeNewsLine, lean, marketVerdict, storyRecord, finding, shortTitle, coverage
  keeper.ts    pure: monthKeeperLine(story, t)
  asserts.ts   pure: monthAsserts(data, t, texts)
  ui.ts        mountMonth(root, data): rail, story page, replay bar, asserts
  css.ts       the month page's own rules, on top of the shell CSS
apps/app-three/  index.html (meta), src/main.ts (imports month.json and mounts)
```

## Time

Each story has a span: the earliest to the latest hourly row of its markets. The replay position runs 0 to 200 over that span, so a long story and a short one both play in the same time. The page opens at the end, like the Geopolitics board; Play rewinds and plays forward. Every function that depends on time takes `t` (ms), and the end of the span for "now".

- A news item is seen when `firstSeen <= t`.
- A market has settled when `settledAt <= t`.
- A price or a bar is drawn only for hours up to `t`.
- A market's before-the-news line shows once its news is seen; its verdict once it has settled.

## Lean

`share = yes / (yes + no)`. YES when `share >= LEAN_SHARE`, NO when `1 - share >= LEAN_SHARE`, split otherwise, none when both are 0. `LEAN_SHARE = 0.6` is one exported constant, tested at the boundary.

## Record

Over the settled markets with a lean: k right (lean equals outcome) of n. Distinct news items among them say whether this is one test or several. `GRADING_FLOOR = 30` settled markets before a tell gets a weight; below it the state is Collecting with the candle.

## Reuse

The shell CSS and tokens, the ghost and candle shapes, the Keeper's caption style, the segmented control and the asserts panel look come from the shared UI. The Iran-specific desk (ticker, Wire, Record, Forward) does not fit a story page and is not used.
