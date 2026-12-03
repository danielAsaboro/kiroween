# app-one — Geopolitics: US strikes Iran

The Geopolitics board for Omens. It tracks the Polymarket question **"US strikes Iran by February 28, 2026?"**

## Tells

| Tell               | Status     | Notes                                                                                                                                                                                                            |
| ------------------ | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fresh-wallet money | **killed** | Adds no skill over the market at a week horizon; delta Brier −0.007 vs the market with a base-rate shift (gap tell, preregistered kill rule)                                                                     |
| Tankers            | **killed** | KC-135/KC-46 counts in a Europe + Middle East box vs 8-week median; fired on 61 of 318 rows, P(YES given fired) 0.24 vs base 0.31, no lead on the price, delta Brier +0.000 vs the market with a base-rate shift |
| Pizza              | collecting | No point-in-time history yet                                                                                                                                                                                     |

## Model in use

The fused line is **M2** (market + both tells), Brier 0.2258 against 0.1975 for the market alone: Brier skill vs market −0.143 [−0.233, −0.068]. The largest gap in the replay is +4.97 points (Feb 24, 00:00 UTC), under the 5-point lit line, so the lead question is never lit.

## Notes

The board reads `fixtures/omens/board-data.json` for every fused reading, market price, gap and score card it shows. It is a static page: no server, no accounts, no trading advice.

Built with the shared UI kit from `skeleton/src/ui/` and the tell adapters from `skeleton/src/tells/`.
