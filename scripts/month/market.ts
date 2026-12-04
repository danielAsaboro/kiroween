/**
 * One market, from its raw fills, wallets' first activity and price history to
 * the rows of month.json. Pure: nothing here fetches. Wallet addresses appear
 * only in the input and in `RawTrade`; build.ts turns them into labels before
 * anything is written.
 */
import {
  FRESH_DAYS,
  MOVE_RULE,
  SERIES_DAYS_AFTER,
  SERIES_DAYS_BEFORE,
  WINDOW_HOURS,
} from './rules.js';

export const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export const floorHour = (ms: number): number => Math.floor(ms / HOUR) * HOUR;
/** "2026-11-23T14:00:00+00:00", the form month.json uses. */
export const iso = (ms: number): string => `${new Date(ms).toISOString().slice(0, 13)}:00:00+00:00`;

/** One $500+ fill, as the Data API gives it (the wallet is an address). */
export interface Fill {
  /** Seconds since the epoch. */
  sec: number;
  wallet: string;
  side: 'BUY' | 'SELL';
  /** 0 for Yes, 1 for No. */
  outcomeIndex: number;
  /** Shares times price. */
  usd: number;
}

export interface PricePoint {
  /** Seconds since the epoch. */
  t: number;
  p: number;
}

/** The side a fill moved money toward: buying YES or selling NO is YES. */
export function sideOf(f: Pick<Fill, 'side' | 'outcomeIndex'>): 'YES' | 'NO' {
  const yesShares = f.outcomeIndex === 0;
  return (f.side === 'BUY') === yesShares ? 'YES' : 'NO';
}

export interface RawTrade {
  /** The hour of the fill. */
  t: string;
  wallet: string;
  side: 'YES' | 'NO';
  action: 'bought' | 'sold';
  shares: 'YES' | 'NO';
  /** Rounded to $10. */
  usd: number;
  walletAgeHours: number;
  beforeNews: boolean;
}

export interface HourRow {
  t: string;
  p: number | null;
  freshYes: number;
  freshNo: number;
}

/**
 * The price of each hour from `fromHour` to `toHour` inclusive: the latest
 * sample before the hour ends, carried forward, and null before the first one.
 */
export function priceRows(
  prices: readonly PricePoint[],
  fromHour: number,
  toHour: number,
): Array<{ hour: number; p: number | null }> {
  const sorted = [...prices].sort((a, b) => a.t - b.t);
  const out: Array<{ hour: number; p: number | null }> = [];
  let i = 0;
  let last: number | null = null;
  // Samples before the first hour still set the price it opens at.
  for (let hour = fromHour; hour <= toHour; hour += HOUR) {
    while (i < sorted.length && (sorted[i] as PricePoint).t * 1000 < hour + HOUR) {
      last = (sorted[i] as PricePoint).p;
      i++;
    }
    out.push({ hour, p: last === null ? null : Math.round(last * 10_000) / 10_000 });
  }
  return out;
}

/**
 * The first hour whose price is MOVE_RULE or more from the hour before: in
 * either direction for an open market, toward the outcome for a settled one.
 */
export function firstPriceMove(
  rows: ReadonlyArray<{ hour: number; p: number | null }>,
  outcome: 'YES' | 'NO' | null,
): number | null {
  for (let i = 1; i < rows.length; i++) {
    const a = (rows[i - 1] as { p: number | null }).p;
    const b = (rows[i] as { p: number | null }).p;
    if (a === null || b === null) continue;
    const d = b - a;
    // The small epsilon keeps a move of exactly 30 points from failing on floating point.
    const hit =
      outcome === 'YES'
        ? d >= MOVE_RULE - 1e-9
        : outcome === 'NO'
          ? d <= -MOVE_RULE + 1e-9
          : Math.abs(d) >= MOVE_RULE - 1e-9;
    if (hit) return (rows[i] as { hour: number }).hour;
  }
  return null;
}

/** A big price move: the hour, and the price 72 hours before it and at it. */
export interface PriceMove {
  at: number;
  from: number;
  to: number;
}

/**
 * The first hour whose price had moved MOVE_RULE or more from where it stood 72
 * hours earlier: toward the outcome for a settled market, either way for an
 * open one. Null when there is none.
 */
export function bigMove(
  rows: ReadonlyArray<{ hour: number; p: number | null }>,
  outcome: 'YES' | 'NO' | null,
  hours = WINDOW_HOURS,
): PriceMove | null {
  const at = new Map(rows.map((r) => [r.hour, r.p]));
  for (const r of rows) {
    const before = at.get(r.hour - hours * HOUR);
    if (r.p === null || before === undefined || before === null) continue;
    const d = r.p - before;
    // The small epsilon keeps a move of exactly 30 points from failing on floating point.
    const hit =
      outcome === 'YES'
        ? d >= MOVE_RULE - 1e-9
        : outcome === 'NO'
          ? d <= -MOVE_RULE + 1e-9
          : Math.abs(d) >= MOVE_RULE - 1e-9;
    if (hit) return { at: r.hour, from: before, to: r.p };
  }
  return null;
}

export interface Anchor {
  at: string;
  kind: 'gdelt' | 'price';
  gdeltAt: string | null;
  moveRule: number;
}

/** The anchor: the earlier of the news hour and the first price move. Null with no news. */
export function chooseAnchor(newsHour: number | null, moveHour: number | null): Anchor | null {
  if (newsHour === null) return null;
  const price = moveHour !== null && moveHour < newsHour;
  return {
    at: iso(price ? (moveHour as number) : newsHour),
    kind: price ? 'price' : 'gdelt',
    gdeltAt: iso(newsHour),
    moveRule: MOVE_RULE,
  };
}

/** The hours of the chart: from the later of opening and 14 days before the anchor, to the earliest end. */
export function seriesWindow(o: {
  opened: number;
  settled: number | null;
  asOf: number;
  anchor: number | null;
}): { start: number; end: number } {
  const openedHour = floorHour(o.opened);
  const asOf = floorHour(o.asOf);
  const settled = o.settled === null ? Infinity : floorHour(o.settled);
  if (o.anchor === null) return { start: openedHour, end: Math.min(settled, asOf) };
  return {
    start: Math.max(openedHour, o.anchor - SERIES_DAYS_BEFORE * DAY),
    end: Math.min(settled, o.anchor + SERIES_DAYS_AFTER * DAY, asOf),
  };
}

export interface BuiltMarket {
  hourly: HourRow[];
  /** $500+ fills inside the chart's hours, by anyone. */
  fills: number;
  trades: RawTrade[];
  beforeNews: {
    freshYes72h: number;
    freshNo72h: number;
    pAt72hBefore: number | null;
    pAt1hBefore: number | null;
    pAt24hAfter: number | null;
    marketOpenHoursBefore: number;
  } | null;
}

const cents = (x: number): number => Math.round(x * 100) / 100;

/** A market's rows, given its window, anchor, fills, first activities and prices. */
export function buildRows(o: {
  window: { start: number; end: number };
  anchor: number | null;
  opened: number;
  fills: readonly Fill[];
  /** Seconds of each wallet's first activity, by address. */
  firstActivity: ReadonlyMap<string, number>;
  prices: ReadonlyArray<{ hour: number; p: number | null }>;
}): BuiltMarket {
  const { start, end } = o.window;
  const priceAt = new Map(o.prices.map((r) => [r.hour, r.p]));
  const hourly = new Map<number, { yes: number; no: number }>();
  const trades: RawTrade[] = [];
  let fills = 0;
  const from = o.anchor === null ? null : o.anchor - WINDOW_HOURS * HOUR;
  for (const f of [...o.fills].sort((a, b) => a.sec - b.sec)) {
    const hour = floorHour(f.sec * 1000);
    if (hour < start || hour > end) continue;
    fills++;
    const first = o.firstActivity.get(f.wallet);
    if (first === undefined) continue;
    const ageHours = (f.sec - first) / 3600;
    if (ageHours < 0 || ageHours > FRESH_DAYS * 24) continue;
    const side = sideOf(f);
    const cell = hourly.get(hour) ?? { yes: 0, no: 0 };
    if (side === 'YES') cell.yes += f.usd;
    else cell.no += f.usd;
    hourly.set(hour, cell);
    trades.push({
      t: iso(hour),
      wallet: f.wallet,
      side,
      action: f.side === 'BUY' ? 'bought' : 'sold',
      shares: f.outcomeIndex === 0 ? 'YES' : 'NO',
      usd: Math.round(f.usd / 10) * 10,
      walletAgeHours: Math.round(ageHours * 10) / 10,
      beforeNews: from !== null && o.anchor !== null && hour >= from && hour < o.anchor,
    });
  }
  const rows: HourRow[] = [];
  for (let hour = start; hour <= end; hour += HOUR) {
    const cell = hourly.get(hour);
    rows.push({
      t: iso(hour),
      p: priceAt.get(hour) ?? null,
      freshYes: cents(cell?.yes ?? 0),
      freshNo: cents(cell?.no ?? 0),
    });
  }
  let beforeNews: BuiltMarket['beforeNews'] = null;
  if (o.anchor !== null && from !== null) {
    let yes = 0;
    let no = 0;
    for (const r of rows) {
      const t = Date.parse(r.t);
      if (t >= from && t < (o.anchor as number)) {
        yes += r.freshYes;
        no += r.freshNo;
      }
    }
    // The price "at" a time is the latest hourly row at or before it.
    const at = (time: number): number | null => {
      let found: number | null = null;
      for (const r of rows) if (Date.parse(r.t) <= time) found = r.p;
      return rows.length > 0 && Date.parse((rows[0] as HourRow).t) <= time ? found : null;
    };
    const after = o.anchor + 24 * HOUR;
    beforeNews = {
      freshYes72h: cents(yes),
      freshNo72h: cents(no),
      pAt72hBefore: at(from),
      pAt1hBefore: at(o.anchor - HOUR),
      pAt24hAfter: after <= end ? at(after) : null,
      marketOpenHoursBefore: Math.floor((o.anchor - floorHour(o.opened)) / HOUR),
    };
  }
  return { hourly: rows, fills, trades, beforeNews };
}
