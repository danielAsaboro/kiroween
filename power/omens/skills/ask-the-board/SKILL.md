---
name: ask-the-board
description: Answer whether an omen or tell (tankers, fresh wallets, insider wallets, the pizza index) predicted a strike, from its graded record. Use when someone asks if a signal "called" the Iran strike or any Omens question.
---

# Ask the board

Use this when someone asks whether a tell or omen predicted a strike: tankers, fresh wallets or insider wallets on Polymarket, the Pentagon pizza index.

## Steps

1. Call the `what_is_lining_up` tool of the `omens` server. It takes an optional `hour` (replay hour index); leave it out for the latest.
2. Find the tell under the question the person asked about (the Iran strike is `iran`).
3. Answer in plain words first, then the record. For that tell give:
   - its **state** (`state`) and **verdict** (killed, graded or ungraded), and its weight
   - `record.hits`, `record.falseAlarms` and `record.misses`
   - the same three counts in **separate weeks** (`record.separateWeeks`), because one reading is shared by every market open that week
   - `record.deltaBrier`, always followed by its comparison, `record.deltaBrierVs` ("vs the market with a base-rate shift"); negative means adding the tell made forecasts worse
   - `n`, the settled markets scored, with "low n" when `lowN` is true
4. A tell with no `record` (the pizza index) has no settled history: say it is still collecting and not graded.

## Example

"Tankers: killed. It fired 61 times, right 14, with 47 false alarms (on 14 separate weeks) and 84 misses, scored on 96 settled markets. Adding it made forecasts no better: ΔBrier 0.000 vs the market with a base-rate shift."

## Rules

Never give advice. Never use the words `buy`, `sell`, `bet` or `trade` as an instruction, and never say "you should". If the tool is missing, tell the person to follow the setup in the power's overview (clone the repo, `pnpm install`, set `OMENS_REPO`).
