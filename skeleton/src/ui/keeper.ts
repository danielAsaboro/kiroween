/**
 * The Keeper: the ghost that guides the replay. keeperLine() is the whole of
 * its logic: given the data and the playhead, it returns the caption. It only
 * ever looks at hours up to the playhead, so it never gives away what is next.
 * Every number comes from board-data.json.
 */
import { brierPlain, labelOf, verdictOf } from '../landing/verdict.js';
import { fireLines, tankersFired } from '../grader/desk.js';
import type { BoardData, ReplayHour } from '../grader/types.js';
import { callVerdict } from './call.js';
import type { Call } from './call.js';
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
  /** What the visitor called before the replay. At the settle the Keeper answers it. */
  call?: Call;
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

/** How far the market moved, in whole points, over the MOVE_WINDOW_HOURS up to hour `i`. Looks back only. */
function marketMove(hours: readonly ReplayHour[], i: number): number {
  const now = hours[i]?.market;
  const then = hours[Math.max(0, i - MOVE_WINDOW_HOURS)]?.market;
  if (now === undefined || then === undefined) return 0;
  return Math.abs(now - then);
}

/** The first hour a tell fired, and the line for it in plain words. */
function stirEvent(
  hours: readonly ReplayHour[],
  earliest: number,
  tell: string,
  fired: (h: ReplayHour) => boolean,
  what: (h: ReplayHour) => string,
): Event | undefined {
  const first = hours.findIndex(fired);
  const h = hours[first];
  if (h === undefined) return undefined;
  const at = Math.max(first, earliest);
  const label = labelOf(tell);
  const move = marketMove(hours, at);
  const market =
    move >= MARKET_MOVE ? `moved ${Math.round(move * 100).toString()} points` : "didn't move";
  return { at, line: `${label} ${stirs(label)}: ${what(h)}. The market ${market}.` };
}

/**
 * The caption for the playhead, or null when the data has no replay.
 *
 *  - the start:   "Feb 2026. Watch the omens."
 *  - a tell stirs: "Tankers stir: 14 aircraft, well above normal. The market didn't move."
 *  - the strike:  "Feb 28. The strike. Which omens called it?"
 *  - the settle:  "<n> omens graded. <k> were ghost stories." and the verdict in plain words
 */
export function keeperLine(state: KeeperState): string | null {
  const { data, playhead, call } = state;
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
    (h) => `${usdK(h.fresh_wallet_usd_72h)} from new wallets in 72 h`,
  );
  const tankers = stirEvent(
    hours,
    (wallets?.at ?? START_HOLD_HOURS - STIR_GAP_HOURS) + STIR_GAP_HOURS,
    'tankers',
    (h) => tankersFired(h, lines.tankers),
    (h) =>
      h.tankers_day === null
        ? 'a surge, well above normal'
        : `${h.tankers_day.toString()} aircraft, well above normal`,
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
    line:
      call !== undefined
        ? (callVerdict(data, call) ?? head)
        : data.headline === undefined
          ? head
          : `${head} ${brierPlain(data.headline, v.graded)}`,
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
