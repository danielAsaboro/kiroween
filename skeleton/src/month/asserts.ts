/**
 * The month board's asserts: claims the page makes about itself, recomputed from
 * the data and from what the page is actually showing.
 */
import { ADVICE } from '../grader/desk.js';
import { leanOf, ms, recomputeBefore, settledBy, storyRecord } from './lines.js';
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
      (b.pAt72hBefore === null || r.p72 === b.pAt72hBefore) &&
      (b.pAt1hBefore === null || r.p1 === b.pAt1hBefore)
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
    {
      label: 'No trading advice',
      pass: shown.texts.every((x) => !ADVICE.test(x)),
      count: shown.texts.length,
    },
  ];
}
