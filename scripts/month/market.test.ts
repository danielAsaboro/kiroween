import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { recomputeBefore } from '../../skeleton/src/month/lines.js';
import type { MonthMarket } from '../../skeleton/src/month/types.js';
import { fillOf } from './build.js';
import {
  type Fill,
  HOUR,
  bigMove,
  buildRows,
  chooseAnchor,
  firstPriceMove,
  floorHour,
  iso,
  priceRows,
  seriesWindow,
  sideOf,
} from './market.js';

const here = dirname(fileURLToPath(import.meta.url));
const load = (name: string): unknown =>
  JSON.parse(readFileSync(join(here, '__fixtures__', name), 'utf8')) as unknown;
const at = (s: string): number => Date.parse(s);
const sec = (s: string): number => at(s) / 1000;

describe('side', () => {
  it('is the direction of exposure: buying YES or selling NO is YES, buying NO or selling YES is NO', () => {
    expect(sideOf({ side: 'BUY', outcomeIndex: 0 })).toBe('YES');
    expect(sideOf({ side: 'SELL', outcomeIndex: 1 })).toBe('YES');
    expect(sideOf({ side: 'BUY', outcomeIndex: 1 })).toBe('NO');
    expect(sideOf({ side: 'SELL', outcomeIndex: 0 })).toBe('NO');
  });
});

describe('time', () => {
  it('floors to the hour and writes the form month.json uses', () => {
    expect(floorHour(at('2026-11-23T21:59:59Z'))).toBe(at('2026-11-23T21:00:00Z'));
    expect(iso(at('2026-11-23T21:59:59Z'))).toBe('2026-11-23T21:00:00+00:00');
  });
});

describe('priceRows', () => {
  const pts = [
    { t: sec('2026-11-12T00:00:22Z'), p: 0.135 },
    { t: sec('2026-11-12T01:00:18Z'), p: 0.145 },
    { t: sec('2026-11-12T03:00:20Z'), p: 0.125 },
  ];
  it('gives each hour the latest sample before the hour ends, carried forward, and null before the first', () => {
    const rows = priceRows(pts, at('2026-11-11T22:00:00Z'), at('2026-11-12T04:00:00Z'));
    expect(rows.map((r) => r.p)).toEqual([null, null, 0.135, 0.145, 0.145, 0.125, 0.125]);
  });
  it('lets samples from before the first hour set the price it opens at', () => {
    const rows = priceRows(pts, at('2026-11-12T01:00:00Z'), at('2026-11-12T01:00:00Z'));
    expect(rows[0]?.p).toBe(0.145);
  });
});

describe('firstPriceMove', () => {
  const rows = (ps: Array<number | null>): Array<{ hour: number; p: number | null }> =>
    ps.map((p, i) => ({ hour: i * HOUR, p }));
  it('is the first hour that is 30 points or more from the hour before', () => {
    expect(firstPriceMove(rows([0.1, 0.2, 0.55, 0.9]), null)).toBe(2 * HOUR);
    expect(firstPriceMove(rows([0.1, 0.399]), null)).toBeNull();
    expect(firstPriceMove(rows([0.1, 0.4]), null)).toBe(HOUR);
  });
  it('goes either way while the market is open, and toward the outcome once it has settled', () => {
    const drop = rows([0.8, 0.4, 0.45, 0.9]);
    expect(firstPriceMove(drop, null)).toBe(HOUR);
    expect(firstPriceMove(drop, 'NO')).toBe(HOUR);
    expect(firstPriceMove(drop, 'YES')).toBe(3 * HOUR);
  });
  it('does not count a move from or to an hour with no price', () => {
    expect(firstPriceMove(rows([null, 0.9]), null)).toBeNull();
  });
});

describe('bigMove', () => {
  const H = HOUR;
  /** 100 hours at `a`, then `b` from hour 100 on. */
  const series = (a: number, b: number, n = 200): Array<{ hour: number; p: number | null }> =>
    Array.from({ length: n }, (_, i) => ({ hour: i * H, p: i < 100 ? a : b }));
  it('is the first hour the price is 30 points from where it stood 72 h earlier', () => {
    expect(bigMove(series(0.2, 0.5), null)).toEqual({ at: 100 * H, from: 0.2, to: 0.5 });
    expect(bigMove(series(0.2, 0.499), null)).toBeNull();
  });
  it('counts a slow climb once 72 hours of it add up to 30 points', () => {
    // Half a point an hour: 72 hours of it is 36 points, so hour 72 is the first with 30 points behind it.
    const climb = Array.from({ length: 200 }, (_, i) => ({
      hour: i * H,
      p: Math.min(1, 0.005 * i),
    }));
    const m = bigMove(climb, null);
    expect(m?.at).toBe(72 * H);
    expect(
      bigMove(
        Array.from({ length: 200 }, (_, i) => ({ hour: i * H, p: 0.004 * i })),
        null,
      )?.at,
    ).toBe(
      // 0.4 a point an hour: 72 hours is 28.8 points, never 30.
      undefined,
    );
    expect((m?.to ?? 0) - (m?.from ?? 0)).toBeGreaterThanOrEqual(0.3 - 1e-9);
  });
  it('goes either way for an open market, and toward the outcome for a settled one', () => {
    const drop = series(0.8, 0.4);
    expect(bigMove(drop, null)?.at).toBe(100 * H);
    expect(bigMove(drop, 'NO')?.at).toBe(100 * H);
    expect(bigMove(drop, 'YES')).toBeNull();
    expect(bigMove(series(0.2, 0.6), 'NO')).toBeNull();
  });
  it('needs a price 72 hours earlier, and skips hours with none', () => {
    const short = series(0.2, 0.9, 150).map((r) => (r.hour < 50 * H ? { ...r, p: null } : r));
    expect(bigMove(short, null)?.at).toBe(122 * H);
    expect(bigMove([], null)).toBeNull();
  });
});

describe('chooseAnchor', () => {
  const news = at('2026-11-23T21:00:00Z');
  it('is the news hour when the price had not moved yet, and the move when it came first', () => {
    expect(chooseAnchor(news, null)).toEqual({
      at: '2026-11-23T21:00:00+00:00',
      kind: 'gdelt',
      gdeltAt: '2026-11-23T21:00:00+00:00',
      moveRule: 0.3,
    });
    expect(chooseAnchor(news, at('2026-11-23T14:00:00Z'))).toEqual({
      at: '2026-11-23T14:00:00+00:00',
      kind: 'price',
      gdeltAt: '2026-11-23T21:00:00+00:00',
      moveRule: 0.3,
    });
    expect(chooseAnchor(news, at('2026-11-23T22:00:00Z'))?.kind).toBe('gdelt');
    expect(chooseAnchor(news, news)?.kind).toBe('gdelt');
  });
  it('is nothing when there is no news to measure against', () => {
    expect(chooseAnchor(null, at('2026-11-23T14:00:00Z'))).toBeNull();
  });
});

describe('seriesWindow', () => {
  const asOf = at('2026-12-04T06:56:11Z');
  it('runs from 14 days before the anchor to 3 days after, when the market is older and still open', () => {
    const w = seriesWindow({
      opened: at('2026-04-08T17:01:13Z'),
      settled: null,
      asOf,
      anchor: at('2026-11-30T21:00:00Z'),
    });
    expect([iso(w.start), iso(w.end)]).toEqual([
      '2026-11-16T21:00:00+00:00',
      '2026-12-03T21:00:00+00:00',
    ]);
    expect((w.end - w.start) / HOUR + 1).toBe(409);
  });
  it('starts at the opening hour when the market is younger, and ends at the settling hour when that is first', () => {
    const w = seriesWindow({
      opened: at('2026-11-11T22:57:17Z'),
      settled: at('2026-11-23T21:20:37Z'),
      asOf,
      anchor: at('2026-11-23T14:00:00Z'),
    });
    expect([iso(w.start), iso(w.end)]).toEqual([
      '2026-11-11T22:00:00+00:00',
      '2026-11-23T21:00:00+00:00',
    ]);
    expect((w.end - w.start) / HOUR + 1).toBe(288);
  });
  it('ends at the hour of now when that comes before 3 days after the anchor', () => {
    const w = seriesWindow({
      opened: at('2026-11-30T03:23:11Z'),
      settled: null,
      asOf,
      anchor: at('2026-12-02T21:00:00Z'),
    });
    expect(iso(w.end)).toBe('2026-12-04T06:00:00+00:00');
  });
  it('runs from opening to now when there is no anchor', () => {
    const w = seriesWindow({
      opened: at('2026-11-23T15:02:26Z'),
      settled: null,
      asOf,
      anchor: null,
    });
    expect([iso(w.start), iso(w.end)]).toEqual([
      '2026-11-23T15:00:00+00:00',
      '2026-12-04T06:00:00+00:00',
    ]);
    expect((w.end - w.start) / HOUR + 1).toBe(256);
  });
});

describe('buildRows', () => {
  const start = at('2026-11-10T00:00:00Z');
  const end = at('2026-11-14T00:00:00Z');
  const anchor = at('2026-11-13T00:00:00Z');
  const window = { start, end };
  const fill = (
    when: string,
    wallet: string,
    side: 'BUY' | 'SELL',
    idx: number,
    usd: number,
  ): Fill => ({
    sec: sec(when),
    wallet,
    side,
    outcomeIndex: idx,
    usd,
  });
  const prices = priceRows(
    [
      { t: sec('2026-11-09T12:00:00Z'), p: 0.2 },
      { t: sec('2026-11-12T12:00:00Z'), p: 0.3 },
    ],
    start,
    end,
  );
  const first = new Map([
    ['0xfresh', sec('2026-11-09T00:00:00Z')],
    ['0xold', sec('2026-01-01T00:00:00Z')],
    ['0xedge', sec('2026-11-05T00:00:00Z')],
  ]);

  it('counts every $500+ fill in the window, and keeps only fresh wallets’ fills as rows', () => {
    const fills = [
      fill('2026-11-11T05:10:00Z', '0xfresh', 'BUY', 0, 1234.56),
      fill('2026-11-11T06:20:00Z', '0xold', 'BUY', 0, 800),
      fill('2026-11-09T23:00:00Z', '0xfresh', 'BUY', 0, 900),
      fill('2026-11-14T01:00:00Z', '0xfresh', 'BUY', 0, 900),
    ];
    const b = buildRows({
      window,
      anchor,
      opened: at('2026-11-09T12:00:00Z'),
      fills,
      firstActivity: first,
      prices,
    });
    expect(b.fills).toBe(2);
    expect(b.trades).toEqual([
      {
        t: '2026-11-11T05:00:00+00:00',
        wallet: '0xfresh',
        side: 'YES',
        action: 'bought',
        shares: 'YES',
        usd: 1230,
        walletAgeHours: 53.2,
        beforeNews: true,
      },
    ]);
  });

  it('calls a wallet fresh up to 7 days after its first activity, and not a minute more', () => {
    const fills = [
      fill('2026-11-12T00:00:00Z', '0xedge', 'BUY', 1, 600),
      fill('2026-11-12T00:01:00Z', '0xedge', 'BUY', 1, 700),
    ];
    const b = buildRows({ window, anchor, opened: start, fills, firstActivity: first, prices });
    expect(b.trades.map((t) => t.walletAgeHours)).toEqual([168]);
    expect(b.fills).toBe(2);
  });

  it('skips a wallet with no first activity, and a first activity after the fill', () => {
    const fills = [
      fill('2026-11-11T05:00:00Z', '0xnobody', 'BUY', 0, 600),
      fill('2026-11-11T05:00:00Z', '0xlater', 'BUY', 0, 600),
    ];
    const f = new Map([['0xlater', sec('2026-11-11T06:00:00Z')]]);
    expect(
      buildRows({ window, anchor, opened: start, fills, firstActivity: f, prices }).trades,
    ).toEqual([]);
  });

  it('sums the hours by side with exact dollars, and a sale of NO is dollars toward YES', () => {
    const fills = [
      fill('2026-11-11T05:10:00Z', '0xfresh', 'BUY', 0, 1000.005),
      fill('2026-11-11T05:50:00Z', '0xfresh', 'SELL', 1, 250.25),
      fill('2026-11-11T05:55:00Z', '0xfresh', 'BUY', 1, 500),
    ];
    const b = buildRows({ window, anchor, opened: start, fills, firstActivity: first, prices });
    const row = b.hourly.find((r) => r.t === '2026-11-11T05:00:00+00:00');
    expect(row).toMatchObject({ freshYes: 1250.26, freshNo: 500 });
    expect(b.trades.map((t) => [t.action, t.shares, t.side, t.usd])).toEqual([
      ['bought', 'YES', 'YES', 1000],
      ['sold', 'NO', 'YES', 250],
      ['bought', 'NO', 'NO', 500],
    ]);
  });

  it('has one row for each hour of the window, with the price carried forward', () => {
    const b = buildRows({ window, anchor, opened: start, fills: [], firstActivity: first, prices });
    expect(b.hourly).toHaveLength(97);
    expect(b.hourly[0]).toEqual({
      t: '2026-11-10T00:00:00+00:00',
      p: 0.2,
      freshYes: 0,
      freshNo: 0,
    });
    expect(b.hourly.at(-1)?.p).toBe(0.3);
  });

  it('flags a fill in the 72 hours before the anchor, and sums the same hours into beforeNews', () => {
    const fills = [
      fill('2026-11-09T23:30:00Z', '0xfresh', 'BUY', 0, 700),
      fill('2026-11-10T00:30:00Z', '0xfresh', 'BUY', 0, 1000),
      fill('2026-11-12T23:30:00Z', '0xfresh', 'BUY', 1, 2000),
      fill('2026-11-13T00:30:00Z', '0xfresh', 'BUY', 0, 3000),
    ];
    const b = buildRows({
      window: { start: at('2026-11-09T00:00:00Z'), end },
      anchor,
      opened: start,
      fills,
      firstActivity: first,
      prices,
    });
    expect(b.trades.map((t) => [t.t.slice(5, 13), t.beforeNews])).toEqual([
      ['11-09T23', false],
      ['11-10T00', true],
      ['11-12T23', true],
      ['11-13T00', false],
    ]);
    expect(b.beforeNews).toMatchObject({
      freshYes72h: 1000,
      freshNo72h: 2000,
      marketOpenHoursBefore: 72,
    });
  });

  it('reads the prices where the board does: the latest hourly row at or before each time', () => {
    const b = buildRows({
      window,
      anchor,
      opened: at('2026-11-09T12:30:00Z'),
      fills: [],
      firstActivity: first,
      prices,
    });
    // 72 h before the anchor is Nov 10 00:00 (0.2); an hour before is Nov 12 23:00 (0.3).
    expect(b.beforeNews).toEqual({
      freshYes72h: 0,
      freshNo72h: 0,
      pAt72hBefore: 0.2,
      pAt1hBefore: 0.3,
      pAt24hAfter: 0.3,
      marketOpenHoursBefore: 84,
    });
    // 24 hours after the anchor is past the end of the series: no price.
    const short = buildRows({
      window: { start, end: at('2026-11-13T12:00:00Z') },
      anchor,
      opened: start,
      fills: [],
      firstActivity: first,
      prices,
    });
    expect(short.beforeNews?.pAt24hAfter).toBeNull();
    // Before the series starts there is no price to read.
    const late = buildRows({
      window: { start: at('2026-11-11T00:00:00Z'), end },
      anchor,
      opened: start,
      fills: [],
      firstActivity: first,
      prices,
    });
    expect(late.beforeNews?.pAt72hBefore).toBeNull();
  });

  it('agrees with the board’s own recomputation from the hourly rows', () => {
    const fills = [
      fill('2026-11-10T05:00:00Z', '0xfresh', 'BUY', 0, 1111.11),
      fill('2026-11-12T05:00:00Z', '0xfresh', 'SELL', 0, 999.99),
    ];
    const b = buildRows({ window, anchor, opened: start, fills, firstActivity: first, prices });
    const market = {
      anchor: { at: iso(anchor), kind: 'gdelt', gdeltAt: iso(anchor), moveRule: 0.3 },
      hourly: b.hourly,
    } as unknown as MonthMarket;
    const back = recomputeBefore(market, 72);
    expect(back).toEqual({
      yes: b.beforeNews?.freshYes72h,
      no: b.beforeNews?.freshNo72h,
      p72: b.beforeNews?.pAt72hBefore,
      p1: b.beforeNews?.pAt1hBefore,
    });
  });

  it('has no beforeNews and no flags without an anchor', () => {
    const fills = [fill('2026-11-11T05:00:00Z', '0xfresh', 'BUY', 0, 600)];
    const b = buildRows({
      window,
      anchor: null,
      opened: start,
      fills,
      firstActivity: first,
      prices,
    });
    expect(b.beforeNews).toBeNull();
    expect(b.trades[0]?.beforeNews).toBe(false);
  });
});

describe('the recorded FAA market', () => {
  const raw = load('trades-faa.json') as { opened: string; data: unknown[] };
  const act = load('first-activity.json') as Record<string, number | null>;
  const hist = (load('prices-faa.json') as { history: Array<{ t: number; p: number }> }).history;
  const fills = raw.data.map(fillOf).filter((f): f is Fill => f !== null);

  it('reads the Data API rows into fills with fake wallets', () => {
    expect(fills).toHaveLength(40);
    expect(fills[0]?.wallet).toMatch(/^0x0{12}[0-9a-f]{4}$/);
    expect(
      fills.every((f) => f.usd > 0 && f.sec > 0 && (f.outcomeIndex === 0 || f.outcomeIndex === 1)),
    ).toBe(true);
    expect(fillOf({ proxy_wallet: 1 })).toBeNull();
  });

  it('builds rows whose totals match the fresh fills, with no wallet kept but the fake one', () => {
    const first = new Map(Object.entries(act).filter((e): e is [string, number] => e[1] !== null));
    const opened = at(raw.opened);
    const start = floorHour(opened);
    const end = start + 72 * HOUR;
    const prices = priceRows(hist, start, end);
    const b = buildRows({
      window: { start, end },
      anchor: null,
      opened,
      fills,
      firstActivity: first,
      prices,
    });
    const fresh = fills.filter((f) => {
      const a = first.get(f.wallet);
      const h = floorHour(f.sec * 1000);
      return a !== undefined && f.sec - a >= 0 && f.sec - a <= 168 * 3600 && h >= start && h <= end;
    });
    expect(b.trades).toHaveLength(fresh.length);
    const yes = b.hourly.reduce((n, r) => n + r.freshYes, 0);
    const no = b.hourly.reduce((n, r) => n + r.freshNo, 0);
    const want = fresh.reduce((n, f) => n + f.usd, 0);
    expect(Math.abs(yes + no - want)).toBeLessThan(0.01 * Math.max(1, b.hourly.length));
    for (const t of b.trades) {
      expect(t.walletAgeHours).toBeLessThanOrEqual(168);
      expect(t.usd % 10).toBe(0);
    }
  });
});
