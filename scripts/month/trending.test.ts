import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseTrending, trendingOk } from '../../skeleton/src/month/trending.js';
import type { Got } from './build.js';
import { NO_NEWS_NOTE, buildTrending } from './trending.js';
import type { TrendWorld } from './trending.js';
import { ADDRESS, assertClean, problems } from './privacy.js';

const here = dirname(fileURLToPath(import.meta.url));
const load = (name: string): unknown =>
  JSON.parse(readFileSync(join(here, '__fixtures__', name), 'utf8')) as unknown;
const ok = <T>(value: T): Got<T> => ({ ok: true, value });

const gamma = load('gamma-dec4.json') as {
  events: Array<{ id: string; tags: Array<{ slug: string }> }>;
  tagCounts: Record<string, number>;
};
const trades = load('trades-faa.json') as { data: unknown[] };
const first = load('first-activity.json') as Record<string, number | null>;
const ASOF = Date.parse('2026-12-04T23:59:59Z');
/** The recorded FAA fills are from Nov 13–14: a window that ends then holds them. */
const FAA_ASOF = Date.parse('2026-11-16T00:00:00Z');

/**
 * The 2,000 events Gamma returned on Dec 4: the 26 kept ones as recorded, and
 * the others as small sports events that carry the same tags, so every tag is
 * carried as often as it was (the rare-tag rule counts over all of them).
 */
function allEvents(): unknown[] {
  const carried = new Map<string, number>();
  for (const e of gamma.events)
    for (const t of e.tags) carried.set(t.slug, (carried.get(t.slug) ?? 0) + 1);
  const filler: unknown[] = [];
  for (const [slug, n] of Object.entries(gamma.tagCounts)) {
    for (let i = carried.get(slug) ?? 0; i < n; i++) {
      filler.push({
        id: `f-${slug}-${i.toString()}`,
        slug: `f-${slug}-${i.toString()}`,
        title: 'filler',
        startDate: '2026-11-20T00:00:00Z',
        volume: 1,
        tags: [
          { slug, label: slug },
          { slug: 'sports', label: 'Sports' },
        ],
        markets: [],
      });
    }
  }
  return [...gamma.events, ...filler];
}

/** Every other recorded wallet is made new: its first activity an hour before its first fill. */
const firstActivity = (() => {
  const out = new Map<string, number | null>();
  const rows = trades.data as Array<{ proxy_wallet: string; timestamp: number }>;
  const wallets = [...new Set(rows.map((r) => r.proxy_wallet))];
  wallets.forEach((w, i) => {
    const earliest = Math.min(...rows.filter((r) => r.proxy_wallet === w).map((r) => r.timestamp));
    out.set(w, i % 2 === 0 ? earliest - 3600 : (first[w] ?? null));
  });
  return out;
})();

/** The recorded answers as a world: every market's fills are the recorded FAA ones. GDELT is not part of it. */
function world(calls: string[] = []): TrendWorld {
  return {
    events: () => {
      calls.push('events');
      return Promise.resolve(ok(allEvents()));
    },
    fills: (cond) => {
      calls.push(`fills ${cond}`);
      return Promise.resolve(ok(trades.data));
    },
    firstActivity: (w) => Promise.resolve(ok(firstActivity.get(w) ?? null)),
    // Every market: 30% until Nov 25, then 62%, sampled each hour at :20.
    prices: (token, from, to) => {
      calls.push(`prices ${token}`);
      const out: Array<{ t: number; p: number }> = [];
      for (let t = Math.floor(from / 3600) * 3600 + 1200; t < to; t += 3600) {
        out.push({ t, p: t >= JUMP / 1000 ? 0.62 : 0.3 });
      }
      return Promise.resolve(ok(out));
    },
  };
}

const JUMP = Date.parse('2026-11-25T00:00:00Z');

const run = (w = world(), asOf = FAA_ASOF) =>
  buildTrending(w, { days: 30, asOf, log: () => undefined });

describe('month:refresh --no-news', () => {
  it('asks for events, fills and first activity, and never for news or prices', async () => {
    const calls: string[] = [];
    await run(world(calls));
    expect(calls[0]).toBe('events');
    expect(
      calls.every((c) => c === 'events' || c.startsWith('fills ') || c.startsWith('prices ')),
    ).toBe(true);
    expect(calls.some((c) => c.startsWith('prices '))).toBe(true);
    const w = world() as TrendWorld & { timeline?: unknown; articles?: unknown };
    expect(w.timeline).toBeUndefined();
    expect(w.articles).toBeUndefined();
  });

  it('finds the same six stories by rule, with their markets', async () => {
    const d = await run(world(), ASOF);
    expect(d.stories.map((s) => [s.id, s.name, s.events])).toEqual([
      ['jensen-huang', 'Jensen Huang', 10],
      ['iran-ceasefire', 'Iran Ceasefire', 2],
      ['ground-stop', 'Ground Stop', 4],
      ['anthropic-ipo', 'Anthropic IPO', 3],
      ['rubio', 'Rubio', 1],
      ['russia-x-ukraine-energy-ceasefire', 'Russia x Ukraine energy ceasefire', 1],
    ]);
    expect(d.stories.map((s) => s.markets.length)).toEqual([4, 4, 4, 4, 3, 3]);
    expect(d.stories[0]?.volumeUsd).toBe(54_625_234);
  });

  it('counts fills in the last 30 days, ending at --until, and only from the market’s opening', async () => {
    const late = await run(world(), ASOF);
    expect(late.window).toEqual({
      days: 30,
      from: '2026-11-04T23:00:00+00:00',
      to: '2026-12-04T23:00:00+00:00',
    });
    expect(late.generated).toBe('2026-12-04T23:00:00+00:00');
    const d = await run();
    expect(d.window).toEqual({
      days: 30,
      from: '2026-10-17T00:00:00+00:00',
      to: '2026-11-16T00:00:00+00:00',
    });
    const faa = d.stories
      .flatMap((s) => s.markets)
      .find((m) => m.question.startsWith('Will the FAA'));
    expect(faa?.fills).toBe((trades.data as unknown[]).length);
    // A window that ends before the recorded fills holds none of them.
    const early = await run(world(), Date.parse('2026-11-12T00:00:00Z'));
    const none = early.stories
      .flatMap((s) => s.markets)
      .find((m) => m.question.startsWith('Will the FAA'));
    expect(none?.fills ?? 0).toBe(0);
  });

  it('adds up new-wallet money by side, and keeps the three largest new-wallet fills, largest first', async () => {
    const d = await run();
    for (const s of d.stories) {
      for (const m of s.markets) {
        expect(m.largest.length).toBeLessThanOrEqual(3);
        expect(m.largest.length).toBeLessThanOrEqual(m.newWallet.fills);
        for (let i = 1; i < m.largest.length; i++) {
          expect(m.largest[i - 1]?.usd ?? 0).toBeGreaterThanOrEqual(m.largest[i]?.usd ?? 0);
        }
        for (const f of m.largest) {
          expect(f.usd % 10).toBe(0);
          expect(f.t).toMatch(/T\d\d:00:00\+00:00$/);
        }
      }
    }
    expect(trendingOk(d)).toBe(true);
  });

  it('labels wallets T1, T2… in order of first appearance, never W', async () => {
    const d = await run();
    const labels = d.stories.flatMap((s) =>
      s.markets.flatMap((m) => m.largest.map((f) => f.wallet)),
    );
    expect(labels.length).toBeGreaterThan(0);
    expect(labels.every((l) => /^T\d+$/.test(l))).toBe(true);
    expect(labels[0]).toBe('T1');
    const seen: number[] = [];
    for (const l of labels) {
      const n = Number(l.slice(1));
      if (!seen.includes(n)) seen.push(n);
    }
    expect(seen).toEqual(seen.map((_, i) => i + 1));
  });

  it('says there are no news times, and why, and writes the rules as sentences', async () => {
    const d = await run();
    expect(d.news).toEqual({ measured: false, note: NO_NEWS_NOTE });
    expect(d.rules.days).toBe(30);
    expect(d.rules.minEventUsd).toBe(250_000);
    expect(d.rules.stories).toMatch(/share a rare tag/);
    expect(d.rules.privacy).toMatch(/T1, T2…/);
  });

  it('passes the privacy guard and the parser, and holds no address', async () => {
    const d = await run();
    expect(problems(d)).toEqual([]);
    expect(() => assertClean(d)).not.toThrow();
    expect(JSON.stringify(d)).not.toMatch(ADDRESS);
    expect(() => parseTrending(JSON.parse(JSON.stringify(d)) as unknown)).not.toThrow();
  });

  it('refuses to write when an address or an exact time would get through', async () => {
    const d = await run();
    const leaked = structuredClone(d);
    const m = leaked.stories[0]?.markets[0];
    if (m !== undefined) m.opened = '2026-11-11T22:57:17+00:00';
    expect(() => assertClean(leaked)).toThrow(/finer than the hour/);
    const addr = structuredClone(d);
    const f = addr.stories.flatMap((s) => s.markets.flatMap((x) => x.largest))[0];
    if (f !== undefined) f.wallet = `0x${'ab'.repeat(20)}`;
    expect(() => assertClean(addr)).toThrow(/address/);
    expect(() => parseTrending(JSON.parse(JSON.stringify(addr)) as unknown)).toThrow(
      /never an address/,
    );
  });

  it('fails when Gamma does not answer', async () => {
    const w = world();
    w.events = () => Promise.resolve({ ok: false, error: 'HTTP 503' });
    await expect(run(w)).rejects.toThrow(/Gamma did not answer/);
  });
});

describe('the window before the first big price move', () => {
  it('is found from the prices, and measured as the hand-checked markets are', async () => {
    const d = await run(world(), ASOF);
    const all = d.stories.flatMap((s) => s.markets);
    expect(all.every((m) => 'priceMove' in m)).toBe(true);
    const moved = all.filter((m) => m.priceMove !== null && m.priceMove !== undefined);
    expect(moved.length).toBeGreaterThan(0);
    expect(all.length - moved.length).toBeGreaterThan(0);
    for (const m of moved) {
      const pm = m.priceMove as { at: string; from: number; to: number };
      // The first hour the 72-hour change reaches 30 points: 72 h after the jump began, the
      // change is 32 points; it is first seen at the jump itself.
      expect(pm.at).toBe('2026-11-25T00:00:00+00:00');
      expect([pm.from, pm.to]).toEqual([0.3, 0.62]);
      // Settled NO: a move up is not toward the outcome.
      expect(m.outcome).not.toBe('NO');
      expect(m.beforeMove?.pAt72hBefore).toBe(0.3);
      expect(m.beforeMove?.pAt1hBefore).toBe(0.3);
      expect(m.baseline).not.toBeNull();
      expect(['little', 'quiet', 'empty', 'compared']).toContain(m.baseline?.state);
    }
    for (const m of all.filter((x) => x.priceMove === null)) {
      expect(m.beforeMove).toBeNull();
      expect(m.baseline).toBeNull();
    }
    expect(trendingOk(d)).toBe(true);
    expect(problems(d)).toEqual([]);
  });

  it('leaves the move out, not as "none", when the prices did not answer', async () => {
    const w = world();
    w.prices = () => Promise.resolve({ ok: false, error: 'HTTP 503' });
    const d = await run(w, ASOF);
    expect(d.stories.flatMap((s) => s.markets).every((m) => !('priceMove' in m))).toBe(true);
  });
});

describe('fixtures/omens/trending.json, as committed', () => {
  const text = readFileSync(join(here, '../../fixtures/omens/trending.json'), 'utf8');
  const raw = JSON.parse(text) as unknown;
  it('is valid, has no address and nothing finer than the hour', () => {
    expect(() => parseTrending(raw)).not.toThrow();
    expect(text).not.toMatch(ADDRESS);
    expect(problems(raw)).toEqual([]);
  });
  it('has no W label, so none collides with month.json’s', () => {
    expect(text).not.toMatch(/"W\d+"/);
    const d = parseTrending(raw);
    expect(
      d.stories
        .flatMap((s) => s.markets.flatMap((m) => m.largest))
        .every((f) => /^T\d+$/.test(f.wallet)),
    ).toBe(true);
  });
  it('has its fills add up to their totals', () => {
    expect(trendingOk(parseTrending(raw))).toBe(true);
  });
});
