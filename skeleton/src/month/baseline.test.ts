import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ADVICE } from '../grader/desk.js';
import { monthAsserts } from './asserts.js';
import {
  BASELINE_HOURS,
  MIN_UNUSUAL_USD,
  baselineText,
  verdictOf,
  UNUSUAL_SHARE,
  baseline,
  baselineLine,
  baselineSummary,
  windowProblems,
} from './baseline.js';
import { ms } from './lines.js';
import { parseMonth } from './parse.js';
import { BANNED } from './trades.js';
import type { MonthData, MonthMarket } from './types.js';

const text = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../../../fixtures/omens/month.hand-picked.json'),
  'utf8',
);
const data: MonthData = parseMonth(JSON.parse(text) as unknown);
const markets = data.stories.flatMap((s) => s.markets);
const market = (slug: string): MonthMarket =>
  markets.find((m) => m.slug.startsWith(slug)) as MonthMarket;
const HOUR = 3_600_000;

/** The same windows, worked out from the raw rows by a different route: sum every 72 rows. */
function recompute(m: MonthMarket): { end: number; total: number }[] {
  const start = ms(m.anchor?.at as string) - 72 * HOUR;
  const out: { end: number; total: number }[] = [];
  for (let i = 0; i + 72 <= m.hourly.length; i++) {
    const rows = m.hourly.slice(i, i + 72);
    const end = ms((rows[71] as { t: string }).t) + HOUR;
    if (end <= start)
      out.push({ end, total: rows.reduce((n, r) => n + r.freshYes + r.freshNo, 0) });
  }
  return out;
}

/**
 * A copy of the Nvidia market whose hourly series is `rows` hours long and ends exactly where the
 * before-the-news window starts, with row j worth `value(j)` and a window total of `window`.
 */
function series(rows: number, value: (j: number) => number, window: number): MonthMarket {
  const m = structuredClone(market('next-ceo-of-nvidia'));
  const start = ms(m.anchor?.at as string) - 72 * HOUR;
  const t0 = start - rows * HOUR;
  m.opened = new Date(t0 - 10 * HOUR).toISOString();
  m.hourly = Array.from({ length: rows }, (_, j) => ({
    t: new Date(t0 + j * HOUR).toISOString(),
    p: 0.5,
    freshYes: value(j),
    freshNo: 0,
  }));
  if (m.beforeNews !== null) {
    m.beforeNews.freshYes72h = window;
    m.beforeNews.freshNo72h = 0;
  }
  return m;
}

const withWindow = (m: MonthMarket, total: number): MonthMarket => {
  const c = structuredClone(m);
  if (c.beforeNews !== null) {
    c.beforeNews.freshYes72h = total;
    c.beforeNews.freshNo72h = 0;
  }
  return c;
};

describe('the baseline for the fixture', () => {
  it('compares Nvidia’s next-CEO market with 137 earlier windows, and finds it ordinary', () => {
    const m = market('next-ceo-of-nvidia');
    const want = recompute(m);
    const total = (m.beforeNews?.freshYes72h ?? 0) + (m.beforeNews?.freshNo72h ?? 0);
    const sorted = want.map((w) => w.total).sort((a, b) => a - b);
    expect(want).toHaveLength(137);
    expect(want.filter((w) => w.total < total)).toHaveLength(82);
    expect(sorted[68]).toBeCloseTo(42_626.98, 2);
    expect(Math.max(...sorted)).toBeCloseTo(78_780.73, 2);
    expect(baselineLine(m)).toBe(
      'That was more than in 82 of its 137 earlier 72-hour windows (median $43k; the busiest, $79k, ended Nov 18). Ordinary for this market.',
    );
    const x = baseline(m);
    expect(x.windows).toHaveLength(want.length);
    x.windows.forEach((w, i) => {
      expect(w.end).toBe(want[i]?.end);
      expect(w.total).toBeCloseTo(want[i]?.total ?? NaN, 2);
    });
    expect(x.median).toBeCloseTo(42_626.98, 2);
    expect(x.busiest?.end).toBe(ms('2026-11-18T21:00:00+00:00'));
    expect(x.verdict).toBe('ordinary');
  });
  it('says there was none in any earlier window, when there was none', () => {
    for (const slug of ['nvidias-market-cap', 'quantum-breaks-bitcoin']) {
      const m = market(slug);
      expect(recompute(m)).toHaveLength(193);
      expect(recompute(m).every((w) => w.total === 0)).toBe(true);
      expect(baselineLine(m)).toBe(
        'No new-wallet fills in any of its 193 earlier 72-hour windows either.',
      );
    }
  });
  it('says there is too little history when fewer than 72 earlier windows exist', () => {
    const slugs = [
      'faa-outage-attributed-to-hack',
      'faa-outage-attributed-to-iran',
      'faa-outage-attributed-to-a-f',
      'faa-outage-attributed-to-ai',
      'will-rsa-2048',
    ];
    for (const slug of slugs) {
      const m = market(slug);
      expect(recompute(m).length).toBeLessThan(72);
      expect(baselineLine(m)).toBe(
        'Too little history before the window to say whether that was unusual.',
      );
    }
  });
  it('has no line for a market with no before-the-news window', () => {
    expect(baselineLine(market('jensen-huang-out'))).toBeNull();
    const late = structuredClone(market('next-ceo-of-nvidia'));
    late.opened = late.anchor?.at as string;
    expect(baselineLine(late)).toBeNull();
  });
  it('never lets an earlier window reach into the before-the-news window', () => {
    for (const m of markets) {
      if (m.anchor === null) continue;
      const from = ms(m.anchor.at) - 72 * HOUR;
      for (const w of baseline(m).windows) {
        expect(w.end - w.start).toBe(BASELINE_HOURS * HOUR);
        expect(w.end).toBeLessThanOrEqual(from);
      }
    }
  });
  it('adds one clause to the month summary, from the lines', () => {
    expect(baselineSummary(data)).toBe(
      '1 market had enough history to compare, and it was ordinary.',
    );
  });
});

describe('the verdict word and its threshold', () => {
  it('is UNUSUAL_SHARE = 0.95: unusual starts exactly at it, on a series of 100 windows', () => {
    expect(UNUSUAL_SHARE).toBe(0.95);
    // Row j is worth j, so the 100 window totals are all different and increase with the window.
    // Row j is worth $100 × j, so every window total is well over the $10k floor.
    const m = series(171, (j) => 100 * j, 0);
    const totals = baseline(m).windows.map((w) => w.total);
    expect(totals).toHaveLength(100);
    const sorted = [...totals].sort((p, q) => p - q);
    // A total that beats exactly 95 of 100 windows (share 0.95) is unusual.
    const at = baseline(withWindow(m, (sorted[94] as number) + 1));
    expect([at.below, at.share, at.verdict]).toEqual([95, 0.95, 'unusual']);
    // One that beats exactly 94 (share 0.94) is ordinary. A tie does not count as beaten.
    const under = baseline(withWindow(m, sorted[94] as number));
    expect([under.below, under.share, under.verdict]).toEqual([94, 0.94, 'ordinary']);
  });
  it('flips at the same place on the real series: 131 of 137 is unusual, 130 of 137 is not', () => {
    const m = market('next-ceo-of-nvidia');
    const sorted = baseline(m)
      .windows.map((w) => w.total)
      .sort((p, q) => p - q);
    expect(sorted).toHaveLength(137);
    expect(131 / 137).toBeGreaterThanOrEqual(UNUSUAL_SHARE);
    expect(130 / 137).toBeLessThan(UNUSUAL_SHARE);
    const unusual = baseline(withWindow(m, (sorted[130] as number) + 0.01));
    expect([unusual.below, unusual.verdict]).toEqual([131, 'unusual']);
    const tie = sorted[130] as number;
    const ordinary = baseline(withWindow(m, tie));
    expect([ordinary.below, ordinary.verdict]).toEqual([
      sorted.filter((x) => x < tie).length,
      'ordinary',
    ]);
    expect(ordinary.below).toBeLessThan(131);
  });
});

describe('the floor for unusual', () => {
  it('is MIN_UNUSUAL_USD = 10,000, counted at the floor itself', () => {
    expect(MIN_UNUSUAL_USD).toBe(10_000);
    expect(verdictOf(1, 9_999)).toBe('small');
    expect(verdictOf(1, 10_000)).toBe('unusual');
  });
  it('needs the share and the floor together', () => {
    // share below, at and above 0.95, total below and at the floor.
    expect(verdictOf(0.94, 9_999)).toBe('ordinary');
    expect(verdictOf(0.94, 50_000)).toBe('ordinary');
    expect(verdictOf(0.95, 9_999)).toBe('small');
    expect(verdictOf(0.95, 10_000)).toBe('unusual');
    expect(verdictOf(1, 0.01)).toBe('small');
  });
  it('says "most earlier windows" when the share is under 1, and "every" when it is 1', () => {
    const at = (share: number, total: number) =>
      baselineText({
        state: 'compared',
        total,
        windows: 100,
        below: Math.round(share * 100),
        median: 120,
        busiest: { end: '2026-11-20T17:00:00+00:00', total: 4000 },
        share,
        verdict: verdictOf(share, total),
      });
    expect(at(0.97, 9_999)).toBe(
      'That beat most earlier windows, but it was only $10k, against a median of $120: too small to call unusual.',
    );
    expect(at(1, 2_500)).toBe(
      'That beat every earlier window, but it was only $2.5k, against a median of $120: too small to call unusual.',
    );
    expect(at(0.97, 10_000)).toMatch(/Unusual for this market\.$/);
    expect(at(0.5, 2_500)).toMatch(/Ordinary for this market\.$/);
  });
  it('leaves the hand-checked Nvidia market ordinary', () => {
    const m = market('next-ceo-of-nvidia');
    expect(baseline(m).verdict).toBe('ordinary');
    expect(baselineLine(m)).toMatch(/Ordinary for this market\.$/);
  });
  it('counts a small win apart in the month clause', () => {
    const d = structuredClone(data);
    const copy = structuredClone(d.stories[0]?.markets[0] as MonthMarket);
    copy.id = 'copy';
    copy.hourly = copy.hourly.map((h) => ({ ...h, freshYes: 0, freshNo: 0 }));
    if (copy.beforeNews !== null) {
      copy.beforeNews.freshYes72h = 900;
      copy.beforeNews.freshNo72h = 0;
    }
    d.stories[0]?.markets.push(copy);
    expect(baselineSummary(d)).toBe(
      '2 markets had enough history to compare: 1 ordinary and 1 too small to call unusual.',
    );
  });
});

describe('the other lines', () => {
  it('says what the earlier windows held when the window itself was empty', () => {
    const m = series(171, () => 10, 0);
    const end = ms(m.anchor?.at as string) - 72 * HOUR;
    const day = new Date(end).toUTCString().slice(5, 11).replace(/^0/, '');
    const [d, mon] = day.split(' ') as [string, string];
    expect(baselineLine(m)).toBe(
      `None in the window, where its 100 earlier 72-hour windows had a median of $720 (the busiest, $720, ended ${mon} ${d}).`,
    );
    expect(baseline(m).verdict).toBeNull();
  });
  it('names no busiest window when every earlier window was $0 and the window was not', () => {
    const m = series(171, () => 0, 12_000);
    expect(baselineLine(m)).toBe(
      'That was more than in 100 of its 100 earlier 72-hour windows (median $0). Unusual for this market.',
    );
  });
  it('calls a win under $10k too small to call unusual, with the real numbers', () => {
    expect(baselineLine(series(171, () => 0, 500))).toBe(
      'That beat every earlier window, but it was only $500, against a median of $0: too small to call unusual.',
    );
  });
  it('summarises several compared markets, and none', () => {
    const d = structuredClone(data);
    const copy = structuredClone(d.stories[0]?.markets[0] as MonthMarket);
    copy.id = 'copy';
    d.stories[0]?.markets.push(copy);
    expect(baselineSummary(d)).toBe('2 markets had enough history to compare: 2 ordinary.');
    if (copy.beforeNews !== null) copy.beforeNews.freshYes72h = 500_000;
    expect(baselineSummary(d)).toBe(
      '2 markets had enough history to compare: 1 ordinary and 1 unusual.',
    );
    const none = structuredClone(data);
    for (const m of none.stories.flatMap((s) => s.markets)) m.hourly = m.hourly.slice(0, 10);
    expect(baselineSummary(none)).toBeNull();
  });
  it('uses no advice word and none of the six banned words', () => {
    const lines = [...markets.map((m) => baselineLine(m) ?? ''), baselineSummary(data) ?? ''];
    for (const l of lines) {
      expect(ADVICE.test(l), l).toBe(false);
      expect(BANNED.test(l), l).toBe(false);
    }
  });
});

describe('Baseline excludes the window', () => {
  const find = (d: MonthData): { pass: boolean; count: number } | undefined =>
    monthAsserts(d, Infinity, { news: [], settledShown: [], texts: [] }).find(
      (x) => x.label === 'Baseline excludes the window',
    );
  it('passes on the fixture and counts the markets it checked', () => {
    expect(find(data)).toMatchObject({ pass: true, count: 3 });
  });
  it('still passes when an hour is missing from the series, because no window spans the gap', () => {
    const gap = structuredClone(data);
    const gm = gap.stories[0]?.markets[0] as MonthMarket;
    gm.hourly.splice(100, 1);
    expect(baseline(gm).windows.every((w) => w.end - w.start === 72 * HOUR)).toBe(true);
    expect(find(gap)?.pass).toBe(true);
  });
  it('names a window that reaches into the window, has the wrong length or the wrong total', () => {
    const m = market('next-ceo-of-nvidia');
    const good = baseline(m).windows;
    expect(windowProblems(m, good)).toEqual([]);
    const from = ms(m.anchor?.at as string) - 72 * HOUR;
    const last = good[good.length - 1] as { start: number; end: number; total: number };
    // Slid one hour later, the last window now ends inside the window it is compared with.
    const slid = { ...last, start: last.start + HOUR, end: last.end + HOUR };
    expect(slid.end).toBeGreaterThan(from);
    expect(windowProblems(m, [slid]).join(' ')).toMatch(/overlaps/);
    // A total that is not its rows added up.
    expect(windowProblems(m, [{ ...last, total: last.total + 1 }]).join(' ')).toMatch(
      /total differs/,
    );
    // A window with fewer than 72 rows behind it.
    expect(
      windowProblems(m, [
        { ...last, start: last.start - 10 * HOUR, end: last.end - 100 * HOUR },
      ]).join(' '),
    ).toMatch(/rows/);
  });
});
