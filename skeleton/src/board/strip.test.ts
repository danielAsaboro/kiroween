import { describe, expect, it } from 'vitest';
import { stripLayout, windowSpan, yMaxOf } from './strip.js';

const series = {
  tells: [0.1, 0.2, 0.3, 0.4, 0.5],
  market: [0.1, 0.1, 0.2, 0.2, 0.2],
};

describe('windowSpan', () => {
  it('ends at the playhead and starts a window earlier', () => {
    expect(windowSpan(100, 33, 199)).toEqual({ from: 68, to: 100 });
  });
  it('clips to the replay', () => {
    expect(windowSpan(5, 33, 199)).toEqual({ from: 0, to: 5 });
    expect(windowSpan(200, 12, 199)).toEqual({ from: 188, to: 199 });
  });
});

describe('yMaxOf', () => {
  it('rounds the series max plus 15 % up to 5 points, at least 10', () => {
    expect(yMaxOf(series)).toBeCloseTo(0.6, 10);
    expect(yMaxOf({ tells: [0.01], market: [0.02] })).toBeCloseTo(0.1, 10);
  });
  it('honours a fixed yMax', () => {
    expect(yMaxOf({ ...series, yMax: 1 })).toBe(1);
  });
});

describe('stripLayout', () => {
  it('draws only hours up to the playhead (no lookahead)', () => {
    const L = stripLayout(series, 400, 100, 2, 33, 4);
    expect(L.tells).toHaveLength(3);
    expect(L.market).toHaveLength(3);
    expect(L.playheadX).toBe(200);
  });
  it('puts higher values higher on screen', () => {
    const L = stripLayout(series, 400, 100, 4, 33, 4);
    const [first, last] = [L.tells[0], L.tells[4]];
    expect(last?.y).toBeLessThan(first?.y ?? 0);
  });
  it('shades the window ending at the playhead', () => {
    const L = stripLayout(series, 400, 100, 4, 2, 4);
    expect(L.window).toEqual({ x0: 300, x1: 400 });
  });
  it('closes the gap band around both lines', () => {
    const L = stripLayout(series, 400, 100, 4, 33, 4);
    expect(L.band).toHaveLength(L.tells.length + L.market.length);
  });
});
