import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseBoardData } from '../grader/parse.js';
import { SETTLED } from './replay.js';
import { START_HOLD_HOURS, STIR_GAP_HOURS, keeperLine, MARKET_MOVE } from './keeper.js';

const raw: unknown = JSON.parse(
  readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), '../../../fixtures/omens/board-data.json'),
    'utf8',
  ),
);
const data = parseBoardData(raw);
const hours = data.replay?.hours ?? [];
const at = (playhead: number): string | null => keeperLine({ data, playhead });

describe('keeperLine', () => {
  it('opens the replay: month and year from the first hour', () => {
    expect(at(0)).toBe('Feb 2026. Watch the omens.');
    expect(at(START_HOLD_HOURS - 1)).toBe('Feb 2026. Watch the omens.');
  });

  it('says when a tell first stirs, with its value that day and whether the market moved', () => {
    const first = hours[0];
    // Both tells are over their lines from hour 0. The line holds back until the opening has been read,
    // and the second tell speaks a few hours after the first.
    expect(at(START_HOLD_HOURS)).toMatch(
      /^Fresh wallets stir: \$224k\. The market (moved|didn't move)\.$/,
    );
    expect(first?.fresh_wallet_usd_72h).toBe(224456);
    expect(at(START_HOLD_HOURS + STIR_GAP_HOURS - 1)).toMatch(/^Fresh wallets stir/);
    expect(at(START_HOLD_HOURS + STIR_GAP_HOURS)).toMatch(
      /^Tankers stir: T \d+(\.\d)?\. The market (moved|didn't move)\.$/,
    );
  });

  it('measures the market move over the 24 h before the firing, never after it', () => {
    const base = hours.map((h) => h.market);
    const moved = (i: number): boolean =>
      Math.abs((base[i] ?? 0) - (base[Math.max(0, i - 24)] ?? 0)) >= MARKET_MOVE;
    const tankerAt = START_HOLD_HOURS + STIR_GAP_HOURS;
    const expected = moved(tankerAt) ? 'moved' : "didn't move";
    expect(at(tankerAt)).toContain(`The market ${expected}.`);
    // Changing a later hour changes nothing the Keeper has said so far.
    const edited = structuredClone(data);
    const later = edited.replay?.hours[tankerAt + 30];
    if (later !== undefined) later.market = 0.99;
    expect(keeperLine({ data: edited, playhead: tankerAt })).toBe(at(tankerAt));
  });

  it('marks the strike on its date', () => {
    const strike = hours.findIndex((h) => h.hour.startsWith('2026-02-28'));
    expect(at(strike - 1)).not.toContain('The strike');
    expect(at(strike)).toBe('Feb 28. The strike. Which omens called it?');
  });

  it('counts the graded omens at the settle and repeats the landing Brier line', () => {
    const line = at(SETTLED) as string;
    expect(line).toBe(
      '2 omens graded. 2 were ghost stories. Adding both to the market made forecasts worse: Brier skill −0.143 [−0.233, −0.068].',
    );
  });

  it('returns null for data without a replay', () => {
    const bare = { ...data };
    delete bare.replay;
    expect(keeperLine({ data: bare, playhead: 0 })).toBeNull();
  });
});
