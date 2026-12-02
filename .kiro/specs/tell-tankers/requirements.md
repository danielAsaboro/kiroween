# Tell: tankers — Requirements

Follows `.kiro/steering/tell-contract.md`.

## Intent

Aerial tanker activity: KC-135 and KC-46 aircraft in a Europe + Middle East box, daily count against an 8-week median. A surge would fire the tell.

## R1 Inputs

adsb.lol `globe_history`, when collection starts. Nothing is collected yet.

## R2 Readings

None yet. `readings()` returns `[]`. No reading is invented to fill the board.

## R3 State

The adapter reports **Pending**: grading waits on the pull and on settled markets.

## R4 Weight

Weight 0 and verdict `ungraded` (no settled history). It stays visible and labelled "ungraded".

## Acceptance

- `readings()` is empty for any input.
- State is `Pending`.
- `pnpm grade tankers` writes a card with verdict `ungraded`, weight 0, n = 0, low n.
