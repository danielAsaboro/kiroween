import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ADDRESS, Labels, assertClean, fineTime, problems } from './privacy.js';

const here = dirname(fileURLToPath(import.meta.url));

describe('addresses', () => {
  it('are found in any string, even inside a longer one', () => {
    const a = `0x${'ab'.repeat(20)}`;
    expect(ADDRESS.test(a)).toBe(true);
    expect(problems({ x: [`see ${a} here`] })).toEqual(['$.x[0]: looks like an address']);
    // A 64-digit id holds one too.
    expect(problems(`0x${'1'.repeat(64)}`)).toHaveLength(1);
  });
  it('are not found in a label, a short id or a fake', () => {
    expect(problems({ w: 'W73', id: '0xfe28d93c07', fake: '0x0000000000000001' })).toEqual([]);
  });
  it('are found in a key as well as a value', () => {
    expect(problems({ [`0x${'cd'.repeat(20)}`]: 1 })).toHaveLength(1);
  });
});

describe('times finer than the hour', () => {
  it('are found in ISO, space-separated and GDELT forms', () => {
    expect(fineTime('2026-11-23T21:30:00+00:00')).toBe('2026-11-23T21:30:00');
    expect(fineTime('2026-11-23T21:00:07+00:00')).toBe('2026-11-23T21:00:07');
    expect(fineTime('2026-11-23 21:20:37.733905+00')).toBe('2026-11-23 21:20:37.733905');
    expect(fineTime('2026-11-23T21:00:00.500Z')).toBe('2026-11-23T21:00:00.500');
    expect(fineTime('first seen 20261123T213000Z')).toBe('20261123T213000Z');
    expect(fineTime('20261123T210001Z')).toBe('20261123T210001Z');
  });
  it('are not found in a time on the hour, or in a date', () => {
    expect(fineTime('2026-11-23T21:00:00+00:00')).toBeNull();
    expect(fineTime('2026-11-23 21:00:00.000000+00')).toBeNull();
    expect(fineTime('20261123T210000Z')).toBeNull();
    expect(fineTime('Nov 23, 21:30 UTC')).toBeNull();
    expect(fineTime('2026-11-23')).toBeNull();
  });
  it('are found in a number that is a raw Unix time', () => {
    expect(problems({ t: 1794097930 })).toEqual(['$.t: raw Unix time']);
    expect(problems({ t: 1794097930000 })).toEqual(['$.t: raw Unix time']);
    expect(problems({ usd: 8401425, fills: 1015, p: 0.1825 })).toEqual([]);
  });
});

describe('assertClean', () => {
  it('passes a clean value, and throws with the path of the first offenders', () => {
    expect(() => assertClean({ a: ['W1', '2026-11-23T21:00:00+00:00'] })).not.toThrow();
    expect(() =>
      assertClean({ stories: [{ markets: [{ opened: '2026-11-11T22:57:17+00:00' }] }] }),
    ).toThrow(/\$\.stories\[0\]\.markets\[0\]\.opened: time finer than the hour/);
  });
});

describe('Labels', () => {
  it('gives W1, W2… in order of first appearance, the same label to the same wallet, whatever its case', () => {
    const l = new Labels();
    expect([l.label('0xaaa'), l.label('0xbbb'), l.label('0xAAA'), l.label('0xccc')]).toEqual([
      'W1',
      'W2',
      'W1',
      'W3',
    ]);
    expect(l.size).toBe(3);
  });
});

describe('the recorded answers', () => {
  it('hold no address and no raw wallet', () => {
    const dir = join(here, '__fixtures__');
    const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
    expect(files.length).toBeGreaterThanOrEqual(6);
    for (const f of files) {
      const text = readFileSync(join(dir, f), 'utf8');
      expect(ADDRESS.test(text), f).toBe(false);
      expect(text, f).not.toMatch(/pseudonym|profile_image|transaction_hash|"bio"/);
    }
  });
});
