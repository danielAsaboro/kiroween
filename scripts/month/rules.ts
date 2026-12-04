/**
 * The rules of the refresh. Each constant here is also written into month.json
 * as a plain sentence (RULE_TEXT), so the board can show what it did.
 */

/** Polymarket Gamma tags for markets that sit on a calendar or a price grid, not in the news. */
export const NOT_NEWS_TAGS: readonly string[] = [
  'sports',
  'esports',
  'crypto-prices',
  'hit-price',
  'up-or-down',
  'crypto',
  'bitcoin',
  'ethereum',
  'weather',
  'temperature',
  'recurring',
  'daily',
  'weekly',
  'monthly',
  'mentions',
  'mention-markets',
  'tweet-markets',
  'gaming',
  'live-streams',
  'pop-culture',
  'elections',
  'fed-rates',
  'economy',
  'awards',
  'box-office',
  'music',
  'tv',
  'movies',
];

/** Tags too broad to say two events are about the same thing. */
export const GENERIC_TAGS: readonly string[] = [
  'politics',
  'geopolitics',
  'world',
  'business',
  'finance',
  'big-tech',
  'tech',
  'ai',
  'china',
  'trump',
  'us',
  'united-states',
  'middle-east',
  'europe',
  'russia',
  'israel',
  'iran',
  'parent-for-derivative',
  'hfc',
  'earn-4',
  'breaking-news',
  'stocks',
];

/** Days of events to look at, unless --days says otherwise. */
export const DEFAULT_DAYS = 30;
/** Most events fetched from Gamma, 100 a page. */
export const MAX_EVENTS = 2000;
export const PAGE_SIZE = 100;
/** An event needs this much volume to be a candidate. */
export const MIN_EVENT_USD = 250_000;
/** A market needs this much volume to be shown. */
export const MIN_MARKET_USD = 100_000;
/** A tag is rare when at most this many of the fetched events carry it. */
export const RARE_TAG_MAX_EVENTS = 25;
/** Stories kept, and markets kept per story. */
export const MAX_STORIES = 6;
export const MAX_MARKETS = 4;

/** A coverage spike: this many times the median of the days before it, and at least this many articles. */
export const SPIKE_FACTOR = 4;
export const SPIKE_MIN_ARTICLES = 20;
/** Days of coverage before a day that make its baseline. */
export const SPIKE_BASELINE_DAYS = 7;
/** Spikes are at least this many days apart. */
export const SPIKE_GAP_DAYS = 3;

/** GDELT refuses a phrase shorter than this many characters ("The specified phrase is too short."). */
export const GDELT_MIN_PHRASE = 4;

/** GDELT: one request per 5 s allowed; wait 6 s, and back off 60 s, 120 s… on errors. */
export const GDELT_GAP_MS = 6_000;
export const GDELT_BACKOFF_MS: readonly number[] = [
  60_000, 120_000, 240_000, 480_000, 960_000, 1_920_000,
];
export const OTHER_GAP_MS = 120;
export const OTHER_BACKOFF_MS: readonly number[] = [1_000, 3_000, 9_000, 27_000, 60_000];

/** A fill counts at this many dollars. */
export const FILL_MIN_USD = 500;
/** A wallet is fresh when its first activity was within this many days before the fill. */
export const FRESH_DAYS = 7;
/** The window before the news, in hours. */
export const WINDOW_HOURS = 72;
/** A price jump counts at this many points (as a fraction). */
export const MOVE_RULE = 0.3;
/** The series reaches this many days before the anchor and this many after. */
export const SERIES_DAYS_BEFORE = 14;
export const SERIES_DAYS_AFTER = 3;
/** The price history is fetched in chunks of this many days. */
export const PRICE_CHUNK_DAYS = 6;

const list = (xs: readonly string[]): string => xs.join(', ');

/** The rules as plain sentences, as they are written into month.json. */
export function ruleText(days: number): {
  fillMinUsd: number;
  freshDays: number;
  windowHours: number;
  anchor: string;
  freshTrades: string;
  candidates: string;
  notNews: string;
  stories: string;
  markets: string;
  news: string;
  privacy: string;
} {
  return {
    fillMinUsd: FILL_MIN_USD,
    freshDays: FRESH_DAYS,
    windowHours: WINDOW_HOURS,
    anchor:
      'earlier of GDELT first-seen and the first hour the price moved 30+ points (toward the outcome if settled)',
    freshTrades:
      'one row per $500+ fill by a fresh wallet; side is the direction of exposure (bought YES or sold NO = YES; bought NO or sold YES = NO), action and shares say what was actually done; wallet labels are arbitrary and stable across markets; times rounded to the hour, dollars to $10',
    candidates: `Candidates are Polymarket events opened in the last ${days.toString()} days (up to ${MAX_EVENTS.toLocaleString('en-US')} of them, biggest volume first) with at least $${(MIN_EVENT_USD / 1000).toString()}k volume.`,
    notNews: `Events tagged ${list(NOT_NEWS_TAGS)} are dropped. These are scheduled or price-ladder markets: they sit on a calendar or a price grid, so new money on them says nothing about an event in the news.`,
    stories: `Two events are one story when they share a rare tag: one carried by at most ${RARE_TAG_MAX_EVENTS.toString()} of the fetched events and not a generic one (${list(GENERIC_TAGS)}). Stories are the connected groups, ranked by total volume; the top ${MAX_STORIES.toString()} are examined. A story is named after its most common rare tag.`,
    markets: `Each story shows up to ${MAX_MARKETS.toString()} Yes/No markets of at least $${(MIN_MARKET_USD / 1000).toString()}k volume, biggest first.`,
    news: `A story's news times are found in GDELT coverage of its top two rare tags: a day is a spike when its article count is ${SPIKE_FACTOR.toString()} times the median of the ${SPIKE_BASELINE_DAYS.toString()} days before it and at least ${SPIKE_MIN_ARTICLES.toString()}, with at least ${SPIKE_GAP_DAYS.toString()} days between spikes. GDELT refuses a phrase under ${GDELT_MIN_PHRASE.toString()} characters, so such a tag is left out of the search and still has to be in the headline. The hour is the earliest article that day or the day before whose headline holds every word of the query. Each market is measured against the first spike after it opened.`,
    privacy:
      'Wallets are labelled W1, W2… in order of first appearance; no address is stored. Times are rounded to the hour and dollars to $10.',
  };
}
