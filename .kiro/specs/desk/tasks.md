# Desk — Tasks

## Task 1 — Data types ✅
`ModelEntry`, `Provenance`; `fit_at` / `model` on `ReplayHour`; `parseBoardData` reads them.

## Task 2 — grader/desk.ts (pure) ✅
Ticker, six-hour changes, signatures, Moving, Wire, Record, Asserts.

## Task 3 — ui/desk-model.ts and ui/commands.ts (pure) ✅
Framed question, scope, leaves; command list and filter.

## Task 4 — BoardUI hooks ✅
`getPlayhead`, `getFrameId`, `isPlaying`, `onPainted`.

## Task 5 — ui/desk.ts (DOM) ✅
Ticker, event chart, scorecard, asserts, Moving, footer, Wire and Record tabs, command bar.

## Task 6 — mountBoard wiring and shell CSS ✅
Grid with ticker row, index panels, chart row, footer. 6 h deltas on cells (fit check includes them). Flash from signatures.

## Task 7 — app-one / app-two ✅
app-one passes `board-data.json`; app-two passes none.

## Task 8 — Tests ✅
`desk.test.ts` (grader), `commands.test.ts`, `desk-model.test.ts`, desk DOM smoke test.

## Task 9 — Green CI ✅
`pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm build`.

## Polish

- [x] P1 — Footer: label before value with an 8 px gap, a separator between groups (`footerGroups`, `.fg` / `.fl`). Replay keys only when the board has a replay.
- [x] P2 — Full tier keeps its trio and strip when only the record line does not fit (`chooseTier(...).rec`, `fitsTier(..., withRecord)`).
- [x] P3 — Moving: a thin 3 px bar under each row, scaled to the relative change, amber for a reading that just crossed its fire line (`MovingItem.fire`). Tankers joined the list.
- [x] P4 — No horizontal overflow in the index panel (checked at 1440×900 and 1280×800).
- [x] P5 — app-two: no banner; the scorecard carries "12 settled · floor 30"; no evidence strip, replay bar or replay keys without a replay, and the board takes the height; no tab commands in the command bar.
- [x] P6 — app-one: Hormuz closure and China × Taiwan are sized by interest (a third of a question's share each), and show Ungraded and a dash for the market price, since the file has none.
- [x] P7 — Honesty audit of both apps' text against `honesty.md`: tests scan every text and attribute in every tab and at several playheads for advice words, and check n and the low-n badge on every card, killed and ungraded labels and weight 0.
- [x] P8 — Hook matchers have no leading `^` (`hooks.test.ts` checks relative and absolute paths).
- [x] P9 — Forward tab: gap rows computed from the head times (`rowsWithGaps`, `gapLabel`) and the status line "Forward test: logging since Nov 24 · gaps shown · 0 settled · scored on Jan 1".
- [x] P10 — Card n is settled markets (96) shown with rows (318): "318 rows · 96 markets" on the scorecard, in `pnpm grade`, the card JSON and the MCP tool. Hit, miss and false-alarm counts unchanged; ungraded tells keep n = 0. Both fire lines are read from the rule text, with no fallback.
