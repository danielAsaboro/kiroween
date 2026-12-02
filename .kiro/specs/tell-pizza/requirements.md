# Tell: pizza — Requirements

Follows `.kiro/steering/tell-contract.md`.

## Intent

Late-night busyness of pizza shops near the Pentagon, from PizzINT live data. A burst would fire the tell.

## R1 Inputs

PizzINT live busyness. It has no point-in-time history, so nothing can be replayed or graded.

## R2 Readings

None. `readings()` returns `[]`.

## R3 State

The adapter reports **Collecting**: the board stores live readings until there is a history to grade.

## R4 Weight

Weight 0, verdict `ungraded`.

## Acceptance

- `readings()` is empty for any input.
- State is `Collecting`.
- `pnpm grade pizza` writes a card with verdict `ungraded`, weight 0, n = 0, low n.
