# Tell: fresh-wallets — Requirements

Follows `.kiro/steering/tell-contract.md`.

## Intent

Fresh-wallet money on Polymarket: YES fills of at least $500 from wallets at most 7 days old, summed over a trailing 72 h. The tell fires when the sum reaches $10k.

## R1 Inputs

- `replay.hours[].fresh_wallet_usd_72h` from `fixtures/omens/board-data.json` (the hourly series the grader pipeline wrote).
- The rule text in `tells["fresh-wallets"].rule`.

## R2 Readings

One `Reading` per replay hour:

| Field | Value |
| --- | --- |
| `tell` | `fresh-wallets` |
| `market` | slug of `replay.question` |
| `createdAt` | the hour, ISO-8601 UTC |
| `value` | `log10(1 + usd) / 6`, 0–1 |
| `line` | the same transform of $10k |
| `fired` | `value >= line` (identical to `usd >= 10000`) |
| `baseline` | the first reading's value (the value at registration) |
| `weight` | 0. The grader assigns weight, never the adapter |
| `method` | the tell's rule text |
| `src` | `https://polymarket.com/` |

## R3 Privacy

A reading carries wallet age, wallet size and timing only as the aggregate USD figure. No wallet address, ENS name or any identifier appears in a reading.

## R4 State

State is **Live** (it emits readings). Its verdict comes from the grader: Killed under the preregistered kill rule, weight forced to 0, still shown on the board.

## Acceptance

- One reading per hour; `fired` is true exactly when the USD figure is at least $10k.
- Readings have exactly the contract's keys and no address-like strings.
- `pnpm grade fresh-wallets` writes a card with verdict `killed`, weight 0, scored on 318 rows over 96 settled markets (16 hits, 18 false alarms, 82 misses).
