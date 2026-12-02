import { describe, expect, it } from 'vitest';
import { loadBoardData } from '../grader/load.js';
import { tellCard, parseTellCard } from '../grader/card.js';
import { fireLines } from '../grader/desk.js';
import { TELLS } from './index.js';
import { adapter as freshWallets, normaliseUsd, slugify } from './fresh-wallets.js';
import { adapter as pizza } from './pizza.js';
import { adapter as tankers, normaliseT } from './tankers.js';

const data = loadBoardData();
const hours = data.replay?.hours ?? [];
const usdLine = fireLines(data.tells).wallets ?? NaN;

describe('fresh-wallets adapter', () => {
  const readings = freshWallets.readings(data);

  it('emits one reading per replay hour, oldest first', () => {
    expect(readings).toHaveLength(hours.length);
    const times = readings.map((r) => Date.parse(r.createdAt));
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(readings[0]?.createdAt).toBe('2026-02-20T00:00:00.000Z');
  });

  it('follows the contract: normalised value and line, fired iff value >= line', () => {
    for (const r of readings) {
      expect(r.value).toBeGreaterThanOrEqual(0);
      expect(r.value).toBeLessThanOrEqual(1);
      expect(r.line).toBe(normaliseUsd(usdLine));
      expect(r.fired).toBe(r.value >= r.line);
    }
  });

  it('fires exactly when the USD figure reaches $10k', () => {
    readings.forEach((r, i) => {
      expect(r.fired).toBe((hours[i]?.fresh_wallet_usd_72h ?? 0) >= usdLine);
    });
    expect(normaliseUsd(usdLine - 1) < normaliseUsd(usdLine)).toBe(true);
    expect(readings.every((r) => r.line === normaliseUsd(usdLine))).toBe(true);
  });

  it('keeps the value at registration as the baseline and starts at weight 0', () => {
    for (const r of readings) {
      expect(r.baseline).toBe(readings[0]?.value);
      expect(r.weight).toBe(0);
    }
  });

  it('names the market and the method, and carries no identifier', () => {
    const r = readings[0];
    expect(r?.market).toBe('us-strikes-iran-by-february-28-2026');
    expect(r?.tell).toBe('fresh-wallets');
    expect(r?.method).toContain('$500');
    expect(Object.keys(r ?? {}).sort()).toEqual(
      [
        'baseline',
        'createdAt',
        'fired',
        'line',
        'market',
        'method',
        'src',
        'tell',
        'value',
        'weight',
      ].sort(),
    );
    const text = JSON.stringify(readings);
    expect(text).not.toMatch(/0x[0-9a-f]{8,}/i);
    expect(text).not.toMatch(/\.eth\b/i);
  });

  it('is Live', () => {
    expect(freshWallets.state).toBe('Live');
  });
});

describe('tankers adapter', () => {
  const readings = tankers.readings(data);
  const withT = hours.filter((h) => h.tanker_T !== null);

  it('emits one reading per hour that has a tanker reading, oldest first', () => {
    expect(readings).toHaveLength(withT.length);
    expect(withT.length).toBeGreaterThan(0);
    const times = readings.map((r) => Date.parse(r.createdAt));
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });

  it('fires exactly when T reaches the line, with the line at 0.5', () => {
    const line = fireLines(data.tells).tankers ?? NaN;
    readings.forEach((r, i) => {
      expect(r.line).toBe(0.5);
      expect(r.fired).toBe((withT[i]?.tanker_T ?? -Infinity) >= line);
      expect(r.fired).toBe(r.value >= r.line);
      expect(r.value).toBeGreaterThan(0);
      expect(r.value).toBeLessThan(1);
    });
    expect(readings.filter((r) => r.fired)).toHaveLength(103);
  });

  it('is monotone in T and puts the line at 0.5', () => {
    expect(normaliseT(2, 2)).toBe(0.5);
    expect(normaliseT(5, 2)).toBeGreaterThan(normaliseT(1, 2));
  });

  it('skips hours with no tanker reading', () => {
    const base = data.replay;
    if (base === undefined) throw new Error('fixture has no replay');
    const gap: typeof data = {
      ...data,
      replay: {
        ...base,
        hours: hours.map((h, i) => (i < 10 ? { ...h, tanker_T: null, tankers_day: null } : h)),
      },
    };
    expect(tankers.readings(gap)).toHaveLength(withT.length - 10);
  });

  it('starts at weight 0, keeps the first value as baseline, carries no identifier', () => {
    for (const r of readings) {
      expect(r.weight).toBe(0);
      expect(r.baseline).toBe(readings[0]?.value);
      expect(r.tell).toBe('tankers');
    }
    expect(Object.keys(readings[0] ?? {}).sort()).toEqual(
      [
        'baseline',
        'createdAt',
        'fired',
        'line',
        'market',
        'method',
        'src',
        'tell',
        'value',
        'weight',
      ].sort(),
    );
    expect(JSON.stringify(readings)).not.toMatch(/icao|\bhex\b|\btail\b|callsign/i);
    expect(tankers.state).toBe('Live');
  });
});

describe('pizza adapter', () => {
  it('emits no readings and reports Collecting', () => {
    expect(pizza.readings(data)).toEqual([]);
    expect(pizza.state).toBe('Collecting');
  });
});

describe('registry', () => {
  it('lists every adapter under its own name', () => {
    for (const [key, a] of Object.entries(TELLS)) expect(a.name).toBe(key);
    expect(Object.keys(TELLS).sort()).toEqual(['fresh-wallets', 'pizza', 'tankers']);
  });
  it('slugify makes a market slug', () => {
    expect(slugify('US strikes Iran by February 28, 2026?')).toBe(
      'us-strikes-iran-by-february-28-2026',
    );
  });
});

describe('tellCard', () => {
  it('fresh-wallets: killed, weight forced to 0, scored on 318 rows over 96 markets', () => {
    const c = tellCard(freshWallets, data);
    expect(c).toMatchObject({
      verdict: 'killed',
      weight: 0,
      n: 96,
      rows: 318,
      lowN: false,
      hits: 16,
      falseAlarms: 18,
      misses: 82,
      state: 'Live',
    });
    expect(c.shrunkWeight).toEqual([0.13, 0.01, 0.25]);
    expect(c.readings).toBe(hours.length);
  });

  it("tankers: killed, weight forced to 0, the study's counts", () => {
    const c = tellCard(tankers, data);
    expect(c).toMatchObject({
      verdict: 'killed',
      weight: 0,
      n: 96,
      lowN: false,
      hits: 14,
      falseAlarms: 47,
      misses: 84,
      pYesGivenFired: 0.24,
      baseRate: 0.31,
      state: 'Live',
      firedRows: 61,
      rows: 318,
    });
    expect(c.shrunkWeight).toEqual([-0.07, -0.15, 0.02]);
    expect(c.deltaBrier).toEqual([0, -0.005, 0.005]);
    expect(c.leadsPrice).toBe('no (lagged corr -0.06 forward, -0.08 back, n=215)');
    expect(c.readings).toBe(199);
    expect(c.fired).toBe(103);
  });

  it('fresh-wallets fired on 34 of 318 rows', () => {
    expect(tellCard(freshWallets, data)).toMatchObject({ firedRows: 34, rows: 318 });
  });

  it('pizza: ungraded, weight 0, n = 0, low n, no rows', () => {
    const c = tellCard(pizza, data);
    expect(c).toMatchObject({
      verdict: 'ungraded',
      weight: 0,
      n: 0,
      lowN: true,
      readings: 0,
      state: 'Collecting',
    });
    expect(c).toMatchObject({ shrunkWeight: null, rows: null, leadsPrice: null, firedRows: 0 });
  });

  it('a brand-new tell with no record is ungraded at weight 0', () => {
    const c = tellCard(
      { name: 'new-thing', state: 'Collecting', line: undefined, readings: () => [] },
      data,
    );
    expect(c).toMatchObject({ verdict: 'ungraded', weight: 0, n: 0 });
  });

  it('a graded tell takes its shrunk weight, never below 0', () => {
    const base = { name: 'x', state: 'Live' as const, line: 0.5, readings: () => [] };
    const mk = (w: number) =>
      tellCard(base, {
        ...data,
        tells: {
          x: { verdict: 'graded', hits: 5, misses: 5, falseAlarms: 5, shrunkWeight: [w, 0, 1] },
        },
      });
    expect(mk(0.2).weight).toBe(0.2);
    expect(mk(-0.3).weight).toBe(0);
    expect(mk(0.2).verdict).toBe('graded');
  });

  it('flags low n under 5 settled markets', () => {
    const base = { name: 'x', state: 'Live' as const, line: 0.5, readings: () => [] };
    const c = tellCard(base, {
      ...data,
      provenance: {
        ...(data.provenance as NonNullable<typeof data.provenance>),
        nMarketsScored: 4,
      },
      tells: { x: { verdict: 'graded', hits: 2, misses: 1, falseAlarms: 1 } },
    });
    expect(c.n).toBe(4);
    expect(c.lowN).toBe(true);
    // The hit / miss / false-alarm counts stay as they are.
    expect([c.hits, c.misses, c.falseAlarms]).toEqual([2, 1, 1]);
  });

  it('n is markets, not hits + misses + false alarms; an ungraded tell keeps n = 0', () => {
    const fw = tellCard(freshWallets, data);
    expect(fw.hits + fw.misses + fw.falseAlarms).toBe(116);
    expect(fw.n).toBe(data.provenance?.nMarketsScored);
    expect(fw.rows).toBe(data.provenance?.nRowsScored);
    expect(tellCard(tankers, data).n).toBe(fw.n);
    expect(tellCard(pizza, data)).toMatchObject({ n: 0, rows: null });
  });
});

describe('parseTellCard', () => {
  const good = tellCard(freshWallets, data);

  it('accepts what the grader writes', () => {
    expect(parseTellCard(JSON.parse(JSON.stringify(good)))).toEqual(good);
  });
  it('rejects a weighted tell that is not graded', () => {
    expect(() => parseTellCard({ ...good, weight: 0.2 })).toThrow(/tell card invalid/);
  });
  it('rejects a bad verdict and a missing field', () => {
    expect(() => parseTellCard({ ...good, verdict: 'great' })).toThrow(/verdict/);
    expect(() => parseTellCard({ ...good, rows: 'x' })).toThrow(/rows/);
    expect(() => parseTellCard({ ...good, leadsPrice: 3 })).toThrow(/leadsPrice/);
    expect(() => parseTellCard({ ...good, n: undefined })).toThrow(/n must/);
    expect(() => parseTellCard(null)).toThrow(/not an object/);
  });
});
