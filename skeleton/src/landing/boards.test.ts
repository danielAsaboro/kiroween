import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ADVICE } from '../grader/desk.js';
import { BANNED } from '../month/trades.js';
import { geopoliticsLine, layoffsLine, monthLine } from './boards.js';

const fx = (name: string): unknown =>
  JSON.parse(
    readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), '../../../fixtures/omens', name),
      'utf8',
    ),
  ) as unknown;

describe('the line for each board link', () => {
  it('says what the Geopolitics board holds, from its data', () => {
    expect(geopoliticsLine(fx('board-data.json'))).toBe(
      'Geopolitics: US strikes Iran by Feb 28, 2 omens graded, both Killed',
    );
  });
  it('counts only the omens that were graded, and names a mix', () => {
    const raw = structuredClone(fx('board-data.json')) as {
      tells: Record<string, { verdict: string }>;
    };
    raw.tells['tankers'] = { ...(raw.tells['tankers'] as object), verdict: 'graded' } as never;
    expect(geopoliticsLine(raw)).toContain('2 omens graded, Killed, Graded');
    for (const k of Object.keys(raw.tells))
      (raw.tells[k] as { verdict: string }).verdict = 'collecting';
    expect(geopoliticsLine(raw)).toContain('0 omens graded, none yet');
  });
  it('says what the This month board holds, from the file', () => {
    const month = fx('month.json') as {
      stories: Array<{ markets: Array<{ freshTrades: unknown[] }> }>;
    };
    const markets = month.stories.flatMap((s) => s.markets);
    const fills = markets.reduce((n, m) => n + m.freshTrades.length, 0);
    expect(monthLine(month)).toBe(
      `This month: ${month.stories.length.toString()} stories, ${markets.length.toString()} markets and ${fills.toString()} new-wallet fills, each set against its own news`,
    );
    expect(monthLine(fx('month.hand-picked.json'))).toBe(
      'This month: 3 stories, 9 markets and 142 new-wallet fills, each set against its own news',
    );
  });
  it('says where the Layoffs board stands, from its counts', () => {
    expect(layoffsLine(12, 30)).toBe(
      'Layoffs: Microsoft and Meta, 12 of 30 settled markets so far, so every omen is still Ungraded',
    );
  });
  it('hold no advice word and no banned word', () => {
    const lines = [
      geopoliticsLine(fx('board-data.json')),
      monthLine(fx('month.json')),
      layoffsLine(12, 30),
    ];
    for (const l of lines) {
      expect(ADVICE.test(l), l).toBe(false);
      expect(BANNED.test(l), l).toBe(false);
    }
  });
});
