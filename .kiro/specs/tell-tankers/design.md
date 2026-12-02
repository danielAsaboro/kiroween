# Tell: tankers — Design

`skeleton/src/tells/tankers.ts` exports `adapter: TellAdapter` with `state: 'Pending'` and `readings: () => []`. The method text comes from the tell's rule in `board-data.json`.

When collection starts, the adapter gains a fetch step and normalises the daily count against the 8-week median into 0–1 with a registered fire line. That is a separate spec.
