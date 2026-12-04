# This month, generated — Design

## Layout

```
scripts/month/
  rules.ts        every constant and the rule sentences written into month.json
  discover.ts     keepEvents, rareTags, groupStories, storyName, pickMarkets (pure)
  gdelt.ts        parseTimeline, findSpikes, headlineHasQuery, pickArticle (pure)
  market.ts       hourly rows, fills, fresh trades, anchor, beforeNews for one market (pure)
  privacy.ts      guard(output): addresses and timestamps finer than the hour
  http.ts         a cached, throttled fetch with backoff (fetch, sleep and clock are injected)
  sources.ts      the Gamma, GDELT, Data API and CLOB clients on top of http.ts
  build.ts        assemble MonthData from the pieces
  refresh.ts      the CLI: args, run, guard, parseMonth, write
  __fixtures__/   recorded responses with no addresses
```

## Flow

1. **Fetch events** from Gamma in pages of 100 up to 2,000 (`Accept-Encoding: gzip`, which the API requires above 50). Stop early when a page is short.
2. **Discover.** `keepEvents` applies volume and the not-news list. `rareTags` counts tags over all fetched events. `groupStories` joins kept events by union-find over rare tags and ranks components by volume. `pickMarkets` takes binary markets of $100k or more.
3. **News.** For each story, the timeline (7 days before the window to now) goes through `findSpikes`; each spike day goes through `pickArticle`, which applies the headline check. A failed call is recorded as `gdelt: 'failed'` and never as "no spike".
4. **Markets.** For each market, trades at $500+ (cursor-paged, newest first, stopped when older than the series), first activity of each wallet, and hourly prices in 6-day chunks. `market.ts` builds the hourly rows, the fills count, the fresh trades, the anchor and `beforeNews`.
5. **Assemble.** Wallet labels are assigned in output order. All times are rounded down to the hour.
6. **Guard and write.** `guard` runs on every string of the output; `parseMonth` validates the shape; then the file is written. Either failure leaves the old file in place.

## Series window (as before)

From the later of the market's opening hour and 14 days before the anchor, to the earliest of the settling hour, 3 days after the anchor and the hour of `until`. A market with no news item runs from its opening hour to the hour of `until`.

## Anchor

The anchor is the earlier of the market's first spike (GDELT first-seen, floored to the hour) and the first hour whose price is 30 points or more from the hour before, toward the outcome when the market has settled. `kind` says which one it was.

## Rate limits and cache

`http.ts` keys the cache by URL and stores the raw body under `.cache/month/<sha1>.json`. A GDELT call waits 6 s after the previous one, and on a 429 or a network error waits 60 s, 120 s, 240 s… up to six times, then reports failure. A cached answer is never refetched.

## When GDELT does not answer

A story whose calls fail after the whole backoff (60 s, 120 s, 240 s, 480 s, 960 s, 1,920 s) is reported as "GDELT didn't answer". After two such stories in a row (`GDELT_GIVE_UP`), the rest are not tried, because each try costs the whole backoff; they get the same reason. A story that answered resets the count. If no story can be built, the script exits without touching the old file.

## New fields in month.json

`stories[].name` (the short name), `rules.candidates`, `rules.notNews`, `rules.stories`, `rules.markets`, `rules.news`, `rules.privacy` (plain sentences) and `rules.refresh` (`days`, `minEventUsd`, `maxStories`, the numbers behind the line above the stories). All are optional in the parser, so the hand-picked file still reads.

## Privacy

`guard` walks the output value, tests every string against the address pattern and against an ISO or GDELT timestamp whose minutes or seconds are not zero, and throws with the path of the first offender. Raw responses never leave the cache directory.
