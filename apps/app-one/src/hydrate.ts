import {
  formatInstant,
  hourIx,
  isLit,
  fireLines,
  leadSignature,
  sixHourChanges,
  tankerLine,
  tankerSignature,
  walletLine,
  tankersFired,
  walletSignature,
} from '@kiroween/skeleton';
import type { Change, Delta } from '@kiroween/skeleton';
import { DELTA_VS, epitaph } from '@kiroween/skeleton';
import { TELLS } from '@kiroween/skeleton';
import type {
  BoardData,
  NoteEntry,
  ReplayHour,
  StripMark,
  StripSeries,
  TellRecord,
  ValOf,
} from '@kiroween/skeleton';

const REPLAY_START = '2026-02-20T00:00:00Z'; // fallback when the file has no replay

const pct = (x: number): string => `${(x * 100).toFixed(1)}%`;
const points = (x: number): string => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(1)} pts`;
const usd = (x: number): string =>
  x >= 1000 ? `$${Math.round(x / 1000).toString()}k` : `$${x.toString()}`;
const VERDICT_LABEL: Record<TellRecord['verdict'], string> = {
  killed: 'Killed',
  pending: 'Pending',
  collecting: 'Collecting',
  graded: 'Graded',
};
/** "2.9 sd above normal": a tanker reading in words (T is in standard deviations from the 8-week norm). */
export function fmtSd(t: number | null): string {
  if (t === null) return '—';
  const v = Math.abs(t).toFixed(1);
  return t >= 0 ? `${v} sd above normal` : `${v} sd below normal`;
}

const NONE = { gap: 'Ungraded', tells: '—', market: '—', lit: false };

/** Tell key in board-data.json for each source id on the tree. */
const TELL_OF: Record<string, string> = {
  'iran.wallets': 'fresh-wallets',
  'iran.tankers': 'tankers',
  'iran.pizza': 'pizza',
};

function hourAt(data: BoardData, playhead: number): ReplayHour | undefined {
  const hours = data.replay?.hours ?? [];
  return hours[Math.max(0, Math.min(hours.length - 1, playhead))];
}

/** The fire line quoted in the rule text ("fired at >= $10k"), or a dash. */
function walletLineLabel(rule: string | undefined): string {
  const line = walletLine(rule);
  return line === undefined ? '—' : usd(line);
}

/**
 * valOf over board-data.json. Every number shown comes from the file.
 * The lead question reads the replay hour at the playhead; sources and their
 * nodes show the tell's verdict. Questions with no graded data show Ungraded.
 */
export function hydrateAppOne(data: BoardData): ValOf {
  return (id, playhead) => {
    if (id === 'iran') {
      const h = hourAt(data, playhead);
      if (h === undefined) return NONE;
      return {
        gap: points(h.gap),
        tells: pct(h.fused),
        market: pct(h.market),
        lit: isLit(h),
      };
    }
    const sourceId = id.split('.').slice(0, 2).join('.');
    // A source cell repeats nothing: only the tell's own cell carries its verdict.
    const isNode = id.split('.').length > 2;
    const tellKey = TELL_OF[sourceId];
    const tell = tellKey === undefined ? undefined : data.tells[tellKey];
    if (tell === undefined) return NONE;
    const h = hourAt(data, playhead);
    const live = tell.verdict !== 'killed';
    if (tellKey === 'fresh-wallets') {
      return {
        gap: isNode ? '' : VERDICT_LABEL[tell.verdict],
        tells: h === undefined ? '—' : `${usd(h.fresh_wallet_usd_72h)} from new wallets, 72 h`,
        short: h === undefined ? '—' : `${usd(h.fresh_wallet_usd_72h)}, 72 h`,
        market: walletLineLabel(tell.rule),
        lit: live && h?.wallet_fired === true,
      };
    }
    if (tellKey === 'tankers') {
      const line = tankerLine(tell.rule);
      return {
        gap: isNode ? '' : VERDICT_LABEL[tell.verdict],
        tells: h === undefined ? '—' : fmtSd(h.tanker_T),
        market: line === undefined ? '—' : `${line.toString()} sd`,
        lit: live && h !== undefined && tankersFired(h, line),
      };
    }
    return { gap: isNode ? '' : VERDICT_LABEL[tell.verdict], tells: '—', market: '—', lit: false };
  };
}

/** The epitaph on a Killed tell's cells, built from that tell's own record in board-data.json. */
export function epitaphsAppOne(data: BoardData): (id: string) => string | null {
  return (id) => {
    // Only the tell's own cell carries its epitaph; its source cell says what the source is.
    if (id.split('.').length > 2) return null;
    const tell = TELL_OF[id.split('.').slice(0, 2).join('.')];
    const record = tell === undefined ? undefined : data.tells[tell];
    return tell === undefined || record === undefined ? null : epitaph({ tell, ...record });
  };
}

/** A graded tell's counts on its cells, from its record in board-data.json. */
export function countsAppOne(
  data: BoardData,
): (id: string) => { tell: string; hits: number; falseAlarms: number; misses: number } | null {
  return (id) => {
    if (id.split('.').length > 2) return null;
    const tell = TELL_OF[id.split('.').slice(0, 2).join('.')];
    const t = tell === undefined ? undefined : data.tells[tell];
    if (tell === undefined || t === undefined || data.walkForward.fireLines?.[tell] === undefined)
      return null;
    if (t.hits === undefined || t.falseAlarms === undefined || t.misses === undefined) return null;
    return { tell, hits: t.hits, falseAlarms: t.falseAlarms, misses: t.misses };
  };
}

/** What a source cell says: the source and what is taken from it, from the tell's own definition. */
export function sourceLinesAppOne(): (id: string) => string | null {
  return (id) => {
    if (id.split('.').length <= 2) return null;
    const tell = TELL_OF[id.split('.').slice(0, 2).join('.')];
    return tell === undefined ? null : (TELLS[tell]?.sourceLine ?? null);
  };
}

/** Margin notes from board-data.json, placed on the replay hour they were first seen. */
export function notesAppOne(data: BoardData): NoteEntry[] {
  const t0 = Date.parse(data.replay?.hours[0]?.hour ?? REPLAY_START);
  return (data.notes ?? []).map((n) => ({
    p: Math.max(0, Math.floor((Date.parse(n.at) - t0) / 3_600_000)),
    nodeId: n.node,
    text: `${n.text} (${n.source})`,
    ...(n.kind === 'press' ? { pressTime: formatInstant(n.at) } : {}),
  }));
}

/** Numeric fire line in USD from a rule such as "fired at >= $10k". */
function fireLineUsd(rule: string | undefined): number | undefined {
  const m = rule === undefined ? null : /fired at >= \$([\d.,]+)(k?)/i.exec(rule);
  if (m?.[1] === undefined) return undefined;
  return Number(m[1].replace(/,/g, '')) * (m[2] === '' ? 1 : 1000);
}

/**
 * The two moments marked on the lead market line: the pre-strike low and the strike.
 * Both come from the replay in board-data.json: the low is the first hour at the
 * lowest market price before the settle, the strike is the settle timestamp.
 */
export function leadMarks(data: BoardData): StripMark[] {
  const hours = data.replay?.hours ?? [];
  const settled = data.replay?.settled;
  const first = hours[0];
  if (settled === undefined || first === undefined) return [];
  const t0 = Date.parse(first.hour);
  const strikeAt = Date.parse(settled.at);
  let low: ReplayHour | undefined;
  for (const h of hours) {
    if (Date.parse(h.hour) >= strikeAt) break;
    if (low === undefined || h.market < low.market) low = h;
  }
  const marks: StripMark[] = [];
  if (low !== undefined) {
    marks.push({
      p: (Date.parse(low.hour) - t0) / 3_600_000,
      label: `${(low.market * 100).toFixed(1)}¢ ${formatInstant(low.hour)}`,
      on: 'market',
    });
  }
  marks.push({ p: (strikeAt - t0) / 3_600_000, label: `Strike ${formatInstant(settled.at)}` });
  return marks;
}

/** Strip-chart history for a node, straight from the replay in board-data.json. */
export function seriesAppOne(data: BoardData): (id: string) => StripSeries | undefined {
  const hours = data.replay?.hours ?? [];
  const lead: StripSeries = {
    tells: hours.map((h) => h.fused),
    market: hours.map((h) => h.market),
    marks: leadMarks(data),
  };
  const line = fireLineUsd(data.tells['fresh-wallets']?.rule);
  const log = (usd: number): number => Math.log10(1 + usd) / 6;
  const wallets: StripSeries | undefined =
    line === undefined
      ? undefined
      : {
          tells: hours.map((h) => log(h.fresh_wallet_usd_72h)),
          market: hours.map(() => log(line)),
          yMax: 1,
        };
  // Tankers: the adapter's own readings, scaled so its fire line sits at 0.5.
  const tankerReadings = TELLS['tankers']?.readings(data) ?? [];
  const tankers: StripSeries | undefined =
    tankerReadings.length === 0
      ? undefined
      : {
          tells: tankerReadings.map((r) => r.value),
          market: tankerReadings.map((r) => r.line),
          yMax: 1,
        };
  return (id) => {
    if (id === 'iran') return lead;
    if (id === 'iran.wallets' || id === 'iran.wallets.poly') return wallets;
    if (id === 'iran.tankers' || id === 'iran.tankers.adsb') return tankers;
    return undefined;
  };
}

const fix3 = (x: number): string => x.toFixed(3);
const signed3 = (x: number): string => `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(3)}`;

/** Record line for a full-tier cell. Every figure comes from board-data.json. */
export function recordsAppOne(data: BoardData): (id: string) => string {
  const inUse = data.models?.find((m) => m.inUse === true);
  const market = data.models?.find((m) => m.key === 'M0');
  return (id) => {
    if (id === 'iran') {
      if (inUse === undefined || market === undefined) return '';
      const n = data.walkForward.markets.length.toString();
      // Lower Brier is better; the one that scored lower is named first.
      if (inUse.brier < market.brier) {
        return `On ${n} settled markets the board was closer (Brier ${fix3(inUse.brier)} vs ${fix3(market.brier)}, lower is better).`;
      }
      if (inUse.brier > market.brier) {
        return `On ${n} settled markets the market alone was closer (Brier ${fix3(market.brier)} vs ${fix3(inUse.brier)}, lower is better).`;
      }
      return `On ${n} settled markets the board and the market scored the same (Brier ${fix3(market.brier)}, lower is better).`;
    }
    const tell = data.tells[TELL_OF[id.split('.').slice(0, 2).join('.')] ?? ''];
    if (tell === undefined) return '';
    const verdict = VERDICT_LABEL[tell.verdict];
    if (tell.verdict === 'killed') {
      // Every graded tell was scored on the same rows over the same settled markets.
      const rows = data.provenance?.nRowsScored ?? data.walkForward.rows.length;
      const markets = data.provenance?.nMarketsScored ?? data.walkForward.markets.length;
      const d = tell.deltaBrier?.[0];
      return `${verdict} · adds no skill at 1 week${d === undefined ? '' : ` (ΔBrier ${signed3(d)} ${DELTA_VS})`} · ${rows.toString()} rows · ${markets.toString()} markets`;
    }
    return `${verdict} · ${tell.rule ?? tell.why ?? 'no history to grade'}`;
  };
}

const asDelta = (c: Change): Delta | undefined =>
  c.direction === 0 ? undefined : { direction: c.direction, display: c.text };

/** Six-hour change beside the lead's Tells and Market, and beside the wallet reading. */
export function deltasAppOne(data: BoardData): (id: string, p: number) => { a?: Delta; b?: Delta } {
  const hours = data.replay?.hours ?? [];
  return (id, p) => {
    const ch = sixHourChanges(hours, p);
    if (id === 'iran') {
      const a = asDelta(ch.tells);
      const b = asDelta(ch.market);
      return { ...(a !== undefined ? { a } : {}), ...(b !== undefined ? { b } : {}) };
    }
    if (id === 'iran.wallets' || id === 'iran.wallets.poly') {
      const a = asDelta(ch.wallets);
      return a !== undefined ? { a } : {};
    }
    if (id === 'iran.tankers' || id === 'iran.tankers.adsb') {
      const a = asDelta(ch.tankers);
      return a !== undefined ? { a } : {};
    }
    return {};
  };
}

/** Flash signature: a whole point, a fire or a 25 % wallet step. '' means the cell never flashes. */
export function signaturesAppOne(data: BoardData): (id: string, p: number) => string {
  const hours = data.replay?.hours ?? [];
  return (id, p) => {
    const h = hours[hourIx(hours, p)];
    if (h === undefined) return '';
    const lines = fireLines(data.tells);
    if (id === 'iran') return leadSignature(h, lines.wallets);
    if (id === 'iran.wallets' || id === 'iran.wallets.poly')
      return walletSignature(h, lines.wallets);
    if (id === 'iran.tankers' || id === 'iran.tankers.adsb')
      return tankerSignature(h, lines.tankers);
    return '';
  };
}
