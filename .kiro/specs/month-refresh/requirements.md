# This month, generated — Requirements

`fixtures/omens/month.json` used to come from a private script with a typed-in list of stories, headlines and markets. A board that claims to show what is trending has to find the trends itself, by a rule anyone can rerun. This spec is that rule and the pipeline that applies it. Run it with `pnpm month:refresh [--days 30] [--until YYYY-MM-DD]`.

Every rule below is also written into `month.json` under `rules` as a plain sentence, so a reader of the board can see what it did.

## R1 Candidates

Candidates are Polymarket Gamma events opened in the last N days (default 30): `GET https://gamma-api.polymarket.com/events?start_date_min=<ISO>&order=volume&ascending=false&limit=100&offset=…`, up to 2,000 events.

- Keep events with at least $250k volume.
- Drop any event tagged with a tag in `NOT_NEWS_TAGS`: sports, esports, crypto-prices, hit-price, up-or-down, crypto, bitcoin, ethereum, weather, temperature, recurring, daily, weekly, monthly, mentions, mention-markets, tweet-markets, gaming, live-streams, pop-culture, elections, fed-rates, economy, awards, box-office, music, tv, movies. These are scheduled or price-ladder markets, not news: they are on a calendar or a price grid, so a pile of new money on them says nothing about an event.
- The list is one named constant, and `rules` says why it exists.

## R2 Stories

Two events are joined when they share a rare tag: a tag carried by at most 25 of the fetched events (all of them, before any filter) and not in `GENERIC_TAGS` (politics, geopolitics, world, business, finance, big-tech, tech, ai, china, trump, us, united-states, middle-east, europe, russia, israel, iran, parent-for-derivative, hfc, earn-4, breaking-news, stocks).

- A story is a connected component of the kept events, ranked by total volume. Keep the top 6.
- Its short name is its most common rare tag, title-cased ("Jensen Huang", "FAA ground stop", "Anthropic IPO"). Its title is the top event's title.
- A recorded test pins what the rule found on Dec 4 (Jensen Huang, US–Iran ceasefire, FAA ground stop, Anthropic IPO, Rubio, Russia–Ukraine energy ceasefire).

## R3 Markets per story

Each event's binary (Yes/No) markets with at least $100k volume, up to 4 per story, highest volume first.

## R4 News time per story, automatic

- The query is the story's top two rare tags as quoted phrases (hyphens become spaces), for example `"jensen huang"`.
- GDELT refuses a phrase under 4 characters ("The specified phrase is too short.", a 200 with plain text), such as `"faa"`. That phrase is left out of what is sent and is still required in the headline; if nothing is left to send, the story is dropped as "GDELT refused the query". A refusal is an answer, so it is not retried and not counted as GDELT being silent.
- **Day.** The first day in the window when GDELT DOC `mode=timelinevolraw` coverage reached 4× the median of the 7 days before it and at least 20 articles. The timeline is fetched from 7 days before the window, so a spike in the first days still has a baseline.
- **Hour.** The earliest article GDELT saw on that day or the day before (`mode=artlist&sort=dateasc&maxrecords=250`) whose headline contains every word of the query, case-insensitive. GDELT matches article bodies, so without this check a "marco rubio" spike returned an Nvidia headline. That article's title, domain and URL are the news item, and the same headline check applies to every news item.
- Every such spike is found, not just the first, with at least 3 days between spikes. Each market is measured against the first spike after it opened. The anchor rule (the earlier of that and a 30-point price move) and everything after it are as before.
- GDELT allows one request per 5 s. The script waits 6 s between calls and backs off 60 s, 120 s… on errors. Every response is cached in `.cache/month/`, so a rerun only fetches what is missing.
- A story whose GDELT calls still fail gets no news item, and coverage says "GDELT didn't answer", never "no coverage spike".

## R5 Fills, fresh wallets, baselines

As before: Data API `/v2/trades?condition=…&filter_type=CASH&filter_amount=500`, `/v2/activity?user=…&sort_direction=ASC&limit=1` for a wallet's first activity, CLOB `/prices-history` in 6-day chunks at fidelity 60. A fill counts at $500 or more; a wallet is fresh when its first activity was within 7 days before the fill; `beforeNews` is the fresh-wallet dollars in the 72 h before the anchor; the baselines are computed by the board from the hourly rows.

## R6 Privacy, enforced in code

- Addresses and raw API responses live only in `.cache/month/`, which is gitignored.
- Before writing, the script fails if any output string matches `/0x[0-9a-fA-F]{40}/` or contains a raw timestamp finer than the hour. It rounds every time it writes to the hour.
- Wallets get W1, W2… labels in order of first appearance.

## R7 Coverage, automatic

Every discovered story that was not shown is listed with why: "no market with $100k volume", "no coverage spike", "GDELT didn't answer", "GDELT refused the query", "no article with the query in its headline", "no fills of $500+".

## R8 The board reads all of this

- Any number of stories, 1 to 6. A story's short name comes from the data (`name`), with the old title-derived name as the fallback for older files.
- The rail says "Stories found by rule on <generated date>: events opened in the last 30 days, $250k+, grouped by shared tags", from the numbers in `rules.refresh`, with a "?" that shows the rules.
- The previous, hand-picked file is kept as `fixtures/omens/month.hand-picked.json`, unedited, and the board's tests run on it, so its findings stay checked: Nvidia's next-CEO market still shows 82 of 137 earlier windows and $25k toward YES and $26k toward NO. A refreshed file is tested for what must hold of any file (valid shape, 1 to 6 stories, no address, every assert passing).
- Whether a market from the old file is in a new one is up to the rules: the Nvidia "Next CEO" event is tagged pop-culture, so it is dropped, and its numbers live on in the hand-picked file only.

## R9 Run for real

`pnpm month:refresh --until 2026-12-04` is run once for real. If GDELT refuses after the backoff, the old fixture stays, the pipeline is committed, and the report says so.

## R10 A workflow

`.github/workflows/month-refresh.yml`, `workflow_dispatch` only (no schedule), runs the refresh and opens a pull request with the new fixture. It never pushes to main.

## Tests

Tests never touch the network. Small Gamma, GDELT and Data API responses are recorded under `scripts/month/__fixtures__/` with no addresses (wallets are W-labels or fake `0x000…` strings of the wrong length). Discovery, grouping, naming, spike detection, the headline check, the build of a market and the privacy guard are pure functions.

## R11 Without news times: `--no-news`

GDELT refused this machine and GitHub's runners all day on Dec 4 (HTTP 429). `pnpm month:refresh --no-news [--days 30] [--until …]` runs discovery, grouping, markets, fills and fresh wallets, never asks GDELT or the price history, and writes `fixtures/omens/trending.json`; month.json is not touched.

- Per story: id, name, title, events, volume, and its markets. Per market: question, url, opened, status, outcome, volume, $500+ fills in the window, new-wallet fills (count, dollars toward YES and toward NO) and the three largest new-wallet fills. The window is the last N days ending at --until, from the market's opening if later.
- `news: { measured: false, note: "GDELT didn't answer" }` says why there are no news times.
- The same privacy guard runs before writing. Wallets are T1, T2…, so they never collide with month.json's W labels; the parser refuses any other label.
- The board lists these stories under "Found by rule" in the rail, with the rule in one line, and opens a drawer per story (`#trend=<id>`) with its markets, where new money went, and why there is no before-the-news window. It shows no verdict, lean or record. A live assert, "Trending fills sum to their totals", checks the file.

## R12 Before the price moved, without GDELT

With no news times, a rule-found market is measured against the second half of the anchor rule, which needs only Polymarket prices: the first hour the price had moved 30+ points from where it stood 72 h earlier (toward the outcome when settled, either way when open). `--no-news` fetches hourly prices over the same window and stores per market `priceMove { at, from, to } | null`, `beforeMove` (new-wallet money and prices in the 72 h before it, from the same `buildRows`) and `baseline` (the same `baseline` function, kept as a summary). Hourly rows are not stored: for 22 markets they would take the file past 400 KB. The drawer says each move and its window in the hand-checked markets' words, with the same baseline sentence; a line at the top of the list counts the markets with a move and those whose money before it was unusual (`UNUSUAL_SHARE`).

A story's short name is the rare tag whose words all appear in its top title, the one with the most words; when two tie, or none fits, it is the title up to its first "by", "before" or "?", cut to 40 characters at a word.

## R13 A floor for "unusual"

"Unusual for this market" needs both a share of earlier windows beaten at or above `UNUSUAL_SHARE` (0.95) and a window total of at least `MIN_UNUSUAL_USD` ($10,000). Against an empty history any amount beats every earlier window, so below the floor the line says what happened instead: "That beat every earlier window, but it was only $3.1k, against a median of $0: too small to call unusual." ("most earlier windows" when the share is under 1). The word is worked out from the stored share and total, so a file written under the older rule reads the same. It applies to the hand-checked markets, the Found by rule drawers, the month summary clause and the Found by rule summary line, which counts these apart ("; 2 beat their history on under $10k").
