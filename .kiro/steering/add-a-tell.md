---
inclusion: manual
---

# Add a tell

One sentence adds a tell: **say what the odd public signal is, and the rest follows.**

1. **A sentence becomes a spec.** Write the signal in one sentence (for example, "count tankers in a Europe + Middle East box against an 8-week median"). Turn it into `.kiro/specs/tell-<name>/` with `requirements.md`, `design.md` and `tasks.md`, following `tell-contract.md`.
2. **The spec becomes an adapter.** Implement `skeleton/src/tells/<name>.ts`. It exports `adapter` (a `TellAdapter`), is the only source of readings for that tell, carries no personal data, and never sets its own weight. Add it to `skeleton/src/tells/index.ts`.
3. **Saving the adapter prints its card.** The `grade-new-tell` hook runs `pnpm grade <name>` on save. It writes `fixtures/omens/cards/<name>.json` and prints the score card.
4. **A new tell starts at weight 0.** With no settled history the card reads verdict `ungraded`, n = 0, weight 0, low n. The board shows it labelled "ungraded". Weight arrives only after the grader scores it against settled markets.

Rules that always apply (see `honesty.md`): grade only against settled markets, walk-forward only, no advice in any text, and never edit `board-data.json` or a card by hand. Fix the pipeline that wrote it.

The `no-advice` hook checks every file write against the advice ban, so a spec or adapter that tells the reader what to do with money is blocked before it is saved.
