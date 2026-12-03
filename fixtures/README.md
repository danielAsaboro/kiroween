# fixtures

Static data for the Omens boards. The grader pipeline writes every file here. They are read-only at runtime and are never edited by hand. If a value looks wrong, fix the pipeline that wrote it and regenerate the file.

## fixtures/omens/board-data.json

The one source of every number on the boards: the hourly replay (market price, fused reading, gap, wallet and tanker readings), the walk-forward rows, the score table (n = 96 settled markets, 318 forecasts), each tell's verdict, the model Brier scores, the press notes and the preregistration and input hashes. The board UI reads this file only. It never calls a live API when it renders.

Licence: it contains tanker counts derived from adsb.lol, so it is under the ODbL 1.0. See [DATA-LICENSE.md](../DATA-LICENSE.md).

## fixtures/omens/cards/

One score card per tell, written by `pnpm grade <tell>` (the `grade-new-tell` hook runs it when a tell adapter is saved). Each card carries the tell's verdict, weight and n.

| File | Tell | Verdict |
| --- | --- | --- |
| `fresh-wallets.json` | Fresh-wallet money on Polymarket | killed |
| `tankers.json` | KC-135 and KC-46 tanker counts (adsb.lol) | killed |
| `pizza.json` | Pizza index | ungraded (collecting, no point-in-time history) |

`tankers.json` is derived from adsb.lol data and is under the ODbL 1.0. The other cards come from Polymarket data and are credited in [DATA-LICENSE.md](../DATA-LICENSE.md).

## Privacy

Nothing here identifies a person. Wallet readings carry only age, size and timing.

## To update

Re-run the grader pipeline. Do not edit the JSON directly.
