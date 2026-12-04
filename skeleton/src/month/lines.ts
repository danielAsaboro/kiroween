/**
 * The month board in words. Pure functions over month.json: every number comes
 * from the file and every sentence is built from it. Times are milliseconds.
 */
import { baselineSummary } from './baseline.js';
import type { BeforeNews, MonthData, MonthMarket, MonthStory, NewsItem } from './types.js';

/** New money leans YES (or NO) when that side is at least this share of it. */
export const LEAN_SHARE = 0.6;
/** A tell needs this many settled markets before it gets a weight (the preregistered floor). */
export const GRADING_FLOOR = 30;

/** A time from month.json as milliseconds. Handles "2026-11-23 21:20:37.73+00" as well as ISO. */
export function ms(iso: string): number {
  const t = iso.replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00');
  return Date.parse(t);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const two = (n: number): string => n.toString().padStart(2, '0');

/** "Nov 23" for a time. */
export function dayLabel(t: number): string {
  const d = new Date(t);
  return `${MONTHS[d.getUTCMonth()] ?? ''} ${d.getUTCDate().toString()}`;
}

/** "14:00" for a time, in UTC. */
export const clock = (t: number): string => {
  const d = new Date(t);
  return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`;
};

/** "$44k", "$4.3k", "$850", "$0". */
export function fmtUsd(x: number): string {
  if (x >= 9500) return `$${Math.round(x / 1000).toString()}k`;
  if (x >= 1000) return `$${(x / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return `$${Math.round(x).toString()}`;
}

/** A price as a percentage: "18%", or "2.1%" under 5 %. */
export function fmtP(p: number): string {
  return p < 0.05 ? `${(p * 100).toFixed(1)}%` : `${Math.round(p * 100).toString()}%`;
}

/** The news item a market is measured against. */
export function newsOf(story: MonthStory, market: MonthMarket): NewsItem | undefined {
  return market.news === null ? undefined : story.news.find((n) => n.id === market.news);
}

/** When the market's news is first seen: the item's first-seen time, or null. */
export function seenAt(story: MonthStory, market: MonthMarket): number | null {
  const fs = newsOf(story, market)?.firstSeen;
  return fs === null || fs === undefined ? null : ms(fs);
}

export type Lean = 'YES' | 'NO' | 'split' | 'none';

/** Which way new money leaned: YES or NO at LEAN_SHARE or more of it, split between, none when there was none. */
export function leanOf(b: Pick<BeforeNews, 'freshYes72h' | 'freshNo72h'>): Lean {
  const total = b.freshYes72h + b.freshNo72h;
  if (total <= 0) return 'none';
  if (b.freshYes72h / total >= LEAN_SHARE) return 'YES';
  if (b.freshNo72h / total >= LEAN_SHARE) return 'NO';
  return 'split';
}

/** What the window is measured from, in words. */
const refOf = (m: MonthMarket): string =>
  m.anchor?.kind === 'price' ? 'the price jump' : 'the first report';

/**
 * What new wallets did before the news, for one market.
 *
 *  - measured over the 72 h before the anchor, with the price at both ends
 *  - a market opened after the news says it can't show early bets
 *  - a market open for fewer than 72 h says for how long, and gives the dollars for those hours
 */
/** "new-wallet fills moved $25k toward YES and $26k toward NO": the money in a window, in the board's words. */
export const movedMoney = (b: Pick<BeforeNews, 'freshYes72h' | 'freshNo72h'>): string =>
  `new-wallet fills moved ${fmtUsd(b.freshYes72h)} toward YES and ${fmtUsd(b.freshNo72h)} toward NO`;

export function beforeNewsLine(market: MonthMarket, story: MonthStory): string {
  const news = newsOf(story, market);
  if (market.news === null || news === undefined) {
    return "This market isn't measured against a news item.";
  }
  const a = market.anchor;
  const b = market.beforeNews;
  if (a === null && news.firstSeen === null) {
    return 'GDELT has no first-seen time for this news, so there is no before-the-news line.';
  }
  const ref = refOf(market);
  if (a !== null && ms(market.opened) >= ms(a.at)) {
    return `This market opened after ${ref}, so it can't show early bets.`;
  }
  if (b === null) return 'There is no before-the-news reading for this market.';
  const money = movedMoney(b);
  const windowHours = 72;
  if (b.marketOpenHoursBefore < windowHours) {
    return `This market opened ${b.marketOpenHoursBefore.toString()} h before ${ref}. In those hours ${money}.`;
  }
  const price =
    b.pAt72hBefore !== null && b.pAt1hBefore !== null
      ? ` The price went from ${fmtP(b.pAt72hBefore)} to ${fmtP(b.pAt1hBefore)}.`
      : b.pAt1hBefore !== null
        ? ` The price was ${fmtP(b.pAt1hBefore)} an hour before.`
        : '';
  return `In the ${windowHours.toString()} h before ${ref}, ${money}.${price}`;
}

/** "14:00 UTC", or "Nov 23, 14:00 UTC" when it is not the day of `than`. */
function when(t: number, than: number, utc: boolean): string {
  const same = dayLabel(t) === dayLabel(than);
  return `${same ? '' : `${dayLabel(t)}, `}${clock(t)}${utc ? ' UTC' : ''}`;
}

/**
 * When the price moved before the press, say so: "The market moved before the
 * press: the price jumped at 14:00 UTC, GDELT first saw the news at 21:30."
 * Null when the anchor is GDELT's own time.
 */
export function movedFirstLine(market: MonthMarket): string | null {
  const a = market.anchor;
  if (a === null || a.kind !== 'price' || a.gdeltAt === null) return null;
  const jump = ms(a.at);
  const press = ms(a.gdeltAt);
  return `The market moved before the press: the price jumped at ${when(jump, press, true)}, GDELT first saw the news at ${when(press, jump, false)}.`;
}

/** Has this market settled by time `t`? */
export const settledBy = (m: MonthMarket, t: number): boolean =>
  m.status === 'settled' && m.settledAt !== null && ms(m.settledAt) <= t;

/** The plain verdict on a market, as of `t` (the end of time by default). */
export function marketVerdict(market: MonthMarket, t: number = Infinity): string {
  if (!settledBy(market, t)) return 'Still open.';
  const b = market.beforeNews;
  const settled = ` It settled ${market.outcome ?? '—'}.`;
  if (b === null) return `There is no before-the-news reading.${settled}`;
  const lean = leanOf(b);
  if (lean === 'none') return `No new-wallet fills before the news.${settled}`;
  if (lean === 'split') {
    return `New-wallet fills were split (${fmtUsd(b.freshYes72h)} toward YES, ${fmtUsd(b.freshNo72h)} toward NO).${settled}`;
  }
  return `New-wallet fills leaned ${lean}.${settled}`;
}

/**
 * The verdict a page may show at time `t`: nothing about the news before it is
 * first seen, nothing about the outcome before the market settles.
 */
export function verdictAt(market: MonthMarket, story: MonthStory, t: number): string {
  if (!settledBy(market, t)) return 'Still open.';
  const seen = seenAt(story, market);
  if (seen !== null && seen > t) return `It settled ${market.outcome ?? '—'}.`;
  return marketVerdict(market, t);
}

export interface StoryRecord {
  /** Settled markets with a lean that matched the outcome, and all of those with a lean. */
  k: number;
  n: number;
  split: number;
  none: number;
  /** Settled markets of all kinds. */
  settled: number;
  /** How many separate news items the scored markets are measured against. */
  tests: number;
  /** The sentences, in order. */
  lines: string[];
  /** The state: always Collecting while there are fewer settled markets than the floor. */
  state: 'Collecting';
}

const plural = (n: number, one: string, many: string): string =>
  `${n.toString()} ${n === 1 ? one : many}`;

/**
 * The story's record, honestly scored. n counts only markets with a lean; the
 * split and the empty ones are counted apart. Markets measured against one news
 * item are one test. Never graded here: too few settled markets.
 */
export function storyRecord(story: MonthStory, t: number = Infinity): StoryRecord {
  const settledMarkets = story.markets.filter((m) => settledBy(m, t));
  let k = 0;
  let n = 0;
  let split = 0;
  let none = 0;
  const newsIds = new Set<string>();
  for (const m of settledMarkets) {
    if (m.beforeNews === null) continue;
    const lean = leanOf(m.beforeNews);
    if (lean === 'split') split++;
    else if (lean === 'none') none++;
    else {
      n++;
      if (lean === m.outcome) k++;
      newsIds.add(m.news ?? m.id);
    }
  }
  const lines: string[] = [];
  if (settledMarkets.length === 0) {
    lines.push('No market in this story has settled.');
  } else if (n === 0) {
    lines.push('No settled market has a lean to score.');
  } else {
    lines.push(
      `New-wallet fills leaned the right way on ${k.toString()} of ${plural(n, 'settled market', 'settled markets')} this month.`,
    );
  }
  const apart = [
    split > 0 ? `${split.toString()} split` : '',
    none > 0 ? `${none.toString()} with no new-wallet fills` : '',
  ].filter((x) => x !== '');
  if (settledMarkets.length > 0 && apart.length > 0)
    lines.push(`Not counted: ${apart.join(', ')}.`);
  if (n > 1 && newsIds.size < n) {
    lines.push(
      `They share ${plural(newsIds.size, 'news item', 'news items')}, so this is ${plural(newsIds.size, 'test', 'tests')}, not ${n.toString()}.`,
    );
  }
  lines.push(
    `Too few to grade. An omen needs ${GRADING_FLOOR.toString()} settled markets before it gets a weight.`,
  );
  return {
    k,
    n,
    split,
    none,
    settled: settledMarkets.length,
    tests: newsIds.size,
    lines,
    state: 'Collecting',
  };
}

/**
 * The chart's x-domain: the range of the hourly rows across the story's
 * markets. A settlement or a news item outside it is not drawn on the axis.
 */
export function storySpan(story: MonthStory): { start: number; end: number } {
  let start = Infinity;
  let end = -Infinity;
  for (const m of story.markets) {
    for (const h of m.hourly) {
      const t = ms(h.t);
      if (t < start) start = t;
      if (t > end) end = t;
    }
  }
  return { start, end };
}

/**
 * Markets that settle after the hourly data ends, as the note for the chart's
 * right edge: "Settled Dec 1 →" (one per day, with how many when more than one).
 */
export function settledAfterData(story: MonthStory): string[] {
  const { end } = storySpan(story);
  const days = new Map<number, number>();
  for (const m of story.markets) {
    if (m.status !== 'settled' || m.settledAt === null || ms(m.settledAt) <= end) continue;
    const midnight = Math.floor(ms(m.settledAt) / 86_400_000) * 86_400_000;
    days.set(midnight, (days.get(midnight) ?? 0) + 1);
  }
  return [...days]
    .sort((a1, b1) => a1[0] - b1[0])
    .map(([day, n]) => `Settled ${dayLabel(day)} →${n > 1 ? ` (${n.toString()} markets)` : ''}`);
}

/** How many markets moved before the press (the price set the anchor), over every story. */
export const movedBeforePress = (data: MonthData): number =>
  data.stories.flatMap((s) => s.markets).filter((m) => m.anchor?.kind === 'price').length;

/** Markets that had no new money at all in the window before the news. */
export const withoutNewMoney = (data: MonthData): number =>
  data.stories
    .flatMap((s) => s.markets)
    .filter((m) => m.beforeNews !== null && m.beforeNews.freshYes72h + m.beforeNews.freshNo72h <= 0)
    .length;

/**
 * One line for the top of the board, from every story's record:
 * "This month: new-wallet fills leaned the right way on 4 of 4 settled markets,
 * all from one story. 1 market moved before the press. 3 markets had no
 * new-wallet fills before the news."
 */
export function monthSummary(data: MonthData): string {
  let k = 0;
  let n = 0;
  let stories = 0;
  for (const s of data.stories) {
    const r = storyRecord(s);
    k += r.k;
    n += r.n;
    if (r.n > 0) stories++;
  }
  const where = stories === 1 ? 'all from one story' : `from ${stories.toString()} stories`;
  const lean =
    n === 0
      ? 'no settled market has a lean to score yet'
      : `new-wallet fills leaned the right way on ${k.toString()} of ${plural(n, 'settled market', 'settled markets')}, ${where}`;
  const moved = movedBeforePress(data);
  const empty = withoutNewMoney(data);
  const parts = [
    `This month: ${lean}.`,
    moved === 0
      ? 'No market moved before the press.'
      : `${plural(moved, 'market', 'markets')} moved before the press.`,
  ];
  if (empty > 0)
    parts.push(`${plural(empty, 'market', 'markets')} had no new-wallet fills before the news.`);
  const compared = baselineSummary(data);
  if (compared !== null) parts.push(compared);
  return parts.join(' ');
}

/**
 * A short name from a story title: "Nvidia's CEO and the alleged spy" is
 * "Nvidia's CEO", "The FAA outage: hack, Iran or AI?" is "the FAA outage" (after
 * the first), "\"RSA-2048 is cracked\"" is "RSA-2048".
 */
export function shortTitle(title: string, first = true): string {
  const plain = title.replace(/^["“]|["”]$/g, '').trim();
  const cut = plain.split(/ and |: | is /)[0] ?? plain;
  return first || !/^The /.test(cut) ? cut : `the ${cut.slice(4)}`;
}

/**
 * A story's name for a rail, a table cell or a caption, in one style. A
 * refreshed file carries the name the rule found; an older one gets one from the
 * title (title-like, with no leading "the").
 */
export function storyName(story: { title: string; name?: string }): string {
  return story.name !== undefined && story.name !== ''
    ? story.name
    : shortTitle(story.title, true).replace(/^The /, '');
}

/**
 * The line above the stories when they were found by rule: "Stories found by
 * rule on Dec 4: events opened in the last 30 days, $250k+, grouped by shared
 * tags". Null for a file that was picked by hand.
 */
export function foundLine(data: MonthData): string | null {
  const r = data.rules.refresh;
  if (r === undefined) return null;
  return `Stories found by rule on ${dayLabel(ms(data.generated))}: events opened in the last ${r.days.toString()} days, ${fmtUsd(r.minEventUsd)}+, grouped by shared tags`;
}

/** The rules a refreshed file carries, as plain sentences, in the order they apply. */
export function ruleLines(data: MonthData): string[] {
  const r = data.rules;
  return [r.candidates, r.notNews, r.stories, r.markets, r.news, r.freshTrades, r.privacy].filter(
    (x): x is string => typeof x === 'string' && x !== '',
  );
}

/**
 * What the card says about fills. The market's own count only covers fills of
 * $500 or more inside the weeks the chart shows, so the line says so.
 */
export function fillsLine(market: MonthMarket): string {
  if (market.fills === 0) return 'No fills of $500+ in these weeks';
  const own = market.freshTrades.length;
  const all = `${market.fills.toLocaleString('en-US')} ${market.fills === 1 ? 'fill' : 'fills'} of $500+ in these weeks`;
  return `${all} · ${own === 0 ? 'none' : own.toLocaleString('en-US')} from new wallets`;
}

/** "This month: Nvidia's CEO, the FAA outage, RSA-2048" for the landing page. */
export function landingLink(data: MonthData): string {
  const names = data.stories.map(storyName);
  const more = names.length - 3;
  return `This month: ${names.slice(0, 3).join(', ')}${more > 0 ? `, and ${more.toString()} more` : ''}`;
}

/** The coverage note: "Not covered: CIA, North Korea." and why. */
export function coverageLines(data: MonthData): { missing: string; why: string } | null {
  const c = data.coverage;
  if (c.missing.length === 0) return null;
  return { missing: `Not covered: ${c.missing.join(', ')}.`, why: c.why };
}

/**
 * The new-wallet dollars over the 72 h before `anchor.at` (rows from the start of
 * the window up to, not including, the anchor) and the price at each end (the
 * latest hourly row at or before it), recomputed from the hourly rows.
 */
export function recomputeBefore(
  market: MonthMarket,
  windowHours: number,
): { yes: number; no: number; p72: number | null; p1: number | null } | null {
  const a = market.anchor;
  if (a === null) return null;
  const at = ms(a.at);
  const from = at - windowHours * 3_600_000;
  let yes = 0;
  let no = 0;
  // The price "at" a time is the latest hourly row at or before it.
  const asOf = (time: number): number | null => {
    let found: number | null = null;
    let at2 = -Infinity;
    for (const h of market.hourly) {
      const t = ms(h.t);
      if (t <= time && t >= at2) {
        at2 = t;
        found = h.p;
      }
    }
    return found;
  };
  for (const h of market.hourly) {
    const t = ms(h.t);
    if (t >= from && t < at) {
      yes += h.freshYes;
      no += h.freshNo;
    }
  }
  const p72 = asOf(from);
  const p1 = asOf(at - 3_600_000);
  return { yes, no, p72, p1 };
}
