# Tell: tankers — Requirements

Follows `.kiro/steering/tell-contract.md`.

## Intent

Aerial tanker activity: distinct KC-135 and KC-46 aircraft in a Europe + Middle East box, daily count against the median of the previous 8 weeks, scaled to T = (N − median) / max(1, √median). The tell fires when T reaches the line (preregistration T1: T ≥ 2).

## R1 Inputs

- `replay.hours[].tankers_day` (the day's count) and `replay.hours[].tanker_T` from `fixtures/omens/board-data.json`, written by the grader pipeline from the adsb.lol archives.
- The rule text in `tells.tankers.rule`.

## R2 Readings

One `Reading` per replay hour that has a `tanker_T` (hours with none are skipped):

| Field | Value |
| --- | --- |
| `tell` | `tankers` |
| `market` | slug of `replay.question` |
| `createdAt` | the hour, ISO-8601 UTC |
| `value` | `1 / (1 + e^-(T − line))`, 0–1, so the line sits at 0.5 |
| `line` | 0.5 |
| `fired` | `T >= line` (identical to `value >= line`) |
| `baseline` | the first reading's value |
| `weight` | 0 |
| `method` | the tell's rule text |
| `src` | `https://adsb.lol/` |

The fire line (T ≥ 2) comes from the rule text when it carries one, otherwise from the preregistration (`TANKER_LINE`). It is not in the fixture's rule text today.

## R3 Privacy

Only the aircraft count reaches a reading. No airframe, hex code, callsign or operator.

## R4 Verdict

The study graded the tell: **Killed** under the preregistered kill rule, weight forced to 0, still on the board.

- fired on 61 of 318 rows: 14 hits, 47 false alarms, 84 misses;
- P(YES | fired) 0.24 against a base rate of 0.31;
- shrunk weight −0.07 [−0.15, +0.02];
- no lead: lagged correlation −0.06 forward, −0.08 back, n = 215;
- ΔBrier against M1 +0.000 [−0.005, +0.005].

Every figure is read from `board-data.json`; none is typed into code.

## Acceptance

- One reading per hour with a `tanker_T`; `fired` is true exactly when T ≥ the line.
- Readings have exactly the contract's keys and no identifier.
- `pnpm grade tankers` writes a card with verdict `killed`, weight 0, n = 145, fired on 61 of 318 rows.
