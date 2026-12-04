/**
 * Evidence: the cases behind a verdict. Pure functions over board-data.json
 * (as parsed by parseBoardData). A tell "fires" on a walk-forward row when the
 * row's field is at or over the tell's fire line; the rows then split into
 * hits, false alarms and misses, and those counts are the score card's.
 */
import { fmtT } from '../grader/desk.js';
import type { BoardData, FireLine, WalkForwardRow } from '../grader/types.js';
import { labelOf } from '../landing/verdict.js';

export type Kind = 'hit' | 'falseAlarm' | 'miss';
export const KINDS: readonly Kind[] = ['hit', 'falseAlarm', 'miss'];
/** How each kind reads in a sentence or on a button. */
export const KIND_WORD: Readonly<Record<Kind, string>> = {
  hit: 'hits',
  falseAlarm: 'false alarms',
  miss: 'misses',
};

export type Closer = 'market' | 'ours' | 'level';

export interface EvidenceRow {
  /** The week the forecast was made (the row's date, YYYY-MM-DD). */
  t: string;
  market: string;
  question: string;
  short: string;
  /** The tell's reading that week, and the line it must reach. */
  reading: number | null;
  line: number;
  field: FireLine['field'];
  pMarket: number;
  /** The forecast with this tell added to the market. */
  ours: number;
  y: 0 | 1;
  closer: Closer;
}

/** The tell's fire line, from walkForward.fireLines. */
export function fireLineOf(data: BoardData, tell: string): FireLine | undefined {
  return data.walkForward.fireLines?.[tell];
}

/** The row's reading for a line's field. */
export function readingOf(row: WalkForwardRow, line: FireLine): number | null {
  const v = row[line.field];
  return v === undefined ? null : v;
}

/** Did the tell fire on this row? A missing reading never fires. */
export function firedOn(row: WalkForwardRow, line: FireLine): boolean {
  const v = readingOf(row, line);
  return v !== null && v >= line.atLeast;
}

/** Which kind a row is for a tell, or null when it neither fired nor resolved YES. */
export function kindOf(row: WalkForwardRow, line: FireLine): Kind | null {
  const fired = firedOn(row, line);
  if (fired) return row.y === 1 ? 'hit' : 'falseAlarm';
  return row.y === 1 ? 'miss' : null;
}

/** The forecast with only this tell added to the market (the model in use for an unknown tell). */
export function oursFor(row: WalkForwardRow, tell: string): number {
  if (tell === 'tankers') return row.m2t;
  if (tell === 'fresh-wallets') return row.m2w;
  return row.m2;
}

/** Whose forecast was nearer the outcome. Equal errors are level. */
export function closerOf(pMarket: number, ours: number, y: number): Closer {
  const m = Math.abs(pMarket - y);
  const o = Math.abs(ours - y);
  if (m === o) return 'level';
  return m < o ? 'market' : 'ours';
}

/** A question without its trailing "?" and cut to `max` characters. */
export function shortQuestion(question: string, max = 56): string {
  const q = question.replace(/\?\s*$/, '').trim();
  return q.length <= max ? q : `${q.slice(0, max - 1).trimEnd()}…`;
}

const questionOf = (data: BoardData): Map<string, string> =>
  new Map(data.walkForward.markets.map((m) => [m.id, m.question]));

/**
 * The rows of one kind for a tell, newest first. The three kinds partition the
 * rows that fired or resolved YES.
 */
export function evidenceRows(data: BoardData, tell: string, kind: Kind): EvidenceRow[] {
  const line = fireLineOf(data, tell);
  if (line === undefined) return [];
  const questions = questionOf(data);
  const out: EvidenceRow[] = [];
  for (const row of data.walkForward.rows) {
    if (kindOf(row, line) !== kind) continue;
    const question = questions.get(row.market) ?? row.market;
    const ours = oursFor(row, tell);
    out.push({
      t: row.t,
      market: row.market,
      question,
      short: shortQuestion(question),
      reading: readingOf(row, line),
      line: line.atLeast,
      field: line.field,
      pMarket: row.pMarket,
      ours,
      y: row.y,
      closer: closerOf(row.pMarket, ours, row.y),
    });
  }
  return out.sort((a, b) => (a.t === b.t ? a.market.localeCompare(b.market) : a.t < b.t ? 1 : -1));
}

/** Hits, false alarms and misses for a tell, counted from the rows. */
export function evidenceCounts(data: BoardData, tell: string): Record<Kind, number> {
  const c: Record<Kind, number> = { hit: 0, falseAlarm: 0, miss: 0 };
  const line = fireLineOf(data, tell);
  if (line === undefined) return c;
  for (const row of data.walkForward.rows) {
    const k = kindOf(row, line);
    if (k !== null) c[k] += 1;
  }
  return c;
}

/**
 * How many separate weeks a set of rows falls on. A tell's reading is shared by
 * every market open that week, so one surge counts once per open market in the
 * hits and false alarms; this counts the surge once.
 */
export function distinctWeeks(rows: readonly { t: string }[]): number {
  return new Set(rows.map((r) => r.t)).size;
}

/** The distinct weeks of each kind for a tell, and of the weeks it fired at all (hits and false alarms together). */
export function weekCounts(
  data: BoardData,
  tell: string,
): Record<Kind, number> & { fired: number } {
  const out = { hit: 0, falseAlarm: 0, miss: 0, fired: 0 };
  const line = fireLineOf(data, tell);
  if (line === undefined) return out;
  const by: Record<Kind, WalkForwardRow[]> = { hit: [], falseAlarm: [], miss: [] };
  for (const row of data.walkForward.rows) {
    const k = kindOf(row, line);
    if (k !== null) by[k].push(row);
  }
  return {
    hit: distinctWeeks(by.hit),
    falseAlarm: distinctWeeks(by.falseAlarm),
    miss: distinctWeeks(by.miss),
    fired: distinctWeeks([...by.hit, ...by.falseAlarm]),
  };
}

export interface WeekGroup {
  t: string;
  field: FireLine['field'];
  line: number;
  /** The tell's reading across this week's rows of the kind (one value when they agree). */
  reading: { min: number | null; max: number | null };
  /** Markets with a scored row that week, and how many of them resolved YES and NO. */
  open: number;
  yes: number;
  no: number;
  /** The markets whose rows are of this kind. */
  markets: Array<{ id: string; question: string; short: string; y: 0 | 1 }>;
}

/** The rows of one kind grouped to one entry per week, newest first. */
export function weekGroups(data: BoardData, tell: string, kind: Kind): WeekGroup[] {
  const line = fireLineOf(data, tell);
  if (line === undefined) return [];
  const questions = questionOf(data);
  const all = new Map<string, WalkForwardRow[]>();
  for (const r of data.walkForward.rows) all.set(r.t, [...(all.get(r.t) ?? []), r]);
  const groups = new Map<string, WeekGroup>();
  for (const row of data.walkForward.rows) {
    if (kindOf(row, line) !== kind) continue;
    const open = all.get(row.t) ?? [];
    const q = questions.get(row.market) ?? row.market;
    const reading = readingOf(row, line);
    const g = groups.get(row.t) ?? {
      t: row.t,
      field: line.field,
      line: line.atLeast,
      reading: { min: reading, max: reading },
      open: open.length,
      yes: open.filter((r) => r.y === 1).length,
      no: open.filter((r) => r.y === 0).length,
      markets: [],
    };
    if (reading !== null) {
      g.reading.min = g.reading.min === null ? reading : Math.min(g.reading.min, reading);
      g.reading.max = g.reading.max === null ? reading : Math.max(g.reading.max, reading);
    }
    g.markets.push({ id: row.market, question: q, short: shortQuestion(q), y: row.y });
    groups.set(row.t, g);
  }
  return [...groups.values()].sort((a, b) => (a.t < b.t ? 1 : -1));
}

/** True when every week's rows agree on the tell's reading: one surge, seen by every open market. */
export function readingIsShared(data: BoardData, tell: string): boolean {
  const line = fireLineOf(data, tell);
  if (line === undefined) return false;
  const seen = new Map<string, number | null>();
  for (const r of data.walkForward.rows) {
    const v = readingOf(r, line);
    if (seen.has(r.t) && seen.get(r.t) !== v) return false;
    seen.set(r.t, v);
  }
  return true;
}

/** "Mar 29" for a week's date. */
export function weekLabel(t: string): string {
  const MONTHS = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const d = new Date(`${t}T00:00:00Z`);
  return `${MONTHS[d.getUTCMonth()] ?? ''} ${d.getUTCDate().toString()}`;
}

/** Tells with a fire line and settled history: the ones whose counts can be opened. */
export function evidenceTells(data: BoardData): string[] {
  return Object.keys(data.walkForward.fireLines ?? {}).filter((t) => {
    const r = data.tells[t];
    return r !== undefined && (r.verdict === 'killed' || r.verdict === 'graded');
  });
}

const usd = (x: number): string =>
  x >= 1_000_000
    ? `$${(x / 1_000_000).toFixed(1)}M`
    : x >= 1000
      ? `$${Math.round(x / 1000).toString()}k`
      : `$${Math.round(x).toString()}`;

/** A reading as the board prints it: "$854" or "T 2.3". */
export function formatReading(field: FireLine['field'], v: number | null): string {
  if (v === null) return '—';
  return field === 'wUsd' ? usd(v) : fmtT(v);
}

/** A fire line as the board prints it: "≥ $10k" or "T ≥ 2". */
export function formatLine(field: FireLine['field'], atLeast: number): string {
  return field === 'wUsd' ? `≥ ${usd(atLeast)}` : fmtT(atLeast).replace('T ', 'T ≥ ');
}

/** A fire line as a bare value: "$10k" or "2". */
export function lineValue(field: FireLine['field'], atLeast: number): string {
  return field === 'wUsd' ? usd(atLeast) : atLeast.toString();
}

// ── Case file ────────────────────────────────────────────────────────────

export interface CaseWeek {
  t: string;
  pMarket: number;
  /** The model in use (market plus both tells). */
  ours: number;
  brierMarket: number;
  brierOurs: number;
  closer: Closer;
  /** Ids of the tells that fired this week. */
  fired: string[];
  /** One entry per tell that fired: its reading that week and its line. */
  firings: Array<{ tell: string; field: FireLine['field']; reading: number | null; line: number }>;
  /** The outcome of the market, for the sentence about this week. */
  outcome: 'YES' | 'NO';
}

export interface CaseFile {
  id: string;
  question: string;
  outcome: 'YES' | 'NO';
  /** Oldest first. */
  weeks: CaseWeek[];
  marketCloser: number;
  oursCloser: number;
  level: number;
  /** "The market was closer on 3 of 4 weeks." */
  line: string;
}

const weeksWord = (n: number): string => `${n.toString()} ${n === 1 ? 'week' : 'weeks'}`;

/** The one-line verdict on a market's weeks. */
export function caseLine(marketCloser: number, oursCloser: number, n: number): string {
  if (marketCloser > oursCloser)
    return `The market was closer on ${marketCloser.toString()} of ${weeksWord(n)}.`;
  if (oursCloser > marketCloser)
    return `Ours was closer on ${oursCloser.toString()} of ${weeksWord(n)}.`;
  if (marketCloser === 0) return `Ours and the market were level on all ${weeksWord(n)}.`;
  return `Ours and the market were each closer on ${marketCloser.toString()} of ${weeksWord(n)}.`;
}

/** The case file for one market, or undefined when no scored row belongs to it. */
export function caseFile(data: BoardData, id: string): CaseFile | undefined {
  const market = data.walkForward.markets.find((m) => m.id === id);
  const rows = data.walkForward.rows
    .filter((r) => r.market === id)
    .sort((a, b) => (a.t < b.t ? -1 : 1));
  if (market === undefined || rows.length === 0) return undefined;
  const lines = Object.entries(data.walkForward.fireLines ?? {});
  const weeks: CaseWeek[] = rows.map((r) => ({
    t: r.t,
    pMarket: r.pMarket,
    ours: r.m2,
    brierMarket: (r.pMarket - r.y) ** 2,
    brierOurs: (r.m2 - r.y) ** 2,
    closer: closerOf(r.pMarket, r.m2, r.y),
    fired: lines.filter(([, l]) => firedOn(r, l)).map(([t]) => t),
    firings: lines
      .filter(([, l]) => firedOn(r, l))
      .map(([tell, l]) => ({ tell, field: l.field, reading: readingOf(r, l), line: l.atLeast })),
    outcome: (market.outcome === 1 ? 'YES' : 'NO') as 'YES' | 'NO',
  }));
  const marketCloser = weeks.filter((w) => w.closer === 'market').length;
  const oursCloser = weeks.filter((w) => w.closer === 'ours').length;
  return {
    id,
    question: market.question,
    outcome: market.outcome === 1 ? 'YES' : 'NO',
    weeks,
    marketCloser,
    oursCloser,
    level: weeks.length - marketCloser - oursCloser,
    line: caseLine(marketCloser, oursCloser, weeks.length),
  };
}

/** A tell's name for a drawer title. */
export const tellName = (tell: string): string => labelOf(tell);

/** One plain line per tell that fired in a week: "Mar 29: tankers at T 4.2 (line 2). The market said 46%. It settled NO." */
export function firingLines(c: CaseFile): string[] {
  return c.weeks.flatMap((w) =>
    w.firings.map(
      (f) =>
        `${weekLabel(w.t)}: ${tellName(f.tell).toLowerCase()} at ${formatReading(f.field, f.reading)} (line ${lineValue(f.field, f.line)}). The market said ${Math.round(w.pMarket * 100).toString()}%. It settled ${w.outcome}.`,
    ),
  );
}
