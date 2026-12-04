/**
 * "Was that unusual?" The before-the-news total of a market, set against the
 * market's own history: every rolling 72-hour window in its hourly series that
 * ends at or before the start of the before-the-news window.
 */
import { dayLabel, fmtUsd, ms } from './lines.js';
import type { MonthData, MonthMarket } from './types.js';

const HOUR = 3_600_000;
/** The length of a window, in hours. The same 72 as the before-the-news window. */
export const BASELINE_HOURS = 72;
/** "Unusual" when the window beat at least this share of the earlier windows. */
export const UNUSUAL_SHARE = 0.95;
/**
 * "Unusual" also needs this many dollars in the window. Against an empty
 * history any amount beats every earlier window, so a share alone would call
 * a few thousand dollars a signal.
 */
export const MIN_UNUSUAL_USD = 10_000;

/** The verdict word for a window that was compared: both conditions for unusual, or why not. */
export type Verdict = 'ordinary' | 'unusual' | 'small';

export function verdictOf(share: number, total: number): Verdict {
  if (share < UNUSUAL_SHARE) return 'ordinary';
  return total >= MIN_UNUSUAL_USD ? 'unusual' : 'small';
}

/** One earlier window: it covers [start, end) and holds the sum of its 72 hourly rows. */
export interface EarlierWindow {
  start: number;
  end: number;
  total: number;
}

export type BaselineState =
  /** No before-the-news window to compare (no anchor or no reading). */
  | 'none'
  /** Fewer than 72 earlier windows. */
  | 'little'
  /** The window and every earlier window are $0. */
  | 'quiet'
  /** The window was $0 and some earlier window was not. */
  | 'empty'
  /** Compared: a verdict follows. */
  | 'compared';

export interface Baseline {
  state: BaselineState;
  /** The before-the-news window's total: freshYes72h + freshNo72h. */
  total: number;
  windows: EarlierWindow[];
  /** Earlier windows with a smaller total than the window's. */
  below: number;
  median: number;
  /** The earlier window with the largest total (the latest, if tied). */
  busiest: EarlierWindow | null;
  share: number;
  verdict: Verdict | null;
}

/** Where the before-the-news window starts: 72 hours before the anchor. */
export const windowStart = (market: MonthMarket, windowHours = BASELINE_HOURS): number | null =>
  market.anchor === null ? null : ms(market.anchor.at) - windowHours * HOUR;

/**
 * Every rolling 72-hour window of the hourly series that ends at or before
 * `before`. An hourly row stamped t covers [t, t + 1 h), so a window ending at
 * `before` has its last row stamped `before − 1 h`. Rows must be consecutive hours.
 */
export function earlierWindows(market: MonthMarket, before: number): EarlierWindow[] {
  const rows = market.hourly.map((h) => ({ t: ms(h.t), v: h.freshYes + h.freshNo }));
  const out: EarlierWindow[] = [];
  let run = 0;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i] as (typeof rows)[number];
    const prev = rows[i - 1];
    if (prev !== undefined && row.t - prev.t === HOUR) run++;
    else run = 1;
    if (run >= BASELINE_HOURS) {
      const end = row.t + HOUR;
      if (end <= before) {
        // Each window is summed from its own 72 rows, so it matches them exactly.
        let exact = 0;
        for (let k = i - BASELINE_HOURS + 1; k <= i; k++)
          exact += (rows[k] as (typeof rows)[number]).v;
        out.push({ start: end - BASELINE_HOURS * HOUR, end, total: exact });
      }
    }
  }
  return out;
}

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1
    ? (s[mid] as number)
    : ((s[mid - 1] as number) + (s[mid] as number)) / 2;
};

/** The market's before-the-news window against its own earlier windows. */
const cache = new WeakMap<MonthMarket, { key: string; value: Baseline }>();
export function baseline(market: MonthMarket): Baseline {
  // The page asks again on every repaint. The key notices an edited market (as the tests make).
  const b = market.beforeNews;
  const key = `${market.hourly.length}|${market.opened}|${market.anchor?.at ?? ''}|${b?.freshYes72h ?? ''}|${b?.freshNo72h ?? ''}|${market.hourly.reduce((n, h) => n + h.freshYes + h.freshNo, 0)}`;
  const hit = cache.get(market);
  if (hit?.key === key) return hit.value;
  const value = compute(market);
  cache.set(market, { key, value });
  return value;
}

function compute(market: MonthMarket): Baseline {
  const empty: Baseline = {
    state: 'none',
    total: 0,
    windows: [],
    below: 0,
    median: 0,
    busiest: null,
    share: 0,
    verdict: null,
  };
  const b = market.beforeNews;
  const start = windowStart(market);
  const a = market.anchor;
  if (b === null || start === null || a === null || ms(market.opened) >= ms(a.at)) return empty;
  const total = b.freshYes72h + b.freshNo72h;
  const windows = earlierWindows(market, start);
  const base = { ...empty, total, windows };
  if (windows.length < BASELINE_HOURS) return { ...base, state: 'little' };
  const totals = windows.map((w) => w.total);
  const busiest = windows.reduce(
    (best, w) => (w.total >= best.total ? w : best),
    windows[0] as EarlierWindow,
  );
  const common = { ...base, median: median(totals), busiest };
  if (total <= 0) {
    return { ...common, state: busiest.total > 0 ? 'empty' : 'quiet' };
  }
  const below = totals.filter((x) => x < total).length;
  const share = below / windows.length;
  return {
    ...common,
    state: 'compared',
    below,
    share,
    verdict: verdictOf(share, total),
  };
}

/** A baseline without its windows: what a file can keep, and all a sentence needs. */
export interface BaselineSummary {
  state: BaselineState;
  total: number;
  /** How many earlier windows there were. */
  windows: number;
  below: number;
  median: number;
  /** The busiest earlier window: when it ended (an hour, ISO) and its total. */
  busiest: { end: string; total: number } | null;
  share: number;
  verdict: Verdict | null;
}

const isoHour = (t: number): string => `${new Date(t).toISOString().slice(0, 13)}:00:00+00:00`;

export function summarize(x: Baseline): BaselineSummary {
  return {
    state: x.state,
    total: x.total,
    windows: x.windows.length,
    below: x.below,
    median: x.median,
    busiest: x.busiest === null ? null : { end: isoHour(x.busiest.end), total: x.busiest.total },
    share: x.share,
    verdict: x.verdict,
  };
}

/** The baseline sentence, from a summary. Null when there is no window to compare. */
export function baselineText(x: BaselineSummary): string | null {
  const n = x.windows;
  const ended = (b: { end: string }): string => dayLabel(ms(b.end));
  switch (x.state) {
    case 'none':
      return null;
    case 'little':
      return 'Too little history before the window to say whether that was unusual.';
    case 'quiet':
      return `No new-wallet fills in any of its ${n.toLocaleString('en-US')} earlier 72-hour windows either.`;
    case 'empty': {
      const busiest = x.busiest as { end: string; total: number };
      return `None in the window, where its ${n.toLocaleString('en-US')} earlier 72-hour windows had a median of ${fmtUsd(x.median)} (the busiest, ${fmtUsd(busiest.total)}, ended ${ended(busiest)}).`;
    }
    case 'compared': {
      const busiest = x.busiest as { end: string; total: number };
      const tail =
        busiest.total > 0
          ? `median ${fmtUsd(x.median)}; the busiest, ${fmtUsd(busiest.total)}, ended ${ended(busiest)}`
          : `median ${fmtUsd(x.median)}`;
      // The word follows from the numbers, so a file written under an older rule reads the same.
      const v = verdictOf(x.share, x.total);
      if (v === 'small') {
        return `That beat ${x.share >= 1 ? 'every earlier window' : 'most earlier windows'}, but it was only ${fmtUsd(x.total)}, against a median of ${fmtUsd(x.median)}: too small to call unusual.`;
      }
      const word = v === 'unusual' ? 'Unusual for this market.' : 'Ordinary for this market.';
      return `That was more than in ${x.below.toLocaleString('en-US')} of its ${n.toLocaleString('en-US')} earlier 72-hour windows (${tail}). ${word}`;
    }
  }
}

/**
 * One line under the before-the-news line: is that total a lot for this market?
 * Null when there is no before-the-news window to compare.
 */
export function baselineLine(market: MonthMarket): string | null {
  return baselineText(summarize(baseline(market)));
}

/** The clause for the month summary, from every market's baseline. Null when none could be compared. */
export function baselineSummary(data: MonthData): string | null {
  const all = data.stories.flatMap((s) => s.markets).map(baseline);
  const compared = all.filter((x) => x.state === 'compared');
  if (compared.length === 0) return null;
  const count = (v: Verdict): number => compared.filter((x) => x.verdict === v).length;
  const [ordinary, unusual, small] = [count('ordinary'), count('unusual'), count('small')];
  const head =
    compared.length === 1
      ? '1 market had enough history to compare'
      : `${compared.length.toString()} markets had enough history to compare`;
  if (compared.length === 1)
    return `${head}, and it was ${ordinary === 1 ? 'ordinary' : unusual === 1 ? 'unusual' : 'too small to call unusual'}.`;
  const parts = [
    ordinary > 0 ? `${ordinary.toString()} ordinary` : '',
    unusual > 0 ? `${unusual.toString()} unusual` : '',
    small > 0 ? `${small.toString()} too small to call unusual` : '',
  ].filter((p) => p !== '');
  return `${head}: ${parts.length <= 2 ? parts.join(' and ') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1] ?? ''}`}.`;
}

/**
 * What is wrong with a set of earlier windows, checked against the raw hourly
 * rows: a window that reaches into [anchor − windowHours, anchor), one that is
 * not 72 rows long, or one whose total is not its rows added up again.
 */
export function windowProblems(
  market: MonthMarket,
  windows: EarlierWindow[],
  windowHours = BASELINE_HOURS,
): string[] {
  const a = market.anchor;
  if (a === null) return windows.length > 0 ? ['windows without an anchor'] : [];
  const from = ms(a.at) - windowHours * HOUR;
  const to = ms(a.at);
  const out: string[] = [];
  // Parse each row's time once: the page asks on every repaint.
  const rowsAt = market.hourly.map((h) => ({ t: ms(h.t), v: h.freshYes + h.freshNo }));
  for (const w of windows) {
    const rows = rowsAt.filter((r) => r.t >= w.start && r.t < w.end);
    const sum = rows.reduce((n, r) => n + r.v, 0);
    if (w.start < to && w.end > from)
      out.push(`window ending ${new Date(w.end).toISOString()} overlaps`);
    if (rows.length !== BASELINE_HOURS)
      out.push(`window ending ${new Date(w.end).toISOString()} has ${rows.length.toString()} rows`);
    if (Math.abs(sum - w.total) >= 0.005)
      out.push(`window ending ${new Date(w.end).toISOString()} total differs`);
  }
  return out;
}
