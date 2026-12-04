import { describe, expect, it } from 'vitest';
import { parseMonth } from '../../skeleton/src/month/parse.js';
import { monthAsserts } from '../../skeleton/src/month/asserts.js';
import { GDELT_GIVE_UP, type Got, type World, buildMonth, settlement } from './build.js';
import { problems } from './privacy.js';
import { ADDRESS } from './privacy.js';

const at = (s: string): number => Date.parse(s);
const sec = (s: string): number => at(s) / 1000;
const ASOF = at('2026-12-04T12:34:56Z');
const addr = (n: number): string => `0x${n.toString(16).padStart(40, 'a')}`;

interface Spec {
  tag: string;
  volume: number;
  /** Markets: [volume, opened]. */
  markets: Array<[number, string]>;
}

function event(i: number, spec: Spec) {
  return {
    id: String(i),
    slug: `${spec.tag}-event`,
    title: `${spec.tag} headline?`,
    startDate: '2026-11-10T00:00:00Z',
    volume: spec.volume,
    tags: [{ slug: spec.tag, label: spec.tag }],
    markets: spec.markets.map(([v, opened], j) => ({
      conditionId: `0x${i.toString(16)}${j.toString(16)}`.padEnd(14, '0'),
      slug: `${spec.tag}-m${j.toString()}`,
      question: `Will ${spec.tag} happen ${j.toString()}?`,
      outcomes: '["Yes", "No"]',
      outcomePrices: '["0.4", "0.6"]',
      clobTokenIds: `["y${i.toString()}${j.toString()}", "n${i.toString()}${j.toString()}"]`,
      volumeNum: v,
      startDate: opened,
      closed: false,
      closedTime: null,
    })),
  };
}

const ok = <T>(value: T): Got<T> => ({ ok: true, value });
const timeline = (spikeDay: string | null, from = '2026-10-28', days = 40) => ({
  timeline: [
    {
      series: 'Article Count',
      data: Array.from({ length: days }, (_, i) => {
        const d = new Date(at(`${from}T00:00:00Z`) + i * 86_400_000);
        const key = d.toISOString().slice(0, 10);
        return {
          date: `${key.replaceAll('-', '')}T000000Z`,
          value: key === spikeDay ? 80 : 4,
        };
      }),
    },
  ],
});

interface Config {
  specs: Spec[];
  /** Per tag: how GDELT answers the timeline. */
  gdelt: Record<string, 'fail' | 'quiet' | { spike: string; headline: string; seen: string }>;
  /** Fills for each market question. */
  fills?: (cond: string) => unknown[];
  calls?: { timeline: string[] };
}

function world(c: Config): World {
  const events = c.specs.map((s, i) => event(i + 1, s));
  const tagOf = (query: string): string => query.replaceAll('"', '').replaceAll(' ', '-');
  return {
    events: () => Promise.resolve(ok(events)),
    timeline: (query) => {
      c.calls?.timeline.push(query);
      const g = c.gdelt[tagOf(query)];
      if (g === 'fail' || g === undefined) return Promise.resolve({ ok: false, error: 'HTTP 429' });
      return Promise.resolve(ok(timeline(g === 'quiet' ? null : g.spike)));
    },
    articles: (query) => {
      const g = c.gdelt[tagOf(query)];
      if (g === undefined || g === 'fail' || g === 'quiet')
        return Promise.resolve({ ok: false, error: 'x' });
      return Promise.resolve(
        ok({
          articles: [
            {
              url: 'https://wire.example/story',
              title: g.headline,
              seendate: g.seen,
              domain: 'wire.example',
            },
          ],
        }),
      );
    },
    fills: (cond) => Promise.resolve(ok(c.fills ? c.fills(cond) : [])),
    firstActivity: (w) =>
      Promise.resolve(
        ok(w === addr(3) ? sec('2026-01-01T00:00:00Z') : sec('2026-11-18T00:00:00Z')),
      ),
    prices: (_t, from, to) => {
      // 0.2 until Nov 20 05:xx, then 0.7: a jump of 50 points at the 05:00 hour... sampled hourly.
      const out: Array<{ t: number; p: number }> = [];
      for (let t = Math.ceil(from / 3600) * 3600 + 20; t < to; t += 3600) {
        out.push({ t, p: t >= sec('2026-11-20T05:00:00Z') ? 0.7 : 0.2 });
      }
      return Promise.resolve(ok(out));
    },
  };
}

const fillRow = (w: string, when: string, side: 'BUY' | 'SELL', idx: number, usd: number) => ({
  proxy_wallet: w,
  side,
  size: usd / 0.5,
  price: 0.5,
  timestamp: sec(when),
  outcome_index: idx,
  outcome: idx === 0 ? 'Yes' : 'No',
});

const base: Spec[] = [
  {
    tag: 'alpha',
    volume: 9e6,
    markets: [
      [500_000, '2026-11-15T10:20:30Z'],
      [150_000, '2026-11-25T08:00:00Z'],
    ],
  },
  { tag: 'beta', volume: 8e6, markets: [[50_000, '2026-11-15T10:20:30Z']] },
  { tag: 'gamma', volume: 7e6, markets: [[300_000, '2026-11-15T10:20:30Z']] },
  { tag: 'delta', volume: 6e6, markets: [[300_000, '2026-11-15T10:20:30Z']] },
  { tag: 'epsilon', volume: 5e6, markets: [[300_000, '2026-11-15T10:20:30Z']] },
  { tag: 'zeta', volume: 4e6, markets: [[300_000, '2026-11-15T10:20:30Z']] },
  { tag: 'eta', volume: 3e6, markets: [[300_000, '2026-11-15T10:20:30Z']] },
];

const alphaFills = (): unknown[] => [
  fillRow(addr(1), '2026-11-19T10:40:00Z', 'BUY', 0, 1500),
  fillRow(addr(2), '2026-11-19T11:05:00Z', 'SELL', 1, 800),
  fillRow(addr(1), '2026-11-19T12:10:00Z', 'BUY', 1, 600),
  fillRow(addr(3), '2026-11-19T12:30:00Z', 'BUY', 0, 9000),
  fillRow(addr(2), '2026-11-21T08:00:00Z', 'BUY', 0, 700),
];

const cfg = (extra: Partial<Config> = {}): Config => ({
  specs: base,
  gdelt: {
    alpha: {
      spike: '2026-11-20',
      headline: 'Alpha thing happens, wire says',
      seen: '20261120T093000Z',
    },
    beta: 'quiet',
    gamma: 'fail',
    delta: 'quiet',
    epsilon: { spike: '2026-11-22', headline: 'Something else entirely', seen: '20261122T101500Z' },
    zeta: { spike: '2026-11-22', headline: 'zeta rises', seen: '20261122T101500Z' },
    eta: 'quiet',
  },
  fills: (cond) => (cond.startsWith('0x10') ? alphaFills() : []),
  ...extra,
});

const run = async (c: Config) =>
  buildMonth(world(c), { days: 30, asOf: ASOF, log: () => undefined });

describe('buildMonth, end to end on recorded-style answers', () => {
  it('shows the story that has everything, and says why the others are not shown', async () => {
    const { data, report } = await run(cfg());
    expect(data.stories.map((s) => s.name)).toEqual(['Alpha']);
    expect(report.examined.map((e) => [e.name, e.why])).toEqual([
      ['Alpha', null],
      ['Beta', 'no market with $100k volume'],
      ['Gamma', "GDELT didn't answer"],
      ['Delta', 'no coverage spike'],
      ['Epsilon', 'no article with the query in its headline'],
      ['Zeta', 'no fills of $500+'],
    ]);
    expect(data.coverage.missing).toEqual(['Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta']);
    expect(data.coverage.why).toBe(
      "Beta: no market with $100k volume. Gamma: GDELT didn't answer. Delta: no coverage spike. Epsilon: no article with the query in its headline. Zeta: no fills of $500+. 1 smaller story (Eta) ranked below the top 6 by volume.",
    );
  });

  it('never says "no coverage spike" for a story GDELT did not answer', async () => {
    const { data } = await run(cfg());
    expect(data.coverage.why).not.toMatch(/Gamma: no coverage spike/);
  });

  it('writes a month the board accepts, with no address and nothing finer than the hour', async () => {
    const { data } = await run(cfg());
    expect(problems(data)).toEqual([]);
    expect(JSON.stringify(data)).not.toMatch(ADDRESS);
    const parsed = parseMonth(JSON.parse(JSON.stringify(data)) as unknown);
    expect(parsed.stories).toHaveLength(1);
    expect(data.generated).toBe('2026-12-04T12:00:00+00:00');
  });

  it('puts the rules in the file as sentences, and the numbers the rail line reads', async () => {
    const { data } = await run(cfg());
    expect(data.rules.refresh).toEqual({ days: 30, minEventUsd: 250_000, maxStories: 6 });
    expect(data.rules.fillMinUsd).toBe(500);
    expect(data.rules.candidates).toMatch(/last 30 days/);
    expect(data.rules.notNews).toMatch(/scheduled or price-ladder markets/);
    expect(data.rules.stories).toMatch(/at most 25/);
    expect(data.rules.privacy).toMatch(/no address is stored/);
  });

  it('measures a market against the first spike after it opened, and a later market against none', async () => {
    const { data } = await run(cfg());
    const story = data.stories[0];
    expect(story?.news.map((n) => [n.id, n.firstSeen, n.source?.domain])).toEqual([
      ['d20261120', '2026-11-20T09:00:00+00:00', 'wire.example'],
    ]);
    const [m1, m2] = story?.markets ?? [];
    expect(m1?.news).toBe('d20261120');
    // The price jumped at 05:00, before GDELT's 09:00: the anchor is the jump.
    expect(m1?.anchor).toEqual({
      at: '2026-11-20T05:00:00+00:00',
      kind: 'price',
      gdeltAt: '2026-11-20T09:00:00+00:00',
      moveRule: 0.3,
    });
    // The second market opened on Nov 25, after the only spike.
    expect(m2?.news).toBeNull();
    expect(m2?.anchor).toBeNull();
    expect(m2?.beforeNews).toBeNull();
  });

  it('builds the first market’s rows: opening hour, labels in order of first appearance, side from action', async () => {
    const { data } = await run(cfg());
    const m1 = data.stories[0]?.markets[0];
    expect(m1?.opened).toBe('2026-11-15T10:00:00+00:00');
    expect(m1?.id).toBe('0x10000000000'.slice(0, 12));
    expect(m1?.url).toBe('https://polymarket.com/event/alpha-event');
    // Fills from addr(3), whose first activity is months old, are counted but not fresh.
    expect(m1?.fills).toBe(5);
    expect(
      m1?.freshTrades.map((t) => [
        t.t.slice(5, 13),
        t.wallet,
        t.action,
        t.shares,
        t.side,
        t.usd,
        t.beforeNews,
      ]),
    ).toEqual([
      ['11-19T10', 'W1', 'bought', 'YES', 'YES', 1500, true],
      ['11-19T11', 'W2', 'sold', 'NO', 'YES', 800, true],
      ['11-19T12', 'W1', 'bought', 'NO', 'NO', 600, true],
      ['11-21T08', 'W2', 'bought', 'YES', 'YES', 700, false],
    ]);
    expect(m1?.beforeNews).toMatchObject({ freshYes72h: 2300, freshNo72h: 600 });
    // The window runs from the opening hour to 3 days after the anchor, within the series.
    expect(m1?.hourly[0]?.t).toBe('2026-11-15T10:00:00+00:00');
    expect(m1?.hourly.at(-1)?.t).toBe('2026-11-23T05:00:00+00:00');
  });

  it('passes the board’s own asserts on what it built', async () => {
    const { data } = await run(cfg());
    const results = monthAsserts(
      parseMonth(JSON.parse(JSON.stringify(data)) as unknown),
      Infinity,
      {
        news: [],
        settledShown: [],
        texts: [],
      },
    );
    expect(results.filter((r) => !r.pass)).toEqual([]);
  });

  it('refuses to hand back a file when Gamma does not answer', async () => {
    const w = world(cfg());
    w.events = () => Promise.resolve({ ok: false, error: 'HTTP 503' });
    await expect(buildMonth(w, { days: 30, asOf: ASOF, log: () => undefined })).rejects.toThrow(
      /Gamma did not answer/,
    );
  });
});

describe('a query GDELT will not run', () => {
  it('says so, and does not count it as GDELT not answering', async () => {
    const calls = { timeline: [] as string[] };
    const c = cfg({
      calls,
      specs: base.map((s) => ({
        ...s,
        markets: [[300_000, '2026-11-15T10:20:30Z']] as Array<[number, string]>,
      })),
    });
    const w = world(c);
    const real = w.timeline;
    // The first three stories' queries are refused; the stories after them are still tried.
    w.timeline = (q, a, b) =>
      calls.timeline.length < 3
        ? (calls.timeline.push(q),
          Promise.resolve({ ok: false, error: 'refused: too short', refused: true }))
        : real(q, a, b);
    const { report } = await buildMonth(w, { days: 30, asOf: ASOF, log: () => undefined });
    expect(report.examined.slice(0, 3).map((e) => e.why)).toEqual([
      'GDELT refused the query',
      'GDELT refused the query',
      'GDELT refused the query',
    ]);
    // A refusal is an answer: the fourth story was still asked about.
    expect(report.examined[3]?.why).not.toBe("GDELT didn't answer");
  });
  it('does not ask GDELT at all when every phrase is too short for it', async () => {
    const asked: string[] = [];
    const c = cfg();
    c.specs = [
      {
        tag: 'faa',
        volume: 9e6,
        markets: [[500_000, '2026-11-15T10:20:30Z']],
      },
    ];
    c.gdelt = { faa: { spike: '2026-11-20', headline: 'Ground news', seen: '20261120T093000Z' } };
    const w = world(c);
    const real = w.timeline;
    w.timeline = (q, a, b) => {
      asked.push(q);
      return real('"faa"', a, b);
    };
    const { report } = await buildMonth(w, { days: 30, asOf: ASOF, log: () => undefined });
    // "faa" is 3 characters: nothing is left to ask, so GDELT is not asked at all.
    expect(asked).toEqual([]);
    expect(report.examined[0]?.why).toBe('GDELT refused the query');
  });
});

describe('when GDELT keeps saying no', () => {
  it('stops asking after two stories in a row, and says "GDELT didn\'t answer" for all of them', async () => {
    const calls = { timeline: [] as string[] };
    const c = cfg({
      calls,
      gdelt: {
        alpha: 'fail',
        beta: 'fail',
        gamma: 'fail',
        delta: 'fail',
        epsilon: 'fail',
        zeta: 'fail',
        eta: 'fail',
      },
      specs: base.map((s) => ({
        ...s,
        markets: [[300_000, '2026-11-15T10:20:30Z']] as Array<[number, string]>,
      })),
    });
    const { data, report } = await run(c);
    expect(GDELT_GIVE_UP).toBe(2);
    expect(calls.timeline).toHaveLength(2);
    expect(data.stories).toEqual([]);
    expect(report.examined.every((e) => e.why === "GDELT didn't answer")).toBe(true);
    expect(data.coverage.why).toContain("Alpha: GDELT didn't answer. Beta: GDELT didn't answer.");
  });

  it('starts counting again after a story that was answered', async () => {
    const calls = { timeline: [] as string[] };
    const c = cfg({
      calls,
      gdelt: {
        alpha: 'fail',
        beta: 'quiet',
        gamma: 'fail',
        delta: 'fail',
        epsilon: 'fail',
        zeta: 'fail',
        eta: 'fail',
      },
      specs: base.map((s) => ({
        ...s,
        markets: [[300_000, '2026-11-15T10:20:30Z']] as Array<[number, string]>,
      })),
    });
    await run(c);
    // alpha fails, beta answers (quiet), gamma and delta fail, the rest are not tried.
    expect(calls.timeline).toHaveLength(4);
  });
});

describe('settlement', () => {
  const m = (closed: boolean, prices: number[], closedTime: string | null) =>
    ({ closed, prices, closedTime }) as Parameters<typeof settlement>[0];
  it('reads a closed market with a decisive price as settled, at the time Gamma wrote', () => {
    expect(settlement(m(true, [1, 0], '2026-11-23 21:20:37.733905+00'))).toEqual({
      outcome: 'YES',
      settledAt: at('2026-11-23T21:20:37.733Z'),
    });
    expect(settlement(m(true, [0, 1], '2026-11-23 21:20:37+00')).outcome).toBe('NO');
  });
  it('leaves an open market, and a closed one with no clear outcome, open', () => {
    expect(settlement(m(false, [0.4, 0.6], null))).toEqual({ outcome: null, settledAt: null });
    expect(settlement(m(true, [0.5, 0.5], '2026-11-23 21:20:37+00')).outcome).toBeNull();
    expect(settlement(m(true, [1, 0], null)).outcome).toBeNull();
  });
});
