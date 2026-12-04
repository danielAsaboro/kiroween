/**
 * The month board's asserts: claims the page makes about itself, recomputed from
 * the data and from what the page is actually showing.
 */
import { baseline, windowProblems } from './baseline.js';
import { ADVICE } from '../grader/desk.js';
import { leanOf, ms, recomputeBefore, settledBy, storyRecord } from './lines.js';
import { BANNED } from './trades.js';
import type { MonthData } from './types.js';

export interface MonthAssert {
  label: string;
  pass: boolean;
  count: number;
}

/** What the page is showing at time `t`. */
export interface MonthShown {
  /** Ids of the news items the page has drawn (`story:news`). */
  news: string[];
  /** Ids of the markets whose page text says how they settled. */
  settledShown: string[];
  /** Every sentence on the page. */
  texts: string[];
}

const cents = (a: number, b: number): boolean => Math.abs(a - b) < 0.01;

export function monthAsserts(data: MonthData, t: number, shown: MonthShown): MonthAssert[] {
  const all = data.stories.flatMap((s) => s.markets.map((m) => ({ s, m })));
  const newsAt = new Map<string, number | null>();
  for (const s of data.stories) {
    for (const n of s.news)
      newsAt.set(`${s.id}:${n.id}`, n.firstSeen === null ? null : ms(n.firstSeen));
  }

  // Money and prices before the news, recomputed from the hourly rows.
  const withBefore = all.filter(({ m }) => m.beforeNews !== null && m.anchor !== null);
  const beforeOk = withBefore.every(({ m }) => {
    const b = m.beforeNews;
    const r = recomputeBefore(m, data.rules.windowHours);
    return (
      b !== null &&
      r !== null &&
      cents(r.yes, b.freshYes72h) &&
      cents(r.no, b.freshNo72h) &&
      r.p72 === b.pAt72hBefore &&
      r.p1 === b.pAt1hBefore
    );
  });

  // The record, counted again market by market, with the lean worked out a second way.
  const plainLean = (yes: number, no: number): string => {
    const total = yes + no;
    if (total <= 0) return 'none';
    if (yes / total >= 0.6) return 'YES';
    return no / total >= 0.6 ? 'NO' : 'split';
  };
  let recordOk = true;
  let recordCount = 0;
  for (const s of data.stories) {
    let k = 0;
    let n = 0;
    for (const m of s.markets) {
      const b = m.beforeNews;
      if (b === null) continue;
      const lean = plainLean(b.freshYes72h, b.freshNo72h);
      if (lean !== leanOf(b)) recordOk = false;
      if (!settledBy(m, Infinity) || (lean !== 'YES' && lean !== 'NO')) continue;
      n++;
      recordCount++;
      if (lean === m.outcome) k++;
    }
    const r = storyRecord(s);
    if (r.k !== k || r.n !== n) recordOk = false;
  }

  // The trades behind the totals: those inside the window add up to the market's dollars, within
  // rounding ($10 a fill), and each fill's window flag agrees with its time.
  const withTrades = all.filter(({ m }) => m.beforeNews !== null && m.anchor !== null);
  const tradesOk = withTrades.every(({ m }) => {
    const b = m.beforeNews;
    const a = m.anchor;
    if (b === null || a === null) return true;
    const inWindow = m.freshTrades.filter((x) => x.beforeNews);
    const yes = inWindow.filter((x) => x.side === 'YES').reduce((n, x) => n + x.usd, 0);
    const no = inWindow.filter((x) => x.side === 'NO').reduce((n, x) => n + x.usd, 0);
    const slack = 10 * inWindow.length;
    const at = ms(a.at);
    const flagsOk = m.freshTrades.every((x) => {
      const t = ms(x.t);
      // The side follows from what was done, and the flag from the time.
      const sideOk = (x.action === 'bought') === (x.shares === x.side);
      return sideOk && x.beforeNews === (t >= at - data.rules.windowHours * 3_600_000 && t < at);
    });
    return (
      flagsOk && Math.abs(yes - b.freshYes72h) <= slack && Math.abs(no - b.freshNo72h) <= slack
    );
  });

  // The baseline: every earlier window ends before the before-the-news window starts, and each
  // one's total is its own 72 hourly rows summed again.
  const withBaseline = all.filter(({ m }) => baseline(m).windows.length > 0);
  const baselineOk = withBaseline.every(
    ({ m }) => windowProblems(m, baseline(m).windows, data.rules.windowHours).length === 0,
  );

  return [
    {
      label: 'No news before its first-seen time',
      pass: shown.news.every((id) => {
        const at = newsAt.get(id);
        return at !== undefined && at !== null && at <= t;
      }),
      count: shown.news.length,
    },
    {
      label: 'No outcome before the market settles',
      pass: shown.settledShown.every((id) => {
        const m = all.find((x) => x.m.id === id)?.m;
        return m !== undefined && settledBy(m, t);
      }),
      count: shown.settledShown.length,
    },
    {
      label: 'Before-the-news money recomputed from hourly rows',
      pass: beforeOk,
      count: withBefore.length,
    },
    { label: 'Record recomputed from the markets', pass: recordOk, count: recordCount },
    { label: 'Trades sum to the totals', pass: tradesOk, count: withTrades.length },
    { label: 'Baseline excludes the window', pass: baselineOk, count: withBaseline.length },
    {
      label: 'No trading advice',
      pass: shown.texts.every((x) => !ADVICE.test(x) && !BANNED.test(x)),
      count: shown.texts.length,
    },
  ];
}
