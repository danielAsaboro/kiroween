/**
 * Make the call. Before the replay a visitor is asked the question the tankers
 * posed on Feb 20; at the settle the Keeper answers it from the data. The
 * sentences are pure functions of board-data.json: the aircraft count and the
 * price are read at the first replay hour, and the record behind the answer is
 * recounted from the walk-forward rows.
 */
import { evidenceCounts, weekCounts } from '../evidence/evidence.js';
import { fireLines, tankersFired } from '../grader/desk.js';
import type { BoardData } from '../grader/types.js';

export type Call = 'yes' | 'no';
/** What is kept for the session: a call, or that the visitor skipped. */
export type StoredCall = Call | 'skip';

/** sessionStorage key. Only the session remembers; a new tab asks again. */
export const CALL_KEY = 'omens-call';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayOf = (iso: string): string => {
  const d = new Date(iso);
  return `${MONTHS[d.getUTCMonth()] ?? ''} ${d.getUTCDate().toString()}`;
};

/**
 * The question on the card, from the first replay hour: "Feb 20. Tankers are
 * surging: 14 aircraft, well above normal. The market says 26%. Will the US
 * strike Iran by Feb 28?" Null when the tankers were not over their line at
 * the start (there is then no surge to ask about).
 */
export function callPrompt(data: BoardData, ask: string): string | null {
  const replay = data.replay;
  const first = replay?.hours[0];
  if (replay === undefined || first === undefined) return null;
  const line = fireLines(data.tells).tankers;
  if (!tankersFired(first, line) || first.tankers_day === null) return null;
  return `${dayOf(first.hour)}. Tankers are surging: ${first.tankers_day.toString()} aircraft, well above normal. The market says ${Math.round(first.market * 100).toString()}%. ${ask} by ${dayOf(replay.settled.at)}?`;
}

/** The record behind the answer, recounted from the rows. */
export function callCounts(data: BoardData): {
  fired: number;
  hits: number;
  falseAlarms: number;
  weeks: number;
} {
  const c = evidenceCounts(data, 'tankers');
  return {
    fired: c.hit + c.falseAlarm,
    hits: c.hit,
    falseAlarms: c.falseAlarm,
    weeks: weekCounts(data, 'tankers').fired,
  };
}

/**
 * The Keeper's last caption: it answers the call from the data.
 * "You said yes. This time the tankers were right. Across all 61 tanker surges
 * (on 14 separate weeks), a strike followed 14 times."
 */
export function callVerdict(data: BoardData, call: Call): string | null {
  const outcome = data.replay?.settled.outcome;
  if (outcome === undefined) return null;
  const { fired, hits, falseAlarms, weeks } = callCounts(data);
  const across = `Across all ${fired.toString()} tanker surges (on ${weeks.toString()} separate ${weeks === 1 ? 'week' : 'weeks'})`;
  if (call === 'yes') {
    const this_ =
      outcome === 'YES' ? 'This time the tankers were right.' : 'This time it did not come.';
    return `You said yes. ${this_} ${across}, a strike followed ${hits.toString()} times.`;
  }
  const this_ = outcome === 'YES' ? 'This time it came.' : 'This time the tankers were routine.';
  return `You said no. ${this_} ${across}, saying no would have been right ${falseAlarms.toString()} times.`;
}

/** The link under the answer: "See the 47 times it wasn't". */
export function callLink(data: BoardData): string {
  return `See the ${callCounts(data).falseAlarms.toString()} times it wasn't`;
}

/** The stored call, or null when the visitor has not been asked in this session. */
export function readStoredCall(storage: Pick<Storage, 'getItem'> | undefined): StoredCall | null {
  try {
    const v = storage?.getItem(CALL_KEY);
    return v === 'yes' || v === 'no' || v === 'skip' ? v : null;
  } catch {
    return null;
  }
}

/** Remember a call for the session. Storage that refuses is not an error. */
export function storeCall(storage: Pick<Storage, 'setItem'> | undefined, v: StoredCall): void {
  try {
    storage?.setItem(CALL_KEY, v);
  } catch {
    // private mode: the card simply asks again next time
  }
}
