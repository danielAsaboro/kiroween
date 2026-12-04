import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { loadBoardData } from './load.js';
import {
  ADVICE,
  fireLines,
  walletLine,
  walletsFired,
  fmtT,
  footerGroups,
  monthDay,
  fmtTLine,
  isLit,
  tankerLine,
  tankerSignature,
  tankersFired,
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
const LINES = fireLines(data.tells);
const WL = LINES.wallets;
const TL = LINES.tankers;

const hour = (over: Partial<ReplayHour> = {}): ReplayHour => ({
  hour: '2026-02-20T00:00:00+00:00',
  market: 0.2,
  fused: 0.22,
  gap: 0.02,
  fresh_wallet_usd_72h: 5_000,
  wallet_fired: false,
  tankers_day: null,
  tanker_T: null,
  fit_at: '2026-02-15T00:00:00+00:00',
  model: 'M2',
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
    const t = tickerNumbers(hours, 0, [20, 122], LINES, data.models);
    expect(t.hoursSoFar).toBe(1);
    expect(t.walletsUsd).toBe(224_456);
    expect(t.walletsLit).toBe(true);
    expect(t.firedHours).toBe(1);
    expect(t.connectionHours).toBe(1);
    expect(t.notes).toBe(0);
    expect(t.brierMarket?.toFixed(4)).toBe('0.1975');
    // The model in use is M2 (market + both omens).
    expect(t.brierOurs?.toFixed(4)).toBe('0.2258');
    expect(t.brierOurs).toBe(data.models?.find((m) => m.inUse === true)?.brier);
  });

  it('counts notes up to the playhead and keeps the max gap monotone', () => {
    let prev = -Infinity;
    for (let p = 0; p <= hours.length; p += 5) {
      const t = tickerNumbers(hours, p, [20, 122], LINES, data.models);
      expect(t.maxGapPts).toBeGreaterThanOrEqual(prev);
      prev = t.maxGapPts;
      expect(t.firedHours).toBeLessThanOrEqual(t.hoursSoFar);
      expect(t.connectionHours).toBeLessThanOrEqual(t.firedHours);
    }
    expect(tickerNumbers(hours, 21, [20, 122], LINES).notes).toBe(1);
    expect(tickerNumbers(hours, 200, [20, 122], LINES).notes).toBe(2);
  });

  it('max gap so far points at the largest gap up to the playhead', () => {
    const t = tickerNumbers(hours, hours.length - 1, [], LINES);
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
    const a = leadSignature(hour({ fused: 0.2201, market: 0.2 }), WL);
    expect(leadSignature(hour({ fused: 0.2249, market: 0.2 }), WL)).toBe(a);
    expect(leadSignature(hour({ fused: 0.2301, market: 0.2 }), WL)).not.toBe(a);
    expect(leadSignature(hour({ fused: 0.2201, fresh_wallet_usd_72h: 20_000 }), WL)).not.toBe(a);
  });

  it('the wallet signature steps by 25 %, not by dollars', () => {
    const w = (v: number): string => walletSignature(hour({ fresh_wallet_usd_72h: v }), WL);
    expect(w(100_000)).toBe(w(101_000));
    expect(w(100_000)).not.toBe(w(130_000));
  });
});

describe('movingList', () => {
  const ids = { lead: 'iran', wallets: 'iran.wallets.poly', tankers: 'iran.tankers.adsb' };

  it('returns at most four, ranked by relative size', () => {
    for (let p = 0; p <= hours.length; p += 7) {
      const list = movingList(hours, [], p, ids, LINES);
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
    const list = movingList(hs, [], 7, ids, LINES);
    expect(list[0]).toMatchObject({ title: 'Fresh wallets 72 h', go: ids.wallets, direction: 1 });
    expect(list[0]?.value).toBe('▲ $200k');
  });

  it('shows — for a quiet row and counts press notes in the last 24 h', () => {
    const hs = Array.from({ length: 30 }, () => hour());
    const list = movingList(hs, [{ p: 20 }, { p: 2 }], 29, ids, LINES);
    expect(list.find((x) => x.title === 'Market')?.value).toBe('—');
    expect(list.find((x) => x.title === 'Press, 24 h')?.value).toBe('1');
  });

  it('is empty without a replay', () => {
    expect(movingList([], [], 0, ids, LINES)).toEqual([]);
  });
});

describe('wireRows', () => {
  const notes = [
    { p: 20, text: 'press report', press: true, inScope: true },
    { p: 30, text: 'elsewhere', press: false, inScope: false },
    { p: 150, text: 'future', press: false, inScope: true },
  ];

  it('lists only the last 48 h, newest first', () => {
    const rows = wireRows({
      lines: LINES,
      hours,
      graded: true,
      playhead: 100,
      notes: [],
      nodes: [],
    });
    const hs = rows.map((r) => r.h ?? -1);
    expect(Math.min(...hs)).toBe(53);
    expect(Math.max(...hs)).toBe(100);
    expect(hs).toEqual([...hs].sort((a, b) => b - a));
    expect(rows.filter((r) => r.name.startsWith('Fresh-wallet'))).toHaveLength(48);
  });

  it('lists a tanker reading when the daily count changes, with its line', () => {
    const rows = wireRows({
      lines: LINES,
      hours,
      graded: true,
      playhead: 130,
      notes: [],
      nodes: [],
    });
    const t = rows.filter((r) => r.name.startsWith('KC-135'));
    // Window is hours 83..130: the day turns over at hour 96 and again at hour 120.
    expect(t.map((r) => r.h)).toEqual([120, 96, 83]);
    expect(t.map((r) => r.value)).toEqual(['T 5.2', 'T −1.2', 'T 0']);
    expect(t.map((r) => r.state)).toEqual(['Fired', 'Quiet', 'Quiet']);
    expect(t[0]?.line).toBe('T ≥ 2');
  });

  it('puts fused before reading within an hour and marks fires', () => {
    const rows = wireRows({
      lines: LINES,
      hours,
      graded: true,
      playhead: 100,
      notes: [],
      nodes: [],
    });
    const at = rows.filter((r) => r.h === 100).map((r) => r.kind);
    expect(at.indexOf('Fused')).toBeLessThan(at.indexOf('Reading'));
  });

  it('adds fires only when the connection line is crossed', () => {
    const hs = [hour({ fresh_wallet_usd_72h: 90_000 }), hour({ fresh_wallet_usd_72h: 110_000 })];
    const rows = wireRows({
      lines: LINES,
      hours: hs,
      graded: true,
      playhead: 1,
      notes: [],
      nodes: [],
    });
    const fires = rows.filter((r) => r.kind === 'Fire');
    expect(fires).toHaveLength(1);
    expect(fires[0]).toMatchObject({ h: 1, state: 'Fired', ai: true });
  });

  it('includes in-scope notes at or before the playhead only', () => {
    const rows = wireRows({ lines: LINES, hours, graded: true, playhead: 100, notes, nodes: [] });
    const n = rows.filter((r) => r.kind === 'Press' || r.kind === 'Note');
    expect(n.map((r) => r.name)).toEqual(['press report']);
  });

  it('an ungraded question lists its nodes with their state', () => {
    const rows = wireRows({
      lines: LINES,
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
    const column = { M0: 'pMarket', M1: 'm1', M2T: 'm2t', M2W: 'm2w', M2: 'm2' } as const;
    expect(data.models).toHaveLength(5);
    for (const m of data.models ?? []) {
      expect(recomputeBrier(data.walkForward.rows, column[m.key]).toFixed(4)).toBe(
        m.brier.toFixed(4),
      );
    }
    expect(
      (data.models ?? []).map((m) =>
        recomputeBrier(data.walkForward.rows, column[m.key]).toFixed(4),
      ),
    ).toEqual(['0.1975', '0.2196', '0.2194', '0.2261', '0.2258']);
  });
});

describe('computeAsserts', () => {
  const base = {
    hours,
    replayStart: START,
    playhead: 100,
    litShown: (h: number): boolean => {
      const r = hours[h];
      return r !== undefined && r.fused - r.market >= 0.05;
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
    // No hour of the replay reaches the 5-point lit line, so lighting any hour is wrong.
    const r = computeAsserts({ ...base, litShown: (h) => h === 3 });
    expect(r.find((x) => x.label.startsWith('Lit only'))?.pass).toBe(false);
  });

  it('fails when any one of the five leaderboard scores is off, including the tankers model', () => {
    for (const key of ['M0', 'M1', 'M2T', 'M2W', 'M2'] as const) {
      const models = data.models?.map((m) => (m.key === key ? { ...m, brier: m.brier + 0.01 } : m));
      const r = computeAsserts({ ...base, models });
      expect(r.find((x) => x.label.startsWith('Brier'))?.pass).toBe(false);
    }
  });

  it('fails when the leaderboard is missing a model', () => {
    const models = data.models?.filter((m) => m.key !== 'M2T');
    const r = computeAsserts({ ...base, models });
    expect(r.find((x) => x.label.startsWith('Brier'))?.pass).toBe(false);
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

describe('the re-graded fixture (tankers killed, M2 in use)', () => {
  it('uses M2 as the model, in the ticker, the replay and the leaderboard', () => {
    expect(data.models?.find((m) => m.inUse === true)?.key).toBe('M2');
    expect(new Set(hours.map((h) => h.model))).toEqual(new Set(['M2']));
    expect(data.headline?.value.toFixed(3)).toBe('-0.143');
    expect(data.headline?.ci95.map((v) => v.toFixed(3))).toEqual(['-0.233', '-0.068']);
  });

  it('never lights the lead question: the max gap stays under the 5-point line', () => {
    const t = tickerNumbers(hours, hours.length - 1, [], LINES);
    expect(fmtSigned(t.maxGapPts, 2)).toBe('+4.97');
    expect(fmtSigned(-0.456, 2)).toBe('−0.46');
    expect(t.maxGapPts).toBeLessThan(5);
    expect(t.maxGapPts.toFixed(2)).toBe('4.97');
    expect(hours[t.maxGapHour]?.hour).toBe('2026-02-24T00:00:00+00:00');
    expect(hours.some(isLit)).toBe(false);
  });

  it('tankers fire on Feb 20 and Feb 25 to 28, and only then', () => {
    const line = tankerLine(data.tells['tankers']?.rule);
    expect(line).toBe(2);
    const days = new Set(
      hours.filter((h) => tankersFired(h, line)).map((h) => h.hour.slice(0, 10)),
    );
    expect([...days].sort()).toEqual([
      '2026-02-20',
      '2026-02-25',
      '2026-02-26',
      '2026-02-27',
      '2026-02-28',
    ]);
    expect(hours[0]?.tanker_T).toBe(13);
    expect(tankersFired(hour({ tanker_T: null }), TL)).toBe(false);
  });

  it('reads the tankers line from the rule when the rule carries it', () => {
    expect(tankerLine('daily count vs median; fired at T >= 3')).toBe(3);
    expect(tankerLine('fired at ≥ 2.5')).toBe(2.5);
    // No rule, no line: nothing falls back to a typed-in number.
    expect(tankerLine('no line here')).toBeUndefined();
    expect(tankerLine(undefined)).toBeUndefined();
  });

  it('formats a T reading and its six-hour change', () => {
    expect(fmtT(13)).toBe('T 13');
    expect(fmtT(-1.1547)).toBe('T −1.2');
    expect(fmtT(null)).toBe('—');
    expect(fmtTLine(2)).toBe('T ≥ 2');
    const hs = [
      hour({ tanker_T: 1 }),
      ...Array(5).fill(hour({ tanker_T: 1 })),
      hour({ tanker_T: 5.2 }),
    ];
    expect(sixHourChanges(hs, 6).tankers).toEqual({ text: '▲ 4.2 T', direction: 1 });
    expect(sixHourChanges([hour()], 0).tankers.direction).toBe(0);
  });

  it('tanker flash signature changes on a fire or a whole step', () => {
    expect(tankerSignature(hour({ tanker_T: 1 }), TL)).toBe(
      tankerSignature(hour({ tanker_T: 1.2 }), TL),
    );
    expect(tankerSignature(hour({ tanker_T: 1 }), TL)).not.toBe(
      tankerSignature(hour({ tanker_T: 2 }), TL),
    );
    expect(tankerSignature(hour({ tanker_T: null }), TL)).toBe('');
  });

  it('ours in the record is M2, and the tape counts follow it', () => {
    const rec = recordSummary(data.walkForward.markets, data.walkForward.rows);
    const rows = data.walkForward.rows;
    const ours = rows.reduce((s, r) => s + (r.m2 - r.y) ** 2, 0) / rows.length;
    expect(ours.toFixed(4)).toBe('0.2258');
    const m = rec.markets[0];
    const first = rows.filter((r) => r.market === m?.id);
    expect(m?.brierOurs).toBeCloseTo(
      first.reduce((s, r) => s + (r.m2 - (m?.yes ? 1 : 0)) ** 2, 0) / first.length,
      12,
    );
  });
});

describe('fire lines come from the rule text, with no fallback', () => {
  it('reads both lines from the fixture', () => {
    expect(data.tells['fresh-wallets']?.rule).toContain('fired at >= $10k');
    expect(data.tells['tankers']?.rule).toContain('fired at T >= 2');
    expect(LINES).toEqual({ wallets: 10_000, tankers: 2 });
  });

  it('parses k and M units, commas and decimals', () => {
    expect(walletLine('x; fired at >= $10k')).toBe(10_000);
    expect(walletLine('x; fired at >= $1.5M')).toBe(1_500_000);
    expect(walletLine('x; fired at >= $2,500')).toBe(2500);
    expect(tankerLine('x; fired at T >= 2.5')).toBe(2.5);
    expect(tankerLine('x; fired at ≥ 3')).toBe(3);
  });

  it('gives undefined when the rule has no line, and nothing then fires', () => {
    for (const rule of [undefined, '', 'YES fills from fresh wallets', 'fired at some point']) {
      expect(walletLine(rule)).toBeUndefined();
      expect(tankerLine(rule)).toBeUndefined();
    }
    const none = fireLines({ 'fresh-wallets': { rule: 'no line' }, tankers: {} });
    expect(none).toEqual({ wallets: undefined, tankers: undefined });
    expect(walletsFired(hour({ fresh_wallet_usd_72h: 1e9 }), undefined)).toBe(false);
    expect(tankersFired(hour({ tanker_T: 99 }), undefined)).toBe(false);
    const t = tickerNumbers(hours, 50, [], none);
    expect([t.firedHours, t.walletsLit]).toEqual([0, false]);
  });
});

describe('moving bars', () => {
  const ids = { lead: 'iran', wallets: 'iran.wallets.poly', tankers: 'iran.tankers.adsb' };
  const base = (over: Partial<ReplayHour>, k: number): ReplayHour[] =>
    Array.from({ length: 8 }, (_, i) => hour(i === k ? over : {}));

  it('flags a wallet reading that crosses its line as a fire', () => {
    const hs = base({ fresh_wallet_usd_72h: 20_000 }, 7).map((h, i) =>
      i < 7 ? { ...h, fresh_wallet_usd_72h: 5_000 } : h,
    );
    const w = movingList(hs, [], 7, ids, LINES).find((x) => x.title === 'Fresh wallets 72 h');
    expect(w?.fire).toBe(true);
  });

  it('a reading that falls back under its line is not a fire', () => {
    const down = base({ tanker_T: 0 }, 7).map((h, i) => (i < 7 ? { ...h, tanker_T: 5 } : h));
    expect(movingList(down, [], 7, ids, LINES).find((x) => x.title === 'Tankers')?.fire).toBe(
      false,
    );
    const wd = base({ fresh_wallet_usd_72h: 1_000 }, 7).map((h, i) =>
      i < 7 ? { ...h, fresh_wallet_usd_72h: 50_000 } : h,
    );
    expect(
      movingList(wd, [], 7, ids, LINES).find((x) => x.title === 'Fresh wallets 72 h')?.fire,
    ).toBe(false);
  });

  it('flags a tankers reading that crosses its line, and not one that stays on one side', () => {
    const up = base({ tanker_T: 5 }, 7).map((h, i) => (i < 7 ? { ...h, tanker_T: 0 } : h));
    expect(movingList(up, [], 7, ids, LINES).find((x) => x.title === 'Tankers')?.fire).toBe(true);
    const same = base({ tanker_T: 6 }, 7).map((h, i) => (i < 7 ? { ...h, tanker_T: 3 } : h));
    expect(movingList(same, [], 7, ids, LINES).find((x) => x.title === 'Tankers')?.fire).toBe(
      false,
    );
  });

  it('keeps the relative size bar proportional to the change', () => {
    const small = base({ market: 0.21 }, 7);
    const big = base({ market: 0.3 }, 7);
    const rel = (hs: ReplayHour[]): number =>
      movingList(hs, [], 7, ids, LINES).find((x) => x.title === 'Market')?.rel ?? 0;
    expect(rel(big)).toBeGreaterThan(rel(small));
    expect(rel(base({}, 7))).toBe(0);
  });

  it('only news that is not a fire stays grey: no item outside wallets and tankers is a fire', () => {
    for (let p = 0; p <= hours.length; p += 3) {
      for (const it of movingList(hours, [], p, ids, LINES)) {
        if (it.fire) expect(['Fresh wallets 72 h', 'Tankers']).toContain(it.title);
      }
    }
  });
});

describe('footerGroups', () => {
  const row = hours[100];

  it('puts each label before its value, in groups, from the file', () => {
    const g = footerGroups(data.provenance, row);
    expect(g).toEqual([
      [{ label: 'Prereg', value: '94fa87ee1f17' }],
      [{ label: 'Inputs', value: '1b99a574633d' }],
      [
        { label: 'Model', value: 'M2' },
        { label: 'fit', value: 'Feb 22' },
      ],
      [{ label: 'Walk-forward', value: '318 rows · 96 markets' }],
    ]);
  });

  it('is empty without provenance and skips the model when there is no hour', () => {
    expect(footerGroups(undefined, row)).toEqual([]);
    expect(footerGroups(data.provenance, undefined)).toHaveLength(3);
  });

  it('monthDay formats an ISO time in UTC', () => {
    expect(monthDay('2026-02-22T00:00:00+00:00')).toBe('Feb 22');
    expect(monthDay('2026-03-01T23:30:00Z')).toBe('Mar 1');
  });
});
