# This month, generated — Tasks

1. Spec (this folder).
2. `rules.ts`, `discover.ts` with tests on a recorded Gamma response (the Dec 4 pin).
3. `gdelt.ts` with tests: spike detection (factor, minimum, gap, baseline from before the window), the headline check, the earliest verified article.
4. `http.ts` with tests: cache hit, 6 s spacing, backoff 60/120 s, failure reported.
5. `market.ts` with tests: side mapping, freshness, hourly rows, anchor (GDELT first, price first, settled direction), `beforeNews`, window.
6. `privacy.ts` with tests: address, timestamp finer than the hour, labels.
7. `build.ts`, `sources.ts`, `refresh.ts`; `pnpm month:refresh`; `.cache/` in `.gitignore`.
8. The board: `name`, `rules.refresh`, the rail line and its "?", 1 to 6 stories; a recorded copy of the hand-picked fixture keeps its findings tested.
9. Run it for real in the background with a log; commit the fixture, or keep the old one and say why.
10. `.github/workflows/month-refresh.yml` (workflow_dispatch only, opens a pull request).

Done in this order; item 9 is the one that waits on GDELT.
