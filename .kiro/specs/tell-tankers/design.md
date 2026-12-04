# Tell: tankers — Design

`skeleton/src/tells/tankers.ts` exports `adapter: TellAdapter` with `state: 'Live'` and `line: 0.5`.

- `readings(data)` maps `data.replay.hours` (those with a `tanker_T`) to `Reading[]`.
- The value transform is a logistic centred on the tell's fire line, so the line is 0.5 and the transform is monotone: `fired` matches the raw `T >= line` rule exactly.
- The fire line is `tankerLine(rule)` from `grader/desk.ts`. It reads "fired at T >= n" from `tells.tankers.rule`. There is no fallback: a rule without a line makes the adapter throw.
- No network. The adapter replays the fixture; live collection from adsb.lol is a later spec.

Grading is not done here. `grader/card.ts` reads the pipeline's counts from `data.tells.tankers` and builds the card (verdict `killed`, weight 0, `firedRows` 61 of `rows` 318, `leadsPrice` kept from the file; what the board shows is computed from `scoreTable.leadlag_T1`).

The board shows the tell in the app-one cells (reading `T 13`, fire line `T ≥ 2`, state Killed), as a strip chart (line at 0.5), as a third fire lane on the event chart, as rows on the Wire tab, and as a card on the scorecard.
