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
  trendBaselineLine,
  trendMoveLine,
  trendSummary,
} from './trending.js';
import { MIN_UNUSUAL_USD, UNUSUAL_SHARE } from './baseline.js';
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
  it('say why there are no news times, and what the windows are measured against instead', () => {
    expect(trendStatus(d)).toBe(
      "News time not measured (GDELT didn't answer on Dec 4); measured against the first big price move instead.",
    );
    // A file with no price moves says it has no window at all.
    const old = structuredClone(d);
    for (const s of old.stories)
      for (const m of s.markets) {
        delete m.priceMove;
        delete m.beforeMove;
        delete m.baseline;
      }
    expect(trendStatus(old)).toBe(
      "News time not measured yet: GDELT didn't answer on Dec 4. Without it there is no before-the-news window, so this shows where new money went, not when.",
    );
    expect(trendSummary(old)).toBeNull();
    expect(trendMoveLine(old.stories[0]?.markets[0] as TrendMarket)).toBeNull();
  });

  it('say when and how far the price moved, and what new wallets did in the 72 h before', () => {
    const m = market({
      priceMove: { at: '2026-11-13T09:00:00+00:00', from: 0.12, to: 0.61 },
      beforeMove: {
        freshYes72h: 25_334.13,
        freshNo72h: 26_342.81,
        pAt72hBefore: 0.12,
        pAt1hBefore: 0.4,
        marketOpenHoursBefore: 200,
      },
      baseline: {
        state: 'compared',
        total: 51_676.94,
        windows: 137,
        below: 82,
        median: 42_626.98,
        busiest: { end: '2026-11-18T21:00:00+00:00', total: 78_780.73 },
        share: 82 / 137,
        verdict: 'ordinary',
      },
    });
    expect(trendMoveLine(m)).toBe(
      'The price moved from 12% to 61% by Nov 13, 09:00 UTC. In the 72 h before, new-wallet fills moved $25k toward YES and $26k toward NO.',
    );
    // The same sentence as on the hand-checked Nvidia market, from the same function.
    expect(trendBaselineLine(m)).toBe(
      'That was more than in 82 of its 137 earlier 72-hour windows (median $43k; the busiest, $79k, ended Nov 18). Ordinary for this market.',
    );
    expect(trendMoveLine(market({ priceMove: null, beforeMove: null, baseline: null }))).toBe(
      'The price never moved 30 points within 72 hours, so there is no moment to measure before.',
    );
    expect(
      trendBaselineLine(market({ priceMove: null, beforeMove: null, baseline: null })),
    ).toBeNull();
  });

  it('count, at the top, the markets with a move and those whose money before it was unusual', () => {
    const moved = d.stories
      .flatMap((s) => s.markets)
      .filter((m) => m.priceMove !== null && m.priceMove !== undefined);
    const unusual = moved.filter((m) => m.baseline?.verdict === 'unusual').length;
    const small = moved.filter((m) => m.baseline?.verdict === 'small').length;
    const little = moved.filter((m) => m.baseline?.state === 'little').length;
    expect(trendSummary(d)).toBe(
      `Of ${moved.length.toString()} rule-found markets with a big price move, ${unusual.toString()} had new-wallet money that was unusual for the market in the 72 h before it${small === 0 ? '' : `; ${small.toString()} beat their history on under $10k`}.${little === 0 ? '' : ` ${little.toString()} had too little history to compare.`}`,
    );
    expect(trendSummary(d)).toBe(
      'Of 11 rule-found markets with a big price move, 0 had new-wallet money that was unusual for the market in the 72 h before it; 2 beat their history on under $10k. 6 had too little history to compare.',
    );
  });

  it('use the same threshold for unusual as the hand-checked markets', () => {
    for (const m of d.stories.flatMap((s) => s.markets)) {
      const b = m.baseline;
      if (b?.state === 'compared')
        expect(b.verdict).toBe(
          b.share < UNUSUAL_SHARE ? 'ordinary' : b.total >= MIN_UNUSUAL_USD ? 'unusual' : 'small',
        );
    }
  });

  it('call the two small wins of Dec 4 too small, with their real numbers', () => {
    const find = (q: string): TrendMarket =>
      d.stories.flatMap((s) => s.markets).find((m) => m.question.startsWith(q)) as TrendMarket;
    const nvidia = find('New NVIDIA CEO named');
    const iran = find('US x Iran Effective Ceasefire by November 22');
    for (const m of [nvidia, iran]) {
      expect(m.baseline?.state).toBe('compared');
      expect(m.baseline?.share).toBe(1);
      expect(m.baseline?.median).toBe(0);
      expect(m.baseline?.total).toBeLessThan(MIN_UNUSUAL_USD);
      expect(m.baseline?.verdict).toBe('small');
    }
    expect(trendBaselineLine(nvidia)).toBe(
      'That beat every earlier window, but it was only $3.1k, against a median of $0: too small to call unusual.',
    );
    expect(trendBaselineLine(iran)).toBe(
      'That beat every earlier window, but it was only $3.7k, against a median of $0: too small to call unusual.',
    );
  });

  it('read the word from the numbers, so a file written under the old rule reads the same', () => {
    const old = market({
      baseline: {
        state: 'compared',
        total: 3097.86,
        windows: 138,
        below: 138,
        median: 0,
        busiest: { end: '2026-11-20T17:00:00+00:00', total: 0 },
        share: 1,
        verdict: 'unusual',
      },
    });
    expect(trendBaselineLine(old)).toMatch(/too small to call unusual\.$/);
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
  it('refuses a move without its window, or a baseline state it does not know', () => {
    const a = structuredClone(raw) as {
      stories: Array<{ markets: Array<Record<string, unknown>> }>;
    };
    const m = a.stories.flatMap((s) => s.markets).find((x) => x['priceMove'] !== null);
    if (m !== undefined) m['beforeMove'] = null;
    expect(() => parseTrending(a)).toThrow(/needs its window/);
    const b = structuredClone(raw) as {
      stories: Array<{ markets: Array<Record<string, unknown>> }>;
    };
    const n = b.stories.flatMap((s) => s.markets).find((x) => x['baseline'] !== null);
    if (n !== undefined) (n['baseline'] as Record<string, unknown>)['state'] = 'maybe';
    expect(() => parseTrending(b)).toThrow(/baseline state/);
  });
});
