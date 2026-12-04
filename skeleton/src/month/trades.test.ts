import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ADVICE } from '../grader/desk.js';
import { monthAsserts } from './asserts.js';
import { dayLabel, fillsLine, ms, storyName } from './lines.js';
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
  join(dirname(fileURLToPath(import.meta.url)), '../../../fixtures/omens/month.hand-picked.json'),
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
      'W73: 4 fills on 3 markets, all toward NO. Its first Polymarket activity was 2 days before its first fill here.',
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
    expect(walletHeader(d, 'W73')).toMatch(/1 toward YES and 3 toward NO\./);
    expect(walletHeader(data, 'W9999')).toBeNull();
  });
});

describe('notable', () => {
  const nv = notable(story('nvidia'), data);
  it('picks the largest fill in a before-the-news window, counted from the price jump', () => {
    expect(nv[0]).toMatchObject({
      kind: 'largest',
      wallet: 'W36',
      text: '3 h before the price jump, a 4-day-old wallet sold $16k of NO it had bought on Nov 18, under an hour after its first activity.',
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
  it('builds W36’s sale of NO from the wallet’s own rows on that market, naming the purchase by its date', () => {
    const m = market('next-ceo-of-nvidia');
    const rows = m.freshTrades.filter((x) => x.wallet === 'W36');
    const sale = rows.find((x) => x.action === 'sold');
    expect(rows.map((x) => [x.action, x.shares, x.side])).toEqual([
      ['bought', 'NO', 'NO'],
      ['sold', 'NO', 'YES'],
    ]);
    expect(didPhrase(sale as FreshTrade, m)).toEqual({
      text: 'sold $16k of NO it had bought on Nov 18, under an hour after its first activity',
      boughtAt: rows[0]?.t,
    });
    expect(didPhrase(rows[0] as FreshTrade, m)).toEqual({
      text: 'bought $18k of NO',
      boughtAt: null,
    });
  });
  it('says only what was done when there is no earlier purchase of those shares on the market', () => {
    const m = structuredClone(market('next-ceo-of-nvidia'));
    m.freshTrades = m.freshTrades.filter((x) => !(x.wallet === 'W36' && x.action === 'bought'));
    const sale = m.freshTrades.find((x) => x.wallet === 'W36') as FreshTrade;
    expect(didPhrase(sale, m).text).toBe('sold $16k of NO');
  });
  it('does not name a purchase that the wallet’s own age puts before its first activity', () => {
    const m = structuredClone(market('next-ceo-of-nvidia'));
    const sale = m.freshTrades.find((x) => x.wallet === 'W36' && x.action === 'sold') as FreshTrade;
    const entry = m.freshTrades.find(
      (x) => x.wallet === 'W36' && x.action === 'bought',
    ) as FreshTrade;
    sale.walletAgeHours = 20;
    expect(didPhrase(sale, m)).toEqual({ text: 'sold $16k of NO', boughtAt: null });
    sale.walletAgeHours = 111.7;
    entry.walletAgeHours = 30;
    expect(didPhrase(sale, m).text).toBe(
      'sold $16k of NO it had bought on Nov 18, 30 hours after its first activity',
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

describe('one formatter for a wallet’s age', () => {
  it('rounds down, so an age never reads longer than it is, and agrees across label and adjective', () => {
    const cases: Array<[number, string, string]> = [
      [0, 'under an hour', 'under-an-hour-old'],
      [0.9, 'under an hour', 'under-an-hour-old'],
      [1, '1 hour', '1-hour-old'],
      [47.9, '47 hours', '47-hour-old'],
      [48, '2 days', '2-day-old'],
      [111.7, '4 days', '4-day-old'],
    ];
    for (const [h, label, adjective] of cases) {
      expect(ageLabel(h)).toBe(label);
      expect(ageAdjective(h)).toBe(adjective);
    }
  });
});

describe('every notable line the fixture produces', () => {
  const HOUR = 3_600_000;
  const lines = data.stories.flatMap((s) => notable(s, data));
  it('has some lines to check', () => {
    expect(lines.length).toBeGreaterThanOrEqual(4);
  });
  it('names no duration longer than the wallet’s age in the same line', () => {
    let checked = 0;
    for (const n of lines) {
      if (n.ageHours === null) continue;
      // Every wallet duration in the line: "4-day-old", "under an hour old", "1 day after its first activity".
      const found: number[] = [];
      for (const m of n.text.matchAll(/(\d+)-(hour|day)-old/g))
        found.push(Number(m[1]) * (m[2] === 'day' ? 24 : 1));
      for (const m of n.text.matchAll(/(\d+) (hours?|days?) (old|after its first activity)/g))
        found.push(Number(m[1]) * (m[2]?.startsWith('day') ? 24 : 1));
      for (const h of found) {
        expect(h, n.text).toBeLessThanOrEqual(n.ageHours);
        checked++;
      }
    }
    expect(checked).toBeGreaterThanOrEqual(1);
  });
  it('never dates an earlier purchase before the wallet’s first activity, or after the fill', () => {
    const named = lines.filter((n) => n.boughtAt !== null);
    expect(named.length).toBeGreaterThanOrEqual(1);
    for (const n of named) {
      const first = ms(n.fillAt as string) - (n.ageHours as number) * HOUR;
      const bought = ms(n.boughtAt as string);
      // Times are rounded to the hour, so allow one hour.
      expect(bought, n.text).toBeGreaterThanOrEqual(first - HOUR);
      expect(bought, n.text).toBeLessThan(ms(n.fillAt as string));
      expect(n.text).toContain(dayLabel(bought));
    }
  });
  it('says no more than the wallet’s age about how soon after its first activity it bought', () => {
    const w36 = lines.find((n) => n.wallet === 'W36');
    expect(w36?.text).toMatch(/under an hour after its first activity/);
    expect(w36?.text).not.toMatch(/5 days|6 minutes/);
  });
});

describe('the fills line on a card', () => {
  it('says what the count covers, and how many came from new wallets', () => {
    expect(fillsLine(market('next-ceo-of-nvidia'))).toBe(
      '1,015 fills of $500+ in these weeks · 126 from new wallets',
    );
    expect(fillsLine(market('nvidias-market-cap'))).toBe('No fills of $500+ in these weeks');
    expect(fillsLine(market('will-rsa-2048'))).toBe(
      '37 fills of $500+ in these weeks · none from new wallets',
    );
    const one = structuredClone(market('faa-outage-attributed-to-a-f'));
    one.fills = 1;
    expect(fillsLine(one)).toBe('1 fill of $500+ in these weeks · 1 from new wallets');
  });
  it('never has more new-wallet fills than fills', () => {
    for (const m of data.stories.flatMap((s) => s.markets))
      expect(m.freshTrades.length, m.slug).toBeLessThanOrEqual(m.fills);
  });
});

describe('a wallet’s header', () => {
  it('drops "in n stories" for one story, names a single fill, and uses the age formatter', () => {
    expect(walletHeader(data, 'W36')).toBe(
      'W36: 2 fills on 1 market, 1 toward YES and 1 toward NO. Its first Polymarket activity was under an hour before its first fill here.',
    );
    const one = walletsOf(data).find((w) => walletTrades(data, w).length === 1) as string;
    expect(walletHeader(data, one)).toMatch(
      /^W\d+: 1 fill on 1 market, toward (YES|NO)\. Its first Polymarket activity was .+ before this fill\.$/,
    );
    const many = walletsOf(data).find(
      (w) => new Set(walletTrades(data, w).map((x) => x.storyId)).size > 1,
    );
    if (many !== undefined) expect(walletHeader(data, many)).toMatch(/ in \d+ stories,/);
  });
  it('says "fills", never the bare noun the advice rule blocks', () => {
    for (const w of walletsOf(data))
      expect(ADVICE.test(walletHeader(data, w) ?? ''), w).toBe(false);
  });
});

describe('story names in a table', () => {
  it('are in one style: no leading "the", first letter kept as in the title', () => {
    expect(data.stories.map((s) => storyName(s))).toEqual([
      "Nvidia's CEO",
      'FAA outage',
      'RSA-2048',
    ]);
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
