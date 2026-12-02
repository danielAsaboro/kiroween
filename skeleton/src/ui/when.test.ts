import { describe, expect, it } from 'vitest';
import { formatInstant, formatWhen } from './when.js';
import { SETTLED } from './replay.js';

const START = '2026-02-20T00:00:00+00:00';

describe('formatWhen', () => {
  it('shows a UTC date and hour', () => {
    expect(formatWhen(0, START)).toBe('Feb 20, 00:00 UTC');
    expect(formatWhen(30, START)).toBe('Feb 21, 06:00 UTC');
    expect(formatWhen(174, START)).toBe('Feb 27, 06:00 UTC');
  });

  it('reads Settled at the terminal position', () => {
    expect(formatWhen(SETTLED, START)).toBe('Settled');
    expect(formatWhen(SETTLED + 5, START)).toBe('Settled');
  });

  it('never prints "Hour N"', () => {
    for (let p = 0; p <= SETTLED; p += 7) expect(formatWhen(p, START)).not.toMatch(/Hour/);
  });

  it('rolls over month ends', () => {
    expect(formatWhen(24 * 9, START, 1000)).toBe('Mar 1, 00:00 UTC');
  });
});

describe('formatInstant', () => {
  it('formats an instant with minutes', () => {
    expect(formatInstant('2026-02-20T20:45:00Z')).toBe('Feb 20, 20:45 UTC');
  });
});
