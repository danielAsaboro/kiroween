# Data licence and credits

The source code in this repository is MIT (see [LICENSE](LICENSE)). The data in `fixtures/omens/` is a separate matter and carries the terms below.

## adsb.lol (ODbL 1.0)

> Contains information from adsb.lol, which is made available under the [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

Source: https://adsb.lol

The tanker tell counts distinct KC-135 and KC-46 aircraft per day in a Europe and Middle East box, using adsb.lol ADS-B archives. The numbers derived from those archives are a Derived Database under the ODbL, so they are shared under the ODbL 1.0 with the attribution above. The files that carry them:

- `fixtures/omens/board-data.json`
  - `replay.hours[].tankers_day` and `replay.hours[].tanker_T`
  - `replay.summary.tanker_days`
  - `scoreTable.daily_tankers` and `scoreTable.daily_tankers_me`
  - the tanker features and scores in `walkForward.rows`, and the tanker entry in `tells`
- `fixtures/omens/cards/tankers.json`

The fused readings and scores that use the tanker feature (`replay.hours[].fused`, `gap`, `scoreTable`) depend on that data, so treat all of `board-data.json` as covered. Anyone who publicly uses these files must keep the attribution, share any adapted version under the ODbL, and keep it open.

The ODbL covers the database. It does not cover the code, which stays MIT.

## Polymarket

Market prices, settled outcomes and the aggregate wallet figures (wallet age, size and timing) come from Polymarket's public APIs. Polymarket is credited as the source. No wallet address, ENS name or other identifier is stored in this repository.

## GDELT

The press notes (the first-seen times of news stories) come from the [GDELT Project](https://www.gdeltproject.org/), which is free to use with credit: "Data from the GDELT Project."

## Nostr

Readings are published as Nostr notes to the public relays `relay.damus.io`, `nos.lol` and `relay.primal.net`. The notes contain the reading payload and a hash-chain head, and no personal data.
