import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ADVICE } from '../grader/desk.js';
import { monthAsserts } from './asserts.js';
import { ms } from './lines.js';
import { parseMonth } from './parse.js';
import {
  BANNED,
  MAX_NOTABLE,
  REPEAT_MARKETS,
  YOUNG_HOURS,
  ageAdjective,
  ageLabel,
  didPhrase,
  notable,
  tradesOf,
  walletHeader,
  walletTrades,
  walletsOf,
} from './trades.js';
import type { FreshTrade, MonthData, MonthMarket, MonthStory } from './types.js';

const text = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../../../fixtures/omens/month.json'),
  'utf8',
);
const data: MonthData = parseMonth(JSON.parse(text) as unknown);
const story = (id: string): MonthStory => data.stories.find((s) => s.id === id) as MonthStory;
const market = (slug: string): MonthMarket =>
  data.stories.flatMap((s) => s.markets).find((m) => m.slug.startsWith(slug)) as MonthMarket;

describe('the trades in the file', () => {
  it('are rows with a label, a side, dollars, an age and a window flag, and never an address', () => {
    expect(data.rules.freshTrades).toContain('wallet labels are arbitrary');
    const all = data.stories.flatMap((s) => s.markets.flatMap((m) => m.freshTrades));
    expect(all.length).toBeGreaterThan(100);
    for (const x of all) expect(x.wallet).toMatch(/^W\d+$/);
    expect(text).not.toMatch(/0x[0-9a-fA-F]{40}/);
    expect(walletsOf(data)).toContain('W73');
  });
  it('refuses a wallet that looks like an address', () => {
    const bad = JSON.parse(text) as {
      stories: Array<{ markets: Array<{ freshTrades: Array<{ wallet: string }> }> }>;
    };
    const first = bad.stories[0]?.markets[0]?.freshTrades[0];
    if (first !== undefined) first.wallet = '0x52908400098527886E0F7030069857D2E4169EE7';
    expect(() => parseMonth(bad)).toThrow(/never an address/);
  });
  it('the trades inside each window add up to the market’s dollars within $10 a fill', () => {
    for (const m of data.stories.flatMap((s) => s.markets)) {
      const b = m.beforeNews;
      if (b === null) continue;
      const w = m.freshTrades.filter((x) => x.beforeNews);
      const yes = w.filter((x) => x.side === 'YES').reduce((n, x) => n + x.usd, 0);
      const no = w.filter((x) => x.side === 'NO').reduce((n, x) => n + x.usd, 0);
      expect(Math.abs(yes - b.freshYes72h), m.slug).toBeLessThanOrEqual(10 * w.length);
      expect(Math.abs(no - b.freshNo72h), m.slug).toBeLessThanOrEqual(10 * w.length);
    }
  });
});

describe('words for ages and trades', () => {
  it('labels a wallet’s age for a table and for a sentence', () => {
    expect(ageLabel(0.4)).toBe('under an hour');
    expect(ageLabel(1.5)).toBe('1 hour');
    expect(ageLabel(3.9)).toBe('3 hours');
    expect(ageLabel(111.7)).toBe('4 days');
    expect(ageAdjective(0)).toBe('under-an-hour-old');
    expect(ageAdjective(6.9)).toBe('6-hour-old');
    expect(ageAdjective(111.7)).toBe('4-day-old');
  });
  it('lists a market’s trades oldest first, and only those by the time given', () => {
    const m = market('next-ceo-of-nvidia');
    const all = tradesOf(m);
    expect(all).toHaveLength(m.freshTrades.length);
    const times = all.map((x) => ms(x.t));
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    const mid = times[Math.floor(times.length / 2)] as number;
    expect(tradesOf(m, mid).every((x) => ms(x.t) <= mid)).toBe(true);
    expect(tradesOf(m, mid).length).toBeLessThan(all.length);
  });
});

describe('walletHeader', () => {
  it('says how many trades, markets and stories, which side, and how old it was at its first fill', () => {
    expect(walletHeader(data, 'W73')).toBe(
      'W73: 4 trades on 3 markets in 1 story, all toward NO. First seen 70 h before its first one here.',
    );
    const trades = walletTrades(data, 'W73');
    expect(trades).toHaveLength(4);
    expect(trades.every((x) => x.storyId === 'faa' && x.side === 'NO')).toBe(true);
    expect(new Set(trades.map((x) => x.marketId)).size).toBe(3);
    expect(trades[0]?.walletAgeHours).toBe(70);
  });
  it('counts across stories and says when it was on both sides', () => {
    const w = walletsOf(data).find(
      (id) => new Set(walletTrades(data, id).map((x) => x.storyId)).size > 1,
    );
    if (w !== undefined) expect(walletHeader(data, w)).toMatch(/in 2 stories/);
    const d = structuredClone(data);
    const t = d.stories[1]?.markets[0]?.freshTrades.find((x) => x.wallet === 'W73');
    if (t !== undefined) t.side = 'YES';
    expect(walletHeader(d, 'W73')).toMatch(/1 toward YES, 3 toward NO\./);
    expect(walletHeader(data, 'W9999')).toBeNull();
  });
});

describe('notable', () => {
  const nv = notable(story('nvidia'), data);
  it('picks the largest fill in a before-the-news window, counted from the price jump', () => {
    expect(nv[0]).toMatchObject({
      kind: 'largest',
      wallet: 'W36',
      text: '3 h before the price jump, a 4-day-old wallet sold $16k of NO it bought 5 days earlier, 6 minutes after its first activity.',
    });
  });
  it('picks a wallet under 24 h old trading before the news, and not the line above again', () => {
    expect(nv[1]).toMatchObject({
      kind: 'young',
      wallet: 'W41',
      text: 'A wallet under an hour old bought $5k of YES 8 h before the price jump.',
    });
  });
  it('says "first report" when GDELT set the anchor, and picks one wallet on 3 or more markets', () => {
    const faa = notable(story('faa'), data);
    expect(faa.map((n) => n.kind)).toEqual(['largest', 'repeat']);
    expect(faa[0]?.text).toMatch(
      /^\d+ h before the first report, a \d+-(day|hour)-old wallet (bought|sold) \$[\d.]+k? of NO\.$/,
    );
    expect(faa[1]).toMatchObject({
      wallet: 'W73',
      text: 'One new wallet’s fills moved toward NO on 3 of the 4 markets.',
    });
  });
  it('fires a rule only when the data has it, and gives at most three lines', () => {
    expect(notable(story('rsa'), data)).toEqual([]);
    for (const s of data.stories) expect(notable(s, data).length).toBeLessThanOrEqual(MAX_NOTABLE);
    // No wallet is under 24 h old before the news: the rule stays quiet.
    const d = structuredClone(data);
    for (const m of d.stories[0]?.markets ?? [])
      for (const x of m.freshTrades) if (x.walletAgeHours < YOUNG_HOURS) x.walletAgeHours = 100;
    expect(notable(d.stories[0] as MonthStory, d).map((n) => n.kind)).toEqual(['largest']);
    // Two markets are not enough for the repeat rule.
    expect(REPEAT_MARKETS).toBe(3);
    const two = structuredClone(data);
    const faa = two.stories[1] as MonthStory;
    faa.markets[3]?.freshTrades.splice(0);
    faa.markets[2]?.freshTrades.splice(0);
    expect(notable(faa, two).map((n) => n.kind)).not.toContain('repeat');
  });
  it('waits for the news: a line can be shown only once its market’s news is seen', () => {
    for (const s of data.stories) {
      for (const n of notable(s, data)) {
        expect(n.at === null || n.at > 0).toBe(true);
      }
    }
    expect(nv[0]?.at).toBe(ms('2026-11-23T21:30:00+00:00'));
  });
  it('says both sides when a wallet was on both', () => {
    const d = structuredClone(data);
    const faa = d.stories[1] as MonthStory;
    const t = faa.markets[0]?.freshTrades.find((x) => x.wallet === 'W73');
    if (t !== undefined) t.side = 'YES';
    expect(notable(faa, d).find((n) => n.kind === 'repeat')?.text).toBe(
      'One new wallet’s fills moved toward both sides across 3 of the 4 markets.',
    );
  });
});

describe('what a fill did', () => {
  it('builds W36’s sale of NO from the wallet’s own rows on that market', () => {
    const m = market('next-ceo-of-nvidia');
    const rows = m.freshTrades.filter((x) => x.wallet === 'W36');
    const sale = rows.find((x) => x.action === 'sold');
    expect(rows.map((x) => [x.action, x.shares, x.side])).toEqual([
      ['bought', 'NO', 'NO'],
      ['sold', 'NO', 'YES'],
    ]);
    expect(didPhrase(sale as FreshTrade, m)).toBe(
      'sold $16k of NO it bought 5 days earlier, 6 minutes after its first activity',
    );
    expect(didPhrase(rows[0] as FreshTrade, m)).toBe('bought $18k of NO');
  });
  it('says only what was done when there is no earlier purchase of those shares on the market', () => {
    const m = structuredClone(market('next-ceo-of-nvidia'));
    m.freshTrades = m.freshTrades.filter((x) => !(x.wallet === 'W36' && x.action === 'bought'));
    const sale = m.freshTrades.find((x) => x.wallet === 'W36') as FreshTrade;
    expect(didPhrase(sale, m)).toBe('sold $16k of NO');
  });
  it('counts short gaps in hours and a first activity in the same minute as “at”', () => {
    const m = structuredClone(market('next-ceo-of-nvidia'));
    const sale = m.freshTrades.find((x) => x.wallet === 'W36' && x.action === 'sold') as FreshTrade;
    const entry = m.freshTrades.find(
      (x) => x.wallet === 'W36' && x.action === 'bought',
    ) as FreshTrade;
    entry.t = '2026-11-23T08:00:00+00:00';
    entry.walletAgeHours = 0;
    expect(didPhrase(sale, m)).toBe('sold $16k of NO it bought 3 h earlier, at its first activity');
    entry.walletAgeHours = 5;
    expect(didPhrase(sale, m)).toBe(
      'sold $16k of NO it bought 3 h earlier, 5 h after its first activity',
    );
  });
  it('keeps side as the direction of exposure for every row, and parse refuses a row that disagrees', () => {
    for (const x of data.stories.flatMap((s) => s.markets.flatMap((m) => m.freshTrades))) {
      expect(x.side).toBe((x.action === 'bought') === (x.shares === 'YES') ? 'YES' : 'NO');
    }
    const bad = JSON.parse(text) as {
      stories: Array<{ markets: Array<{ freshTrades: Array<{ side: string }> }> }>;
    };
    const first = bad.stories[0]?.markets[0]?.freshTrades[0];
    if (first !== undefined) first.side = first.side === 'YES' ? 'NO' : 'YES';
    expect(() => parseMonth(bad)).toThrow(/side disagrees/);
  });
});

describe('the words the board never uses', () => {
  it('blocks the words that say what a wallet is or knew', () => {
    for (const w of ['insider', 'knew', 'cheat', 'fraud', 'suspicious', 'manipulation']) {
      expect(BANNED.test(`That wallet looked ${w} to me`), w).toBe(true);
    }
    expect(BANNED.test('One new wallet’s fills moved toward NO on 3 of the 4 markets.')).toBe(
      false,
    );
  });
  it('the asserts fail on one of them in a page’s text', () => {
    const r = monthAsserts(data, Infinity, {
      news: [],
      settledShown: [],
      texts: ['A suspicious wallet'],
    });
    expect(r.find((x) => x.label === 'No trading advice')?.pass).toBe(false);
  });
  it('none appears in any generated line about a fill or wallet', () => {
    const lines: string[] = [];
    for (const s of data.stories) lines.push(...notable(s, data).map((n) => n.text));
    for (const w of walletsOf(data)) lines.push(walletHeader(data, w) ?? '');
    expect(lines.length).toBeGreaterThan(50);
    for (const l of lines) expect(BANNED.test(l), l).toBe(false);
    for (const l of lines) expect(ADVICE.test(l), l).toBe(false);
  });
});

describe('Trades sum to the totals', () => {
  it('passes on the file, and fails when a fill or a total is changed past the rounding', () => {
    const find = (d: MonthData): boolean | undefined =>
      monthAsserts(d, Infinity, { news: [], settledShown: [], texts: [] }).find(
        (x) => x.label === 'Trades sum to the totals',
      )?.pass;
    expect(find(data)).toBe(true);
    const a = structuredClone(data);
    const t = a.stories[1]?.markets[0]?.freshTrades.find((x) => x.beforeNews);
    if (t !== undefined) t.usd += 500;
    expect(find(a)).toBe(false);
    const b = structuredClone(data);
    const m = b.stories[0]?.markets[0];
    if (m?.beforeNews != null) m.beforeNews.freshNo72h += 400;
    expect(find(b)).toBe(false);
    const c = structuredClone(data);
    const x = c.stories[1]?.markets[0]?.freshTrades.find((r) => r.beforeNews);
    if (x !== undefined) x.beforeNews = false;
    expect(find(c)).toBe(false);
  });
});
