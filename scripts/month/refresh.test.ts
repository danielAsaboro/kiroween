import { describe, expect, it } from 'vitest';
import { parseArgs } from './refresh.js';

const NOW = Date.parse('2026-12-04T12:34:56Z');

describe('parseArgs', () => {
  it('defaults to 30 days up to now', () => {
    expect(parseArgs([], NOW)).toEqual({ days: 30, noNews: false, asOf: NOW });
    expect(parseArgs(['--no-news', '--until', '2026-12-04'], NOW)).toEqual({
      days: 30,
      noNews: true,
      asOf: NOW,
    });
  });
  it('reads --days', () => {
    expect(parseArgs(['--days', '14'], NOW).days).toBe(14);
  });
  it('ends the window at the end of the day given to --until, but never after now', () => {
    expect(parseArgs(['--until', '2026-11-30'], NOW).asOf).toBe(
      Date.parse('2026-11-30T23:59:59.999Z'),
    );
    expect(parseArgs(['--until', '2026-12-04'], NOW).asOf).toBe(NOW);
    expect(parseArgs(['--until', '2027-01-01'], NOW).asOf).toBe(NOW);
  });
  it('refuses what it does not understand', () => {
    expect(() => parseArgs(['--days', 'x'], NOW)).toThrow(/--days/);
    expect(() => parseArgs(['--days', '0'], NOW)).toThrow(/--days/);
    expect(() => parseArgs(['--until', 'yesterday'], NOW)).toThrow(/--until/);
    expect(() => parseArgs(['--until', '2026-13-45'], NOW)).toThrow(/--until/);
    expect(() => parseArgs(['--now'], NOW)).toThrow(/unknown argument/);
  });
});
