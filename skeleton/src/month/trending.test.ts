import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ADVICE } from '../grader/desk.js';
import { BANNED } from './trades.js';
import {
  bigUsd,
  fillDid,
  parseTrending,
  storyTotals,
  trendCounts,
  trendMeta,
  trendMoney,
  trendRule,
  trendState,
  trendStatus,
  trendingOk,
} from './trending.js';
import type { TrendMarket, TrendingData } from './trending.js';

const raw: unknown = JSON.parse(
  readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), '../../../fixtures/omens/trending.json'),
    'utf8',
  ),
);
const d: TrendingData = parseTrending(raw);

/** A market of the kind the drawer shows. */
const market = (over: Partial<TrendMarket> = {}): TrendMarket => ({
  question: 'Will it?',
  url: 'https://polymarket.com/event/x',
  opened: '2026-11-11T22:00:00+00:00',
  status: 'open',
  outcome: null,
  volumeUsd: 13_286_000,
  fills: 1015,
  newWallet: { fills: 126, towardYes: 25_334.13, towardNo: 26_342.81 },
  largest: [],
  ...over,
});

describe('the drawer’s words', () => {
  it('say the rule in one line, from the file’s numbers', () => {
    expect(trendRule(d)).toBe(
      'Polymarket events opened in the last 30 days with $250k+ traded, grouped by shared tags.',
    );
  });
  it('say why there is no before-the-news window, on the day the file was made', () => {
    expect(trendStatus(d)).toBe(
      "News time not measured yet: GDELT didn't answer on Dec 4. Without it there is no before-the-news window, so this shows where new money went, not when.",
    );
  });
  it('count a market’s fills and its new-wallet fills, and say where the money went', () => {
    expect(trendCounts(market(), 30)).toBe(
      '$13.3M traded · 1,015 fills of $500+ in the last 30 days · 126 from new wallets',
    );
    expect(
      trendCounts(market({ fills: 0, newWallet: { fills: 0, towardYes: 0, towardNo: 0 } }), 30),
    ).toBe('$13.3M traded · no fills of $500+ in the last 30 days');
    expect(
      trendCounts(market({ fills: 7, newWallet: { fills: 0, towardYes: 0, towardNo: 0 } }), 14),
    ).toBe('$13.3M traded · 7 fills of $500+ in the last 14 days · none from new wallets');
    expect(trendMoney(market())).toBe('New-wallet fills moved $25k toward YES and $26k toward NO.');
    expect(trendMoney(market({ newWallet: { fills: 0, towardYes: 0, towardNo: 0 } }))).toBe(
      'No new-wallet fills.',
    );
  });
  it('say how a market stands, with no verdict, lean or record', () => {
    expect(trendState(market())).toBe('Still open.');
    expect(trendState(market({ status: 'settled', outcome: 'NO' }))).toBe('Settled NO.');
    const all = [
      trendRule(d),
      trendStatus(d),
      ...d.stories.flatMap((s) =>
        s.markets.flatMap((m) => [trendCounts(m, 30), trendMoney(m), trendState(m)]),
      ),
    ];
    for (const t of all)
      expect(/\b(lean|leaned|verdict|record|right way|Killed|graded)\b/i.test(t), t).toBe(false);
  });
  it('say what a fill did, and a story’s size', () => {
    expect(
      fillDid({
        t: '',
        wallet: 'T1',
        side: 'YES',
        action: 'sold',
        shares: 'NO',
        usd: 15_960,
        walletAgeHours: 3,
      }),
    ).toBe('Sold NO $16k → YES');
    expect(trendMeta(d.stories[0] as never)).toBe('10 events · $54.8M');
    expect(bigUsd(706_804)).toBe('$707k');
  });
  it('hold no advice word and no banned word', () => {
    const all = [
      trendRule(d),
      trendStatus(d),
      ...Object.values(d.rules).filter((x): x is string => typeof x === 'string'),
      ...d.stories.flatMap((s) => [
        s.name,
        s.title,
        trendMeta(s),
        ...s.markets.flatMap((m) => [
          m.question,
          trendCounts(m, 30),
          trendMoney(m),
          trendState(m),
          ...m.largest.map(fillDid),
        ]),
      ]),
    ];
    for (const t of all) {
      expect(ADVICE.test(t), t).toBe(false);
      expect(BANNED.test(t), t).toBe(false);
    }
  });
});

describe('Trending fills sum to their totals', () => {
  it('passes on the file', () => {
    expect(trendingOk(d)).toBe(true);
    const t = storyTotals(d.stories[0] as never);
    expect(t.newFills).toBe(d.stories[0]?.markets.reduce((n, m) => n + m.newWallet.fills, 0));
  });
  it('fails when a largest fill is more than its side’s total, when there are more new fills than fills, or when they are out of order', () => {
    const big = structuredClone(d);
    const m = big.stories[0]?.markets.find((x) => x.largest.length > 0);
    const f = m?.largest[0];
    if (m !== undefined && f !== undefined) {
      if (f.side === 'YES') m.newWallet.towardYes = f.usd - 100;
      else m.newWallet.towardNo = f.usd - 100;
    }
    expect(trendingOk(big)).toBe(false);
    const many = structuredClone(d);
    const m2 = many.stories[0]?.markets[0];
    if (m2 !== undefined) m2.newWallet.fills = m2.fills + 1;
    expect(trendingOk(many)).toBe(false);
    const order = structuredClone(d);
    const m3 = order.stories.flatMap((s) => s.markets).find((x) => x.largest.length >= 2);
    m3?.largest.reverse();
    expect(trendingOk(order)).toBe(false);
  });
});

describe('parseTrending', () => {
  it('refuses a file that says it has news times, or a W label', () => {
    const a = structuredClone(raw) as { news: { measured: boolean } };
    a.news.measured = true;
    expect(() => parseTrending(a)).toThrow(/news.measured/);
    const b = structuredClone(raw) as {
      stories: Array<{ markets: Array<{ largest: Array<{ wallet: string }> }> }>;
    };
    const f = b.stories.flatMap((s) => s.markets.flatMap((m) => m.largest))[0];
    if (f !== undefined) f.wallet = 'W1';
    expect(() => parseTrending(b)).toThrow(/label like T1/);
  });
});
