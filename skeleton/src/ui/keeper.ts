/**
 * The Keeper: the ghost that guides the replay. keeperLine() is the whole of
 * its logic: given the data and the playhead, it returns the caption. It only
 * ever looks at hours up to the playhead, so it never gives away what is next.
 * Every number comes from board-data.json.
 */
import { brierLine, labelOf, verdictOf } from '../landing/verdict.js';
import { fmtT, fireLines, tankersFired } from '../grader/desk.js';
import type { BoardData, ReplayHour } from '../grader/types.js';
import { SETTLED } from './replay.js';

/** A tell stirring moves the market when its price changes by at least this much (2 points) in the 24 h to the firing. */
export const MARKET_MOVE = 0.02;

/** Hours the opening line is held before the first tell can stir. */
export const START_HOLD_HOURS = 6;

/** Tells that stir in the same hour speak one after another, this many hours apart. */
export const STIR_GAP_HOURS = 3;

/** The window the market change is measured over: the 24 h up to the firing. */
export const MOVE_WINDOW_HOURS = 24;

export interface KeeperState {
  data: BoardData;
  /** Replay position: an hour index, or SETTLED for the terminal state. */
  playhead: number;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const month = (iso: string): string => MONTHS[new Date(iso).getUTCMonth()] ?? '';
const day = (iso: string): string => iso.slice(0, 10);

const usdK = (x: number): string =>
  x >= 1000 ? `$${Math.round(x / 1000).toString()}k` : `$${Math.round(x).toString()}`;

/** "Fresh wallets stir", "Tanker stirs": the verb agrees with the name. */
const stirs = (label: string): string => (label.endsWith('s') ? 'stir' : 'stirs');

interface Event {
  /** Playhead from which the line applies. */
  at: number;
  line: string;
}

/** Did the market move in the MOVE_WINDOW_HOURS up to hour `i`? Looks back only. */
function marketMoved(hours: readonly ReplayHour[], i: number): boolean {
  const now = hours[i]?.market;
  const then = hours[Math.max(0, i - MOVE_WINDOW_HOURS)]?.market;
  if (now === undefined || then === undefined) return false;
  return Math.abs(now - then) >= MARKET_MOVE;
}

/** The first hour a tell fired, and the line for it. */
function stirEvent(
  hours: readonly ReplayHour[],
  earliest: number,
  tell: string,
  fired: (h: ReplayHour) => boolean,
  value: (h: ReplayHour) => string,
): Event | undefined {
  const first = hours.findIndex(fired);
  const h = hours[first];
  if (h === undefined) return undefined;
  const at = Math.max(first, earliest);
  const label = labelOf(tell);
  const moved = marketMoved(hours, at) ? 'moved' : "didn't move";
  return { at, line: `${label} ${stirs(label)}: ${value(h)}. The market ${moved}.` };
}

/**
 * The caption for the playhead, or null when the data has no replay.
 *
 *  - the start:   "Feb 2026. Watch the omens."
 *  - a tell stirs: "<Tell> stirs: <its value that day>. The market moved / didn't move."
 *  - the strike:  "Feb 28. The strike. Which omens called it?"
 *  - the settle:  "<n> omens graded. <k> were ghost stories." and the Brier skill line
 */
export function keeperLine(state: KeeperState): string | null {
  const { data, playhead } = state;
  const replay = data.replay;
  const first = replay?.hours[0];
  if (replay === undefined || first === undefined) return null;
  const hours = replay.hours;
  const lines = fireLines(data.tells);

  const events: Event[] = [
    { at: 0, line: `${month(first.hour)} ${first.hour.slice(0, 4)}. Watch the omens.` },
  ];
  const wallets = stirEvent(
    hours,
    START_HOLD_HOURS,
    'fresh-wallets',
    (h) => h.wallet_fired,
    (h) => usdK(h.fresh_wallet_usd_72h),
  );
  const tankers = stirEvent(
    hours,
    (wallets?.at ?? START_HOLD_HOURS - STIR_GAP_HOURS) + STIR_GAP_HOURS,
    'tankers',
    (h) => tankersFired(h, lines.tankers),
    (h) => fmtT(h.tanker_T),
  );
  for (const e of [wallets, tankers]) if (e !== undefined) events.push(e);

  const strikeDay = day(replay.settled.at);
  const strikeAt = hours.findIndex((h) => day(h.hour) >= strikeDay);
  if (strikeAt >= 0) {
    const d = new Date(replay.settled.at);
    events.push({
      at: strikeAt,
      line: `${MONTHS[d.getUTCMonth()] ?? ''} ${d.getUTCDate().toString()}. The strike. Which omens called it?`,
    });
  }

  const v = verdictOf(data);
  const head = `${v.graded.toString()} omens graded. ${v.killed.toString()} ${v.killed === 1 ? 'was a ghost story' : 'were ghost stories'}.`;
  events.push({
    at: SETTLED,
    line: data.headline === undefined ? head : `${head} ${brierLine(data.headline, v.graded)}`,
  });

  // Events in time order; of those already reached, the latest one speaks.
  // At the same hour the later entry in the list wins.
  let line = events[0]?.line ?? null;
  let at = -1;
  for (const e of events) {
    if (e.at <= playhead && e.at >= at) {
      line = e.line;
      at = e.at;
    }
  }
  return line;
}
