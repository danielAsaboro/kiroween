/**
 * Desk numbers: everything the ticker, Moving list, wire, record, asserts and
 * command bar print. Pure functions over board-data.json (as parsed by
 * parseBoardData); the UI formats nothing it did not get from here.
 *
 * Units: market, fused and gap in board-data.json are fractions (0.255 = 25.5%).
 * "pts" below are percentage points.
 */
import type { MarketEntry, ModelEntry, Provenance, ReplayHour, WalkForwardRow } from './types.js';

/**
 * Fire lines come from each tell's rule text in board-data.json
 * ("... fired at >= $10k", "... fired at T >= 2"). There is no fallback: a
 * rule without a line gives `undefined`, and nothing is then reported as fired.
 */
export function walletLine(rule: string | undefined): number | undefined {
  const m = rule === undefined ? null : /fired at\s*(?:>=|≥)\s*\$([\d.,]+)\s*([kKmM]?)/.exec(rule);
  if (m?.[1] === undefined) return undefined;
  const v = Number(m[1].replace(/,/g, ''));
  if (!Number.isFinite(v)) return undefined;
  const unit = (m[2] ?? '').toLowerCase();
  return v * (unit === 'k' ? 1e3 : unit === 'm' ? 1e6 : 1);
}

/** The tankers fire line, from "fired at T >= 2". */
export function tankerLine(rule: string | undefined): number | undefined {
  const m =
    rule === undefined ? null : /fired at\s*(?:T\s*)?(?:>=|≥)\s*(?:T\s*)?(-?[\d.]+)/.exec(rule);
  const v = m?.[1] === undefined ? NaN : Number(m[1]);
  return Number.isFinite(v) ? v : undefined;
}

/** Both fire lines, read from the tells' rule text. */
export interface FireLines {
  wallets: number | undefined;
  tankers: number | undefined;
}

export function fireLines(
  tells: Readonly<Record<string, { rule?: string } | undefined>>,
): FireLines {
  return {
    wallets: walletLine(tells['fresh-wallets']?.rule),
    tankers: tankerLine(tells['tankers']?.rule),
  };
}

/** Second lane on the event chart: the "connection" line. */
export const CONNECTION_LINE = 100_000;
/** A gap of at least this many points lights a cell. */
export const LIT_GAP_PTS = 5;
/** Window for "change over the last N hours". */
export const DH = 6;

// ── formatting ─────────────────────────────────────────────────────────────

const r1 = (v: number): string => {
  const x = Math.round(v * 10) / 10;
  return Number.isInteger(x) ? x.toFixed(0) : x.toFixed(1);
};

export function fmtUsd(v: number): string {
  if (v >= 1e6) return `$${r1(v / 1e6)}M`;
  if (v >= 1e3) return `$${Math.round(v / 1e3).toString()}k`;
  return `$${Math.round(v).toString()}`;
}

/** Signed points, "+2.1" or "−0.4". */
export function fmtSigned(pts: number, digits = 1): string {
  const body = digits === 1 ? r1(Math.abs(pts)) : Math.abs(pts).toFixed(digits);
  return `${pts >= 0 ? '+' : '−'}${body}`;
}

export const fmtPct = (fraction: number): string => `${(fraction * 100).toFixed(1)}%`;

// ── hours ──────────────────────────────────────────────────────────────────

/** Replay index for a playhead: the last real hour once the playhead passes it. */
export function hourIx(hours: readonly ReplayHour[], playhead: number): number {
  return Math.max(0, Math.min(playhead, hours.length - 1));
}

const gapPts = (h: ReplayHour): number => (h.fused - h.market) * 100;

/** True when the board lights the lead question at this hour: the gap reaches the lit line. */
export function isLit(h: ReplayHour): boolean {
  return gapPts(h) >= LIT_GAP_PTS;
}

/** "T 13" / "T −0.7", or "—" when the hour has no tanker reading. */
export function fmtT(t: number | null): string {
  if (t === null) return '—';
  return `T ${t < 0 ? '−' : ''}${r1(Math.abs(t))}`;
}

/** The tankers fire line as a label: "T ≥ 2". */
export const fmtTLine = (line: number): string => fmtT(line).replace('T ', 'T ≥ ');

/** True when the hour's tanker reading is at or over the line. */
export const tankersFired = (h: ReplayHour, line: number | undefined): boolean =>
  line !== undefined && h.tanker_T !== null && h.tanker_T >= line;

/** True when the hour's fresh-wallet money is at or over the line. */
export const walletsFired = (h: ReplayHour, line: number | undefined): boolean =>
  line !== undefined && h.fresh_wallet_usd_72h >= line;

// ── ticker ─────────────────────────────────────────────────────────────────

export interface TickerNumbers {
  walletsUsd: number;
  walletsLit: boolean;
  firedHours: number;
  /** Hours counted so far (playhead + 1). */
  hoursSoFar: number;
  connectionHours: number;
  /** Largest tells-minus-market gap so far, in points. */
  maxGapPts: number;
  maxGapHour: number;
  notes: number;
  brierMarket: number | undefined;
  brierOurs: number | undefined;
}

export function tickerNumbers(
  hours: readonly ReplayHour[],
  playhead: number,
  noteHours: readonly number[],
  lines: FireLines,
  models?: readonly ModelEntry[],
): TickerNumbers {
  const i = hourIx(hours, playhead);
  let fired = 0;
  let conn = 0;
  let maxGap = -Infinity;
  let maxHour = 0;
  for (let h = 0; h <= i; h++) {
    const row = hours[h];
    if (row === undefined) continue;
    if (walletsFired(row, lines.wallets)) fired++;
    if (row.fresh_wallet_usd_72h >= CONNECTION_LINE) conn++;
    const g = gapPts(row);
    if (g > maxGap) {
      maxGap = g;
      maxHour = h;
    }
  }
  const now = hours[i];
  return {
    walletsUsd: now?.fresh_wallet_usd_72h ?? 0,
    walletsLit: now !== undefined && walletsFired(now, lines.wallets),
    firedHours: fired,
    hoursSoFar: i + 1,
    connectionHours: conn,
    maxGapPts: Number.isFinite(maxGap) ? maxGap : 0,
    maxGapHour: maxHour,
    notes: noteHours.filter((p) => p <= playhead).length,
    brierMarket: models?.find((m) => m.key === 'M0')?.brier,
    brierOurs: models?.find((m) => m.inUse === true)?.brier,
  };
}

/** Hour of the largest gap over the whole replay (the MAX jump). */
export function maxGapHour(hours: readonly ReplayHour[]): number {
  let best = -Infinity;
  let at = 0;
  hours.forEach((h, i) => {
    if (gapPts(h) > best) {
      best = gapPts(h);
      at = i;
    }
  });
  return at;
}

// ── live fields: 6 h change and flash signature ────────────────────────────

export interface Change {
  /** "▲ 2 pts" or "" when nothing moved. */
  text: string;
  direction: 1 | 0 | -1;
}

const arrow = (d: number): string => (d > 0 ? '▲ ' : d < 0 ? '▼ ' : '');
const sign = (d: number): 1 | 0 | -1 => (d > 0 ? 1 : d < 0 ? -1 : 0);

export interface SixHour {
  tells: Change;
  market: Change;
  wallets: Change;
  tankers: Change;
}

/** Change over the last six hours for the lead question and the wallet reading. */
export function sixHourChanges(hours: readonly ReplayHour[], playhead: number): SixHour {
  const i = hourIx(hours, playhead);
  const j = Math.max(0, i - DH);
  const now = hours[i];
  const then = hours[j];
  const none: Change = { text: '', direction: 0 };
  if (now === undefined || then === undefined) {
    return { tells: none, market: none, wallets: none, tankers: none };
  }
  const dT = now.tanker_T !== null && then.tanker_T !== null ? now.tanker_T - then.tanker_T : 0;
  const dt = Math.round(now.fused * 100) - Math.round(then.fused * 100);
  const dm = (now.market - then.market) * 100;
  const dw = now.fresh_wallet_usd_72h - then.fresh_wallet_usd_72h;
  return {
    tells:
      dt === 0 ? none : { text: `${arrow(dt)}${Math.abs(dt).toString()} pts`, direction: sign(dt) },
    market:
      Math.abs(dm) < 0.05
        ? none
        : { text: `${arrow(dm)}${r1(Math.abs(dm))} pts`, direction: sign(dm) },
    wallets:
      Math.round(dw / 1e3) === 0
        ? none
        : { text: `${arrow(dw)}${fmtUsd(Math.abs(dw))}`, direction: sign(dw) },
    tankers:
      Math.abs(dT) < 0.05
        ? none
        : { text: `${arrow(dT)}${r1(Math.abs(dT))} T`, direction: sign(dT) },
  };
}

/**
 * Coarse signature that changes only on a real move: a whole point in tells
 * or market, a wallet fire, or a 25 % step in fresh-wallet money.
 */
export function leadSignature(h: ReplayHour, walletsLine: number | undefined): string {
  return `${Math.round(h.fused * 100).toString()}/${Math.round(h.market * 100).toString()}${
    walletsFired(h, walletsLine) ? 'F' : 'Q'
  }`;
}

/** Tankers flash on a fire or a whole step in T. */
export function tankerSignature(h: ReplayHour, line: number | undefined): string {
  if (h.tanker_T === null) return '';
  return `${Math.round(h.tanker_T).toString()}${tankersFired(h, line) ? 'F' : 'Q'}`;
}

export function walletSignature(h: ReplayHour, line: number | undefined): string {
  const step = Math.round(Math.log(1 + h.fresh_wallet_usd_72h) / Math.log(1.25));
  return `${step.toString()}${walletsFired(h, line) ? 'F' : 'Q'}`;
}

// ── moving ─────────────────────────────────────────────────────────────────

export interface MovingItem {
  title: string;
  /** "▲ 1.5 pts" or "—". */
  value: string;
  /** Relative size of the move, for ranking and the size bar (0–1 shown). */
  rel: number;
  direction: 1 | 0 | -1;
  /** Node id to fly to, or "press" to switch the feed. */
  go: string;
  /** A reading crossed its fire line in the window. Drawn pumpkin. */
  fire: boolean;
}

export interface PressNote {
  p: number;
}

/** The biggest relative six-hour changes, ranked, top four. */
export function movingList(
  hours: readonly ReplayHour[],
  pressNotes: readonly PressNote[],
  playhead: number,
  ids: { lead: string; wallets: string; tankers: string },
  lines: FireLines,
): MovingItem[] {
  const i = hourIx(hours, playhead);
  const j = Math.max(0, i - DH);
  const now = hours[i];
  const then = hours[j];
  if (now === undefined || then === undefined) return [];
  const dm = (now.market - then.market) * 100;
  const dt = Math.round(now.fused * 100) - Math.round(then.fused * 100);
  const dw = now.fresh_wallet_usd_72h - then.fresh_wallet_usd_72h;
  const dg = gapPts(now) - gapPts(then);
  const dT = now.tanker_T !== null && then.tanker_T !== null ? now.tanker_T - then.tanker_T : 0;
  // A fire is a reading that has just crossed up over its line.
  const walletFire =
    (walletsFired(now, lines.wallets) && !walletsFired(then, lines.wallets)) ||
    (now.fresh_wallet_usd_72h >= CONNECTION_LINE && then.fresh_wallet_usd_72h < CONNECTION_LINE);
  const tankerFire = tankersFired(now, lines.tankers) && !tankersFired(then, lines.tankers);
  const press = pressNotes.filter((n) => n.p <= playhead && n.p > i - 24).length;
  const items: MovingItem[] = [
    {
      title: 'Market',
      value: Math.abs(dm) >= 0.05 ? `${arrow(dm)}${r1(Math.abs(dm))} pts` : '—',
      rel: Math.abs(dm) / Math.max(1, then.market * 100),
      direction: sign(dm),
      go: ids.lead,
      fire: false,
    },
    {
      title: 'With the omens',
      value: dt !== 0 ? `${arrow(dt)}${Math.abs(dt).toString()} pts` : '—',
      rel: Math.abs(dt) / Math.max(1, then.fused * 100),
      direction: sign(dt),
      go: ids.lead,
      fire: false,
    },
    {
      title: 'Fresh wallets 72 h',
      value: Math.round(dw / 1e3) !== 0 ? `${arrow(dw)}${fmtUsd(Math.abs(dw))}` : '—',
      rel: Math.abs(dw) / Math.max(1e3, then.fresh_wallet_usd_72h),
      direction: sign(dw),
      go: ids.wallets,
      fire: walletFire,
    },
    {
      title: 'Tankers',
      value: Math.abs(dT) >= 0.05 ? `${arrow(dT)}${r1(Math.abs(dT))} T` : '—',
      rel: Math.abs(dT) / Math.max(1, Math.abs(then.tanker_T ?? 0)),
      direction: sign(dT),
      go: ids.tankers,
      fire: tankerFire,
    },
    {
      title: 'Difference',
      value: Math.abs(dg) >= 0.05 ? `${arrow(dg)}${r1(Math.abs(dg))} pts` : '—',
      rel: Math.abs(dg) / 5,
      direction: sign(dg),
      go: ids.lead,
      fire: false,
    },
    {
      title: 'Press, 24 h',
      value: press > 0 ? String(press) : '—',
      rel: press * 0.4,
      direction: press > 0 ? 1 : 0,
      go: 'press',
      fire: false,
    },
  ];
  // Stable sort: ties keep the order above.
  return items
    .map((x, k) => ({ x, k }))
    .sort((a, b) => b.x.rel - a.x.rel || a.k - b.k)
    .slice(0, 4)
    .map((e) => e.x);
}

// ── wire ───────────────────────────────────────────────────────────────────

export interface WireRow {
  /** Replay hour; null for node rows with no time. */
  h: number | null;
  /** Tie-break within an hour: higher first. */
  order: number;
  kind: 'Reading' | 'Fire' | 'Fused' | 'Press' | 'Note' | 'Node';
  name: string;
  operator: string;
  value: string;
  line: string;
  state: string;
  lit: boolean;
  ai: boolean;
}

export interface WireNote {
  p: number;
  text: string;
  press: boolean;
  /** Whether the note's node is the framed question or under it. */
  inScope: boolean;
}

export interface WireNode {
  name: string;
  state: string;
}

export const WIRE_HOURS = 48;

/** Fired / Quiet, or a dash when the tell has no line to fire against. */
const stateOf = (fired: boolean, line: number | undefined): string =>
  line === undefined ? '—' : fired ? 'Fired' : 'Quiet';

/** Every reading, fusion, fire and note under the framed question, newest first. */
export function wireRows(opts: {
  hours: readonly ReplayHour[];
  graded: boolean;
  playhead: number;
  notes: readonly WireNote[];
  nodes: readonly WireNode[];
  /** Fire lines from the tells' rule text. */
  lines: FireLines;
}): WireRow[] {
  const { hours, graded, playhead } = opts;
  const rows: WireRow[] = [];
  if (graded && hours.length > 0) {
    const end = hourIx(hours, playhead);
    for (let h = Math.max(0, end - (WIRE_HOURS - 1)); h <= end; h++) {
      const cur = hours[h];
      if (cur === undefined) continue;
      const usd = cur.fresh_wallet_usd_72h;
      rows.push({
        h,
        order: 0,
        kind: 'Reading',
        name: 'Fresh-wallet YES fills, 72 h',
        operator: 'Node',
        value: fmtUsd(usd),
        line: opts.lines.wallets === undefined ? '—' : fmtUsd(opts.lines.wallets),
        state: stateOf(walletsFired(cur, opts.lines.wallets), opts.lines.wallets),
        lit: walletsFired(cur, opts.lines.wallets),
        ai: false,
      });
      const prev = hours[h - 1];
      // A tanker reading is a daily count: list it when it changes, and at the top of the window.
      if (
        cur.tanker_T !== null &&
        (h === Math.max(0, end - (WIRE_HOURS - 1)) || prev?.tanker_T !== cur.tanker_T)
      ) {
        const tl = opts.lines.tankers;
        rows.push({
          h,
          order: 0,
          kind: 'Reading',
          name: 'KC-135 / KC-46 count vs 8-week median',
          operator: 'Node',
          value: fmtT(cur.tanker_T),
          line: tl === undefined ? '—' : fmtTLine(tl),
          state: stateOf(tankersFired(cur, tl), tl),
          lit: tankersFired(cur, tl),
          ai: false,
        });
      }
      if (
        prev !== undefined &&
        usd >= CONNECTION_LINE !== prev.fresh_wallet_usd_72h >= CONNECTION_LINE
      ) {
        rows.push({
          h,
          order: 1,
          kind: 'Fire',
          name: 'Wallets ≥ $100k in 72 h → price up within 1 h',
          operator: 'Your AI',
          value: fmtUsd(usd),
          line: fmtUsd(CONNECTION_LINE),
          state: usd >= CONNECTION_LINE ? 'Fired' : 'Quiet',
          lit: usd >= CONNECTION_LINE,
          ai: true,
        });
      }
      rows.push({
        h,
        order: 2,
        kind: 'Fused',
        name: `With the omens · ${cur.model}`,
        operator: 'Board',
        value: `${Math.round(cur.fused * 100).toString()}%`,
        line: `${r1(cur.market * 100)}%`,
        state: fmtSigned(gapPts(cur)),
        lit: gapPts(cur) >= LIT_GAP_PTS,
        ai: false,
      });
    }
  } else {
    for (const n of opts.nodes) {
      rows.push({
        h: null,
        order: 0,
        kind: 'Node',
        name: n.name,
        operator: 'Node',
        value: '—',
        line: '—',
        state: n.state,
        lit: false,
        ai: false,
      });
    }
  }
  for (const n of opts.notes) {
    if (n.p > playhead || !n.inScope) continue;
    rows.push({
      h: n.p,
      order: 3,
      kind: n.press ? 'Press' : 'Note',
      name: n.text,
      operator: n.press ? 'Press' : 'Your AI',
      value: '',
      line: '',
      state: '',
      lit: false,
      ai: !n.press,
    });
  }
  return rows.sort((a, b) => (b.h ?? -1) - (a.h ?? -1) || b.order - a.order);
}

// ── record ─────────────────────────────────────────────────────────────────

export interface RecordMarket {
  id: string;
  question: string;
  yes: boolean;
  rows: number;
  /** Mean squared error of the market price and of ours, over this market's rows. */
  brierMarket: number;
  brierOurs: number;
  /** Ours minus market; negative means ours beat the market. */
  delta: number;
  lastMarket: number;
  lastOurs: number;
}

export interface ReliabilityBin {
  /** Mean forecast in the bin. */
  forecast: number;
  /** Observed YES rate. */
  observed: number;
  n: number;
}

export interface RecordSummary {
  markets: RecordMarket[];
  rows: number;
  better: number;
  worse: number;
  yes: number;
  reliability: { market: ReliabilityBin[]; ours: ReliabilityBin[] };
}

/** A market counts as better or worse only past this Brier gap. */
export const RECORD_EPS = 5e-4;

/** Mean squared error of one forecast column over all rows. */
export function recomputeBrier(
  rows: readonly WalkForwardRow[],
  key: 'pMarket' | 'm1' | 'm2w' | 'm2' | 'm2t',
): number {
  if (rows.length === 0) return NaN;
  return rows.reduce((s, r) => s + (r[key] - r.y) ** 2, 0) / rows.length;
}

function bins(rows: readonly WalkForwardRow[], key: 'pMarket' | 'm2'): ReliabilityBin[] {
  const acc = [0, 1, 2, 3, 4].map(() => ({ n: 0, p: 0, y: 0 }));
  for (const r of rows) {
    const b = acc[Math.min(4, Math.floor(r[key] * 5))];
    if (b === undefined) continue;
    b.n++;
    b.p += r[key];
    b.y += r.y;
  }
  return acc
    .filter((b) => b.n > 0)
    .map((b) => ({ forecast: b.p / b.n, observed: b.y / b.n, n: b.n }));
}

/** The settled markets of the walk-forward, ours (M2, the model in use) against the market. */
export function recordSummary(
  markets: readonly MarketEntry[],
  rows: readonly WalkForwardRow[],
): RecordSummary {
  const by = new Map<string, WalkForwardRow[]>();
  for (const r of rows) {
    const list = by.get(r.market);
    if (list === undefined) by.set(r.market, [r]);
    else list.push(r);
  }
  const out: RecordMarket[] = markets.map((m) => {
    const rs = by.get(m.id) ?? [];
    const n = rs.length;
    const bm = n === 0 ? 0 : rs.reduce((s, r) => s + (r.pMarket - m.outcome) ** 2, 0) / n;
    const bo = n === 0 ? 0 : rs.reduce((s, r) => s + (r.m2 - m.outcome) ** 2, 0) / n;
    const last = rs[n - 1];
    return {
      id: m.id,
      question: m.question,
      yes: m.outcome === 1,
      rows: n,
      brierMarket: bm,
      brierOurs: bo,
      delta: bo - bm,
      lastMarket: last?.pMarket ?? 0,
      lastOurs: last?.m2 ?? 0,
    };
  });
  return {
    markets: out,
    rows: rows.length,
    better: out.filter((o) => o.delta < -RECORD_EPS).length,
    worse: out.filter((o) => o.delta > RECORD_EPS).length,
    yes: out.filter((o) => o.yes).length,
    reliability: { market: bins(rows, 'pMarket'), ours: bins(rows, 'm2') },
  };
}

// ── asserts ────────────────────────────────────────────────────────────────

export interface AssertResult {
  label: string;
  pass: boolean;
  /** How many things were checked. */
  count: number;
}

export interface AssertInput {
  hours: readonly ReplayHour[];
  /** ISO time of hour 0. */
  replayStart: string | undefined;
  playhead: number;
  /** The lit flag the board shows for the lead question at each replay hour. */
  litShown: (hour: number) => boolean;
  /** Hours of the notes currently listed in the margin. */
  shownNoteHours: readonly number[];
  /** Per parent node: how many input nodes it lists and how many are distinct. */
  inputs: ReadonlyArray<{ listed: number; distinct: number }>;
  /** Per weight-0 source cell on screen: is it dimmed (or the framed cell)? */
  zeroWeightDimmed: readonly boolean[];
  rows: readonly WalkForwardRow[] | undefined;
  models: readonly ModelEntry[] | undefined;
  /** Every text the board shows. */
  texts: readonly string[];
}

/** Words that would turn a reading into advice. */
export const ADVICE = /\b(buy|sell|long|short|bet|trade|wager|profit)\b/i;

/** The asserts the page computes at every playhead change. */
export function computeAsserts(a: AssertInput): AssertResult[] {
  const out: AssertResult[] = [];
  if (a.hours.length > 0 && a.replayStart !== undefined) {
    const end = hourIx(a.hours, a.playhead);
    const t0 = Date.parse(a.replayStart);
    let fit = true;
    let lit = true;
    for (let h = 0; h <= end; h++) {
      const row = a.hours[h];
      if (row === undefined) continue;
      if (Date.parse(row.fit_at) > t0 + h * 3_600_000) fit = false;
      if (a.litShown(h) !== isLit(row)) lit = false;
    }
    out.push({ label: 'Fit before each hour', pass: fit, count: end + 1 });
    out.push({ label: 'Lit only at gap ≥ 5', pass: lit, count: end + 1 });
  }
  out.push({
    label: 'No note past playhead',
    pass: a.shownNoteHours.every((p) => p <= a.playhead),
    count: a.shownNoteHours.length,
  });
  out.push({
    label: 'Inputs counted once',
    pass: a.inputs.every((x) => x.listed === x.distinct),
    count: a.inputs.length,
  });
  out.push({
    label: 'Weight 0 is dimmed',
    pass: a.zeroWeightDimmed.every(Boolean),
    count: a.zeroWeightDimmed.length,
  });
  if (a.rows !== undefined && a.models !== undefined && a.rows.length > 0) {
    // Every model on the leaderboard is recomputed from the rows.
    const column = {
      M0: 'pMarket',
      M1: 'm1',
      M2T: 'm2t',
      M2W: 'm2w',
      M2: 'm2',
    } as const;
    const rows = a.rows;
    const pass =
      a.models.length === Object.keys(column).length &&
      a.models.every((m) => recomputeBrier(rows, column[m.key]).toFixed(4) === m.brier.toFixed(4));
    out.push({ label: 'Brier recomputed from rows', pass, count: a.rows.length });
  }
  out.push({
    label: 'No trading advice',
    pass: a.texts.every((t) => !ADVICE.test(t)),
    count: a.texts.length,
  });
  return out;
}

// ── footer ─────────────────────────────────────────────────────────────────

export interface FooterPart {
  label: string;
  value: string;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Feb 22" from an ISO time, in UTC. */
export function monthDay(iso: string): string {
  const d = new Date(iso);
  return `${MONTHS[d.getUTCMonth()] ?? ''} ${d.getUTCDate().toString()}`;
}

/**
 * Footer groups: each is a list of label / value pairs. The label is shown
 * before its value. All values come from board-data.json.
 */
export function footerGroups(
  provenance: Provenance | undefined,
  row: ReplayHour | undefined,
): FooterPart[][] {
  if (provenance === undefined) return [];
  const groups: FooterPart[][] = [
    [{ label: 'Prereg', value: provenance.preregSha256.slice(0, 12) }],
    [{ label: 'Inputs', value: provenance.inputHash.slice(0, 12) }],
  ];
  if (row !== undefined) {
    groups.push([
      { label: 'Model', value: row.model },
      { label: 'fit', value: monthDay(row.fit_at) },
    ]);
  }
  groups.push([
    {
      label: 'Walk-forward',
      value: `${provenance.nRowsScored.toString()} rows · ${provenance.nMarketsScored.toString()} markets`,
    },
  ]);
  return groups;
}
