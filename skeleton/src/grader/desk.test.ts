import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { loadBoardData } from './load.js';
import {
  ADVICE,
  computeAsserts,
  fmtSigned,
  fmtUsd,
  leadSignature,
  maxGapHour,
  movingList,
  recomputeBrier,
  recordSummary,
  sixHourChanges,
  tickerNumbers,
  walletSignature,
  wireRows,
} from './desk.js';
import type { ReplayHour } from './types.js';

const data = loadBoardData();
const hours = data.replay?.hours ?? [];
const START = hours[0]?.hour ?? '';

const hour = (over: Partial<ReplayHour> = {}): ReplayHour => ({
  hour: '2026-02-20T00:00:00+00:00',
  market: 0.2,
  fused: 0.22,
  gap: 0.02,
  fresh_wallet_usd_72h: 5_000,
  wallet_fired: false,
  fit_at: '2026-02-15T00:00:00+00:00',
  model: 'M2W',
  ...over,
});

describe('formatting', () => {
  it('formats USD and signed points', () => {
    expect(fmtUsd(224_456)).toBe('$224k');
    expect(fmtUsd(1_250_000)).toBe('$1.3M');
    expect(fmtUsd(950)).toBe('$950');
    expect(fmtSigned(2.14)).toBe('+2.1');
    expect(fmtSigned(-0.4)).toBe('−0.4');
  });
});

describe('tickerNumbers (real replay)', () => {
  it('has the data it needs', () => {
    expect(hours.length).toBeGreaterThan(100);
  });

  it('at hour 0: one hour, wallets over the line, brier from the models', () => {
    const t = tickerNumbers(hours, 0, [20, 122], data.models);
    expect(t.hoursSoFar).toBe(1);
    expect(t.walletsUsd).toBe(224_456);
    expect(t.walletsLit).toBe(true);
    expect(t.firedHours).toBe(1);
    expect(t.connectionHours).toBe(1);
    expect(t.notes).toBe(0);
    expect(t.brierMarket?.toFixed(4)).toBe('0.1975');
    expect(t.brierOurs?.toFixed(4)).toBe('0.2261');
  });

  it('counts notes up to the playhead and keeps the max gap monotone', () => {
    let prev = -Infinity;
    for (let p = 0; p <= hours.length; p += 5) {
      const t = tickerNumbers(hours, p, [20, 122], data.models);
      expect(t.maxGapPts).toBeGreaterThanOrEqual(prev);
      prev = t.maxGapPts;
      expect(t.firedHours).toBeLessThanOrEqual(t.hoursSoFar);
      expect(t.connectionHours).toBeLessThanOrEqual(t.firedHours);
    }
    expect(tickerNumbers(hours, 21, [20, 122]).notes).toBe(1);
    expect(tickerNumbers(hours, 200, [20, 122]).notes).toBe(2);
  });

  it('max gap so far points at the largest gap up to the playhead', () => {
    const t = tickerNumbers(hours, hours.length - 1, []);
    const best = Math.max(...hours.map((h) => (h.fused - h.market) * 100));
    expect(t.maxGapPts).toBeCloseTo(best, 9);
    expect(t.maxGapHour).toBe(maxGapHour(hours));
  });
});

describe('sixHourChanges and signatures', () => {
  it('has no change at hour 0', () => {
    const c = sixHourChanges(hours, 0);
    expect(c.tells.direction).toBe(0);
    expect(c.market.text).toBe('');
  });

  it('shows an arrow and size for a real move', () => {
    const hs = [
      hour({ market: 0.1, fused: 0.1 }),
      ...Array(5).fill(hour()),
      hour({ market: 0.175, fused: 0.2 }),
    ];
    const c = sixHourChanges(hs, 6);
    expect(c.market).toEqual({ text: '▲ 7.5 pts', direction: 1 });
    expect(c.tells).toEqual({ text: '▲ 10 pts', direction: 1 });
  });

  it('the lead signature changes only on a whole point or a fire', () => {
    const a = leadSignature(hour({ fused: 0.2201, market: 0.2 }));
    expect(leadSignature(hour({ fused: 0.2249, market: 0.2 }))).toBe(a);
    expect(leadSignature(hour({ fused: 0.2301, market: 0.2 }))).not.toBe(a);
    expect(leadSignature(hour({ fused: 0.2201, fresh_wallet_usd_72h: 20_000 }))).not.toBe(a);
  });

  it('the wallet signature steps by 25 %, not by dollars', () => {
    const w = (v: number): string => walletSignature(hour({ fresh_wallet_usd_72h: v }));
    expect(w(100_000)).toBe(w(101_000));
    expect(w(100_000)).not.toBe(w(130_000));
  });
});

describe('movingList', () => {
  const ids = { lead: 'iran', wallets: 'iran.wallets.poly' };

  it('returns at most four, ranked by relative size', () => {
    for (let p = 0; p <= hours.length; p += 7) {
      const list = movingList(hours, [], p, ids);
      expect(list.length).toBeLessThanOrEqual(4);
      for (let i = 1; i < list.length; i++) {
        expect((list[i - 1]?.rel ?? 0) >= (list[i]?.rel ?? 0)).toBe(true);
      }
    }
  });

  it('ranks a big wallet jump first and sends it to the wallet node', () => {
    const hs = Array.from({ length: 8 }, (_, i) =>
      hour({ fresh_wallet_usd_72h: i === 7 ? 300_000 : 100_000 }),
    );
    const list = movingList(hs, [], 7, ids);
    expect(list[0]).toMatchObject({ title: 'Fresh wallets 72 h', go: ids.wallets, direction: 1 });
    expect(list[0]?.value).toBe('▲ $200k');
  });

  it('shows — for a quiet row and counts press notes in the last 24 h', () => {
    const hs = Array.from({ length: 30 }, () => hour());
    const list = movingList(hs, [{ p: 20 }, { p: 2 }], 29, ids);
    expect(list.find((x) => x.title === 'Market')?.value).toBe('—');
    expect(list.find((x) => x.title === 'Press, 24 h')?.value).toBe('1');
  });

  it('is empty without a replay', () => {
    expect(movingList([], [], 0, ids)).toEqual([]);
  });
});

describe('wireRows', () => {
  const notes = [
    { p: 20, text: 'press report', press: true, inScope: true },
    { p: 30, text: 'elsewhere', press: false, inScope: false },
    { p: 150, text: 'future', press: false, inScope: true },
  ];

  it('lists only the last 48 h, newest first', () => {
    const rows = wireRows({ hours, graded: true, playhead: 100, notes: [], nodes: [] });
    const hs = rows.map((r) => r.h ?? -1);
    expect(Math.min(...hs)).toBe(53);
    expect(Math.max(...hs)).toBe(100);
    expect(hs).toEqual([...hs].sort((a, b) => b - a));
    expect(rows.filter((r) => r.kind === 'Reading')).toHaveLength(48);
  });

  it('puts fused before reading within an hour and marks fires', () => {
    const rows = wireRows({ hours, graded: true, playhead: 100, notes: [], nodes: [] });
    const at = rows.filter((r) => r.h === 100).map((r) => r.kind);
    expect(at.indexOf('Fused')).toBeLessThan(at.indexOf('Reading'));
  });

  it('adds fires only when the connection line is crossed', () => {
    const hs = [hour({ fresh_wallet_usd_72h: 90_000 }), hour({ fresh_wallet_usd_72h: 110_000 })];
    const rows = wireRows({ hours: hs, graded: true, playhead: 1, notes: [], nodes: [] });
    const fires = rows.filter((r) => r.kind === 'Fire');
    expect(fires).toHaveLength(1);
    expect(fires[0]).toMatchObject({ h: 1, state: 'Fired', ai: true });
  });

  it('includes in-scope notes at or before the playhead only', () => {
    const rows = wireRows({ hours, graded: true, playhead: 100, notes, nodes: [] });
    const n = rows.filter((r) => r.kind === 'Press' || r.kind === 'Note');
    expect(n.map((r) => r.name)).toEqual(['press report']);
  });

  it('an ungraded question lists its nodes with their state', () => {
    const rows = wireRows({
      hours: [],
      graded: false,
      playhead: 0,
      notes: [],
      nodes: [{ name: 'WA ESD', state: 'Collecting' }],
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: 'Node', h: null, state: 'Collecting' });
  });
});

describe('recordSummary (real walk-forward)', () => {
  const rec = recordSummary(data.walkForward.markets, data.walkForward.rows);

  it('covers every settled market and every row', () => {
    expect(rec.markets).toHaveLength(96);
    expect(rec.rows).toBe(318);
    expect(rec.markets.reduce((s, m) => s + m.rows, 0)).toBe(318);
    expect(rec.yes).toBe(31);
  });

  it('counts better and worse only past the epsilon', () => {
    expect(rec.better + rec.worse).toBeLessThanOrEqual(96);
    expect(rec.markets.filter((m) => m.delta < -5e-4)).toHaveLength(rec.better);
    expect(rec.markets.filter((m) => m.delta > 5e-4)).toHaveLength(rec.worse);
  });

  it('bins reliability by fifths and keeps every row', () => {
    for (const bins of [rec.reliability.market, rec.reliability.ours]) {
      expect(bins.length).toBeLessThanOrEqual(5);
      expect(bins.reduce((s, b) => s + b.n, 0)).toBe(318);
      for (const b of bins) {
        expect(b.observed).toBeGreaterThanOrEqual(0);
        expect(b.observed).toBeLessThanOrEqual(1);
      }
    }
  });

  it('recomputes the leaderboard Brier scores from the rows', () => {
    const keys = ['pMarket', 'm1', 'm2w'] as const;
    const model = ['M0', 'M1', 'M2W'] as const;
    keys.forEach((k, i) => {
      const m = data.models?.find((x) => x.key === model[i]);
      expect(recomputeBrier(data.walkForward.rows, k).toFixed(4)).toBe(m?.brier.toFixed(4));
    });
    expect(recomputeBrier(data.walkForward.rows, 'pMarket').toFixed(4)).toBe('0.1975');
  });
});

describe('computeAsserts', () => {
  const base = {
    hours,
    replayStart: START,
    playhead: 100,
    litShown: (h: number): boolean => {
      const r = hours[h];
      return r !== undefined && (r.wallet_fired || r.fused - r.market >= 0.05);
    },
    shownNoteHours: [20],
    inputs: [{ listed: 3, distinct: 3 }],
    zeroWeightDimmed: [true, true],
    rows: data.walkForward.rows,
    models: data.models,
    texts: ['US strikes Iran by February 28, 2026?', 'Tankers'],
  };

  it('passes on the real data and reports counts', () => {
    const r = computeAsserts(base);
    expect(r.map((x) => x.label)).toEqual([
      'Fit before each hour',
      'Lit only at gap ≥ 5',
      'No note past playhead',
      'Inputs counted once',
      'Weight 0 is dimmed',
      'Brier recomputed from rows',
      'No trading advice',
    ]);
    expect(r.every((x) => x.pass)).toBe(true);
    expect(r[0]?.count).toBe(101);
    expect(r[5]?.count).toBe(318);
  });

  it('fails the fit check when a model was fit after the hour', () => {
    const bad = hours.map((h, i) => (i === 3 ? { ...h, fit_at: '2026-03-01T00:00:00+00:00' } : h));
    const r = computeAsserts({ ...base, hours: bad });
    expect(r.find((x) => x.label === 'Fit before each hour')?.pass).toBe(false);
  });

  it('fails when the board lights a cell the gap does not justify', () => {
    // Hour 0 has $224k of fresh-wallet money: the board must light it.
    const r = computeAsserts({ ...base, playhead: 0, litShown: () => false });
    expect(r.find((x) => x.label.startsWith('Lit only'))?.pass).toBe(false);
  });

  it('fails when a note past the playhead is listed', () => {
    const r = computeAsserts({ ...base, shownNoteHours: [20, 150] });
    expect(r.find((x) => x.label === 'No note past playhead')?.pass).toBe(false);
  });

  it('fails on a double-counted input and an undimmed weight-0 cell', () => {
    const r = computeAsserts({
      ...base,
      inputs: [{ listed: 3, distinct: 2 }],
      zeroWeightDimmed: [true, false],
    });
    expect(r.find((x) => x.label === 'Inputs counted once')?.pass).toBe(false);
    expect(r.find((x) => x.label === 'Weight 0 is dimmed')?.pass).toBe(false);
  });

  it('fails when the leaderboard does not match the rows', () => {
    const models = data.models?.map((m) => (m.key === 'M2W' ? { ...m, brier: 0.3 } : m));
    const r = computeAsserts({ ...base, models });
    expect(r.find((x) => x.label.startsWith('Brier'))?.pass).toBe(false);
  });

  it('fails on advice and passes every text the data prints', () => {
    const r = computeAsserts({ ...base, texts: ['You should buy now'] });
    expect(r.find((x) => x.label === 'No trading advice')?.pass).toBe(false);
    const printed = [
      ...(data.notes ?? []).map((n) => n.text),
      ...Object.values(data.tells).flatMap((t) => [t.rule ?? '', t.why ?? '', t.leadsPrice ?? '']),
      ...data.walkForward.markets.map((m) => m.question),
      data.replay?.question ?? '',
    ];
    expect(printed.filter((t) => ADVICE.test(t))).toEqual([]);
  });

  it('omits the replay and Brier checks on a board with no data', () => {
    const r = computeAsserts({
      hours: [],
      replayStart: undefined,
      playhead: 0,
      litShown: () => false,
      shownNoteHours: [],
      inputs: [],
      zeroWeightDimmed: [],
      rows: undefined,
      models: undefined,
      texts: [],
    });
    expect(r.map((x) => x.label)).toEqual([
      'No note past playhead',
      'Inputs counted once',
      'Weight 0 is dimmed',
      'No trading advice',
    ]);
  });

  it('property: the advice check agrees with the regex', () => {
    fc.assert(
      fc.property(fc.string(), (t) => {
        const r = computeAsserts({ ...base, texts: [t] });
        return r.find((x) => x.label === 'No trading advice')?.pass === !ADVICE.test(t);
      }),
    );
  });
});
