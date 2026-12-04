---
name: add-a-tell
description: Add a new tell (an odd public signal) to a checkout of the Omens repository from one sentence. Use when someone wants to add or prototype a signal for Omens.
---

# Add a tell

One sentence adds a tell: say what the odd public signal is, and the rest follows. Work inside a checkout of the Omens repository (the folder `OMENS_REPO` points at). If you are in another project, say so and ask for the checkout path first.

## Steps

1. **A sentence becomes a spec.** Write the signal in one sentence (for example, "count tankers in a Europe + Middle East box against an 8-week median"). Turn it into `.kiro/specs/tell-<name>/` in the checkout, with `requirements.md`, `design.md` and `tasks.md`. A reading carries: `tell`, `market`, `createdAt`, `value` (0 to 1), `line` (the fire line), `fired`, `method`, `src`, and a `baseline`.
2. **The spec becomes an adapter.** Implement `skeleton/src/tells/<name>.ts`. It exports `adapter` (a `TellAdapter`), is the only source of readings for that tell, carries no personal data (for wallets: age, size and timing only, never an address or name) and never sets its own weight. Add it to `skeleton/src/tells/index.ts`.
3. **Print its card.** From the checkout run `pnpm grade <name>`. It writes `fixtures/omens/cards/<name>.json` and prints the score card. (In the Omens workspace a hook does this on save; elsewhere run it by hand.)
4. **A new tell starts at weight 0.** With no settled history the card reads `ungraded`, n = 0, weight 0, low n. The board shows it as ungraded. Weight arrives only after the grader scores it against settled markets.
5. Run `pnpm test`.

## Rules that always apply

- Grade only against settled markets, walk-forward only, with no lookahead (`fit_at` at or before the hour scored).
- Never edit `fixtures/omens/board-data.json` or a card by hand. Fix the pipeline that wrote it.
- No advice in any text. Never use the words `buy`, `sell`, `bet` or `trade` as an instruction.
