import { describe, expect, it } from 'vitest';
import { loadBoardData } from '../grader/load.js';
import { tellCard, parseTellCard } from '../grader/card.js';
import { FIRE_LINE } from '../grader/desk.js';
import { TELLS } from './index.js';
import { adapter as freshWallets, normaliseUsd, slugify } from './fresh-wallets.js';
import { adapter as pizza } from './pizza.js';
import { adapter as tankers } from './tankers.js';

const data = loadBoardData();
const hours = data.replay?.hours ?? [];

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
      expect(r.line).toBe(freshWallets.line);
      expect(r.fired).toBe(r.value >= r.line);
    }
  });

  it('fires exactly when the USD figure reaches $10k', () => {
    readings.forEach((r, i) => {
      expect(r.fired).toBe((hours[i]?.fresh_wallet_usd_72h ?? 0) >= FIRE_LINE);
    });
    expect(normaliseUsd(9_999) < (freshWallets.line ?? 0)).toBe(true);
    expect(normaliseUsd(10_000) >= (freshWallets.line ?? 1)).toBe(true);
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

describe('tankers and pizza', () => {
  it('emit no readings yet', () => {
    expect(tankers.readings(data)).toEqual([]);
    expect(pizza.readings(data)).toEqual([]);
  });
  it('report Pending and Collecting', () => {
    expect(tankers.state).toBe('Pending');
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
  it('fresh-wallets: killed, weight forced to 0, n = 116', () => {
    const c = tellCard(freshWallets, data);
    expect(c).toMatchObject({
      verdict: 'killed',
      weight: 0,
      n: 116,
      lowN: false,
      hits: 16,
      falseAlarms: 18,
      misses: 82,
      state: 'Live',
    });
    expect(c.shrunkWeight).toEqual([0.13, 0.01, 0.25]);
    expect(c.readings).toBe(hours.length);
  });

  it('tankers and pizza: ungraded, weight 0, n = 0, low n', () => {
    for (const a of [tankers, pizza]) {
      const c = tellCard(a, data);
      expect(c).toMatchObject({ verdict: 'ungraded', weight: 0, n: 0, lowN: true, readings: 0 });
      expect(c.shrunkWeight).toBeNull();
    }
    expect(tellCard(tankers, data).state).toBe('Pending');
    expect(tellCard(pizza, data).state).toBe('Collecting');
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
      tells: { x: { verdict: 'graded', hits: 2, misses: 1, falseAlarms: 1 } },
    });
    expect(c.n).toBe(4);
    expect(c.lowN).toBe(true);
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
    expect(() => parseTellCard({ ...good, n: undefined })).toThrow(/n must/);
    expect(() => parseTellCard(null)).toThrow(/not an object/);
  });
});
