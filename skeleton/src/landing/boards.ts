/**
 * One line for each board link on the landing page: what you will find there,
 * built from the board's own data.
 */
import { parseBoardData } from '../grader/parse.js';
import { dayOf, count } from '../onboarding/text.js';
import { parseMonth } from '../month/parse.js';
import type { MonthData } from '../month/types.js';

const WORD = {
  killed: 'Killed',
  graded: 'Graded',
  pending: 'Pending',
  collecting: 'Collecting',
} as const;

/** "Geopolitics: US strikes Iran by Feb 28, 2 omens graded, both Killed" */
export function geopoliticsLine(raw: unknown): string {
  const data = parseBoardData(raw);
  const graded = Object.values(data.tells).filter(
    (t) => t.verdict === 'killed' || t.verdict === 'graded',
  );
  const words = graded.map((t) => WORD[t.verdict as 'killed' | 'graded']);
  const same = words.every((w) => w === words[0]);
  const all = words.length === 2 ? 'both' : 'all';
  const verdict =
    words.length === 0
      ? 'none yet'
      : same
        ? `${words.length === 1 ? '' : `${all} `}${words[0] ?? ''}`
        : words.join(', ');
  const q = data.replay?.question ?? '';
  const core = q.split(' by ')[0] ?? q;
  const when = data.replay === undefined ? '' : ` by ${dayOf(data.replay.settled.at)}`;
  return `Geopolitics: ${core}${when}, ${count(graded.length, 'omen', 'omens')} graded, ${verdict}`;
}

/** "This month: 3 stories, 9 markets and 133 new-wallet fills, each set against its own news" */
export function monthLine(raw: unknown | MonthData): string {
  const data = parseMonth(raw);
  const markets = data.stories.flatMap((s) => s.markets);
  const fills = markets.reduce((n, m) => n + m.freshTrades.length, 0);
  return `This month: ${count(data.stories.length, 'story', 'stories')}, ${count(markets.length, 'market', 'markets')} and ${count(fills, 'new-wallet fill', 'new-wallet fills')}, each set against its own news`;
}

/** "Layoffs: 12 of 30 settled markets so far, so every omen is still Ungraded" */
export function layoffsLine(settled: number, floor: number): string {
  return `Layoffs: Microsoft and Meta, ${settled.toString()} of ${floor.toString()} settled markets so far, so every omen is still Ungraded`;
}
