# Tell: fresh-wallets — Design

`skeleton/src/tells/fresh-wallets.ts` exports `adapter: TellAdapter` (see `tells/types.ts`).

- `readings(data)` maps `data.replay.hours` to `Reading[]`.
- The value transform is log-scaled (`log10(1 + usd) / 6`) so $10k and $1M both sit inside 0–1. It is monotone, so `fired` matches the raw dollar rule exactly.
- The fire line is `FIRE_LINE` from `grader/desk.ts`, so the board and the adapter share one number.
- No network. The adapter replays a fixture; live collection is a later spec.

Grading is not done here. `grader/card.ts` reads the pipeline's counts from `data.tells["fresh-wallets"]` and builds the card.
