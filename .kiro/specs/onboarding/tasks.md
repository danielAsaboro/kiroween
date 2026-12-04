# Onboarding — Tasks

1. Spec (this folder).
2. Add driver.js to the skeleton. `css.ts` with the board's palette and type.
3. `glossary.ts` with tests (terms, first appearance per scope, no wrap inside a wrap, definitions free of advice and banned words).
4. `tour.ts`, `examples.ts`, `panel.ts`, `attach.ts` with tests (live steps, first visit, `?tour=1`, the key block, focus).
5. Steps and examples: Geopolitics, This month, Layoffs, each with a test of every number against the data.
6. Landing: "Start here", one line per board from the data, "Take the tour".
7. Wire `main.ts` of the three apps and the landing page.
8. Playwright run at 1440×900 and 390×844 (`scripts/e2e/onboarding.mjs`).
9. `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm build`; live asserts; commit; Pages run.
