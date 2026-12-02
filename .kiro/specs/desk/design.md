# Desk — Design

## Layout

```
┌ ticker: brand · Island · KPIs ───────────────────────────────┐
│ index: tree      │ top: crumbs · Go to ⌘K · window · Out     │ margin:   │
│ Moving           │ board                                     │ feed      │
│ Asserts          │ tabs: Event | Wire | Record               │ notes     │
│                  │ replay bar                                │ scorecard │
└ footer ──────────────────────────────────────────────────────┘
```

The Island moves into the ticker (as in the reference). The top bar keeps the breadcrumb, the "Go to" button, the strip window and Out.

## Pure code (numbers)

`skeleton/src/grader/desk.ts`, browser-safe, no DOM:

| Function | Feeds |
| --- | --- |
| `tickerNumbers(hours, playhead, noteHours, models)` | ticker |
| `maxGapHour(hours)` | MAX jump |
| `sixHourChanges`, `leadSignature`, `walletSignature` | live fields, flash |
| `movingList(hours, pressNotes, playhead, ids)` | Moving |
| `wireRows({hours, graded, playhead, notes, nodes})` | Wire |
| `recordSummary(markets, rows)`, `recomputeBrier(rows, key)` | Record, Brier assert |
| `computeAsserts(input)` | Asserts |

`skeleton/src/ui/desk-model.ts` (tree logic) and `skeleton/src/ui/commands.ts` (`buildCommands`, `filterCommands`) are pure too.

## DOM code

`skeleton/src/ui/desk.ts` — `createDesk(ctx)` returns the panel elements and `update()`. It reads the framed node, playhead and window from the `DeskContext` and redraws on every `BoardUI` repaint (`onPainted`). It also owns hover state, the active tab and the command bar. `mountBoard` places the panels in the grid and passes the context.

`BoardUI` gains `getPlayhead`, `getFrameId`, `isPlaying`, and an `onPainted` callback that runs after the cells are placed, so asserts can read the live DOM.

## Data

`BoardData` gains optional `models` and `provenance` (prereg hash, input hash, rows, markets). `ReplayHour` gains `fit_at` and `model`. `parseBoardData` reads them.

## Degradation

`createDesk` takes `data?: BoardData`. Without it: ticker shows Island and Notes; the event chart shows the state; the scorecard lists sources; asserts omit the fit, lit and Brier checks; Moving is empty; Record says there are no scored markets.
