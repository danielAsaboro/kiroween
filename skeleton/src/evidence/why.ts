import type { BoardData } from '../grader/types.js';
import { weekCounts } from './evidence.js';
import { leadStory } from './lead.js';
import { DELTA_VS, WORSE_BY } from '../landing/verdict.js';

export { DELTA_VS };

const signed3 = (v: number): string => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(3)}`;

/** True when the tell's record says it led the price ("no (...)" means it did not). */
function leadsPrice(text: string | undefined): text is string {
  return text !== undefined && !/^\s*no\b/i.test(text);
}

/** "about 1 h (Granger p<1e-17, reverse p=0.47)" as "about 1 h; Granger p<1e-17, reverse p=0.47". */
const leadText = (text: string): string => text.replace(/\s*\((.*)\)\s*$/, '; $1');

/**
 * One plain sentence on why a Killed tell died, from that tell's own numbers.
 * Null for a tell that is not Killed.
 *
 *  - A tell that led the price but made forecasts worse: the price had caught
 *    up by the weekly forecast.
 *  - Otherwise: how many times it fired, how many were false alarms, and, when
 *    it is true, that YES came less often than the base rate after it fired.
 */
export function whyItDied(data: BoardData, tell: string): string | null {
  const t = data.tells[tell];
  if (t === undefined || t.verdict !== 'killed') return null;
  const delta = t.deltaBrier?.[0];

  if (tell === 'fresh-wallets' && leadsPrice(t.leadsPrice) && delta !== undefined) {
    const effect =
      delta <= -WORSE_BY
        ? `adding them made forecasts worse by ${Math.abs(delta).toFixed(3)}`
        : 'adding them did not improve forecasts';
    return `The wallets move before the price (${leadStory(data, tell)?.brief ?? leadText(t.leadsPrice)}), but by the weekly forecast the price has already caught up, so ${effect} (ΔBrier ${signed3(delta)} ${DELTA_VS}).`;
  }

  if (t.hits === undefined || t.falseAlarms === undefined) return null;
  const fired = t.hits + t.falseAlarms;
  // One surge is seen by every market open that week, so say how many separate weeks it was.
  const weeks =
    data.walkForward.fireLines?.[tell] === undefined ? undefined : weekCounts(data, tell).fired;
  const base =
    weeks === undefined
      ? `It fired ${fired.toString()} times and ${t.falseAlarms.toString()} were false alarms`
      : `It fired ${fired.toString()} times on ${weeks.toString()} separate ${weeks === 1 ? 'week' : 'weeks'}; ${t.falseAlarms.toString()} were false alarms`;
  if (t.pYesGivenFired !== undefined && t.baseRate !== undefined && t.pYesGivenFired < t.baseRate) {
    return `${base}: when it fired, YES came ${t.pYesGivenFired.toFixed(2)} of the time, below the ${t.baseRate.toFixed(2)} base rate.`;
  }
  return `${base}.`;
}
