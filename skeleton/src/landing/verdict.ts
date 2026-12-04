import type { BoardData, TellRecord } from '../grader/types.js';

/**
 * The verdict, in words. The landing page, the share image, the page meta tags,
 * the epitaphs and the Keeper all take their sentences from here, and every
 * number in them is read from board-data.json (through parseBoardData).
 */

/** How each tell is named in a sentence. Names only; no figures. */
export const TELL_LABEL: Readonly<Record<string, string>> = {
  'fresh-wallets': 'Fresh wallets',
  tankers: 'Tankers',
  pizza: 'Pentagon pizza index',
};

/** The tells in the order the verdict lists them. */
export const VERDICT_ORDER = ['fresh-wallets', 'tankers', 'pizza'] as const;

/** Display name for a tell id (the id itself when it has no name). */
export const labelOf = (tell: string): string => TELL_LABEL[tell] ?? tell;

const NUMBER_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];

/** "Two" for 2; the digits past nine. */
export const numberWord = (n: number): string => NUMBER_WORDS[n] ?? n.toString();

const signed = (v: number, digits: number): string =>
  `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(digits)}`;

/** What every ΔBrier is measured against: the market with a base-rate shift (M1), not the raw market. */
export const DELTA_VS = 'vs the market with a base-rate shift';

/** ΔBrier is how much a tell added to the forecast: negative means it made forecasts worse. */
export const WORSE_BY = 0.001;

const plural = (n: number, one: string, many: string): string =>
  `${n.toString()} ${n === 1 ? one : many}`;

/** The hits, false alarms and misses of a tell, as a phrase. */
export function countsPhrase(t: {
  hits?: number | null;
  falseAlarms?: number | null;
  misses?: number | null;
}): string | null {
  if (t.hits == null || t.falseAlarms == null || t.misses == null) return null;
  return [
    plural(t.hits, 'hit', 'hits'),
    plural(t.falseAlarms, 'false alarm', 'false alarms'),
    plural(t.misses, 'miss', 'misses'),
  ].join(', ');
}

/**
 * What to say about a killed tell: the ΔBrier when it made forecasts worse by
 * at least WORSE_BY, the hits, false alarms and misses otherwise.
 */
export function killDetail(t: {
  deltaBrier?: readonly number[] | null | undefined;
  hits?: number | null;
  falseAlarms?: number | null;
  misses?: number | null;
}): { kind: 'delta' | 'counts'; text: string } | null {
  const d = t.deltaBrier?.[0];
  if (d !== undefined && d <= -WORSE_BY)
    return { kind: 'delta', text: `ΔBrier ${signed(d, 3)} ${DELTA_VS}` };
  const counts = countsPhrase(t);
  return counts === null ? null : { kind: 'counts', text: counts };
}

const STATE_WORD: Record<TellRecord['verdict'], string> = {
  killed: 'Killed',
  pending: 'Pending',
  collecting: 'Collecting',
  graded: 'Graded',
};

export interface VerdictRow {
  tell: string;
  label: string;
  /** The row in plain words, first line: "Fresh wallets: killed." */
  headline: string;
  /** The rest of it in plain words. */
  body: string;
  /** The statistics, one step behind the words. */
  stats: string;
  /** "Killed", "Collecting"... */
  state: string;
  verdict: TellRecord['verdict'];
  /** "ΔBrier −0.007 vs the market with a base-rate shift", "14 hits, 47 false alarms, 84 misses", "not graded yet". */
  detail: string;
}

export interface Verdict {
  /** Tells scored against settled markets, and how many of them were killed. */
  graded: number;
  killed: number;
  markets: number;
  /** "Two viral omens, graded against 96 settled markets. Both were ghost stories." */
  sentence: string;
  rows: VerdictRow[];
  /** "Together they made forecasts worse than the market alone." and the skill score behind it. */
  brier: { plain: string; skill: string; interval: string };
}

const isGraded = (t: TellRecord): boolean => t.verdict === 'killed' || t.verdict === 'graded';

/** "Both", "All", "None" or "3 of them", for the killed share of the graded tells. */
function allWord(killed: number, graded: number): string {
  if (killed === 0) return 'None';
  if (killed < graded) return `${killed.toString()} of them`;
  return graded === 2 ? 'Both' : 'All';
}

/** The Brier-skill sentence in plain words. It says worse or better only when the interval is clear of zero. */
export function brierPlain(
  headline: { value: number; ci95: readonly [number, number] },
  graded: number,
): string {
  const [lo, hi] = headline.ci95;
  const who = graded === 1 ? 'Adding it' : 'Together they';
  if (hi < 0) return `${who} made forecasts worse than the market alone.`;
  if (lo > 0) return `${who} made forecasts better than the market alone.`;
  return `${who} did not clearly change forecasts.`;
}

/** The skill score and its interval, as two pieces so the interval never wraps in the middle. */
export function brierStat(headline: { value: number; ci95: readonly [number, number] }): {
  skill: string;
  interval: string;
} {
  const [lo, hi] = headline.ci95;
  return {
    skill: `Brier skill ${signed(headline.value, 3)}`,
    interval: `[${signed(lo, 3)}, ${signed(hi, 3)}]`,
  };
}

/** A tell's own noun for one firing. */
const FIRING: Readonly<Record<string, string>> = { tankers: 'surge' };

/** "about 1 h (Granger…)" as "within the hour"; null when the record gives no lead time. */
function leadWithin(text: string): string | null {
  const m = /about\s+(\d+(?:\.\d+)?)\s*h/i.exec(text);
  const n = m?.[1] === undefined ? NaN : Number(m[1]);
  if (!Number.isFinite(n)) return null;
  return n <= 1 ? 'within the hour' : `within ${n.toString()} hours`;
}

const isLead = (text: string | undefined): text is string =>
  text !== undefined && !/^\s*no\b/i.test(text);

/** The plain-words headline and body of a row, from that tell's own record. */
function plainOf(id: string, t: TellRecord): { headline: string; body: string } {
  const label = labelOf(id);
  if (t.verdict !== 'killed') {
    return {
      headline: `${label}: ${isGraded(t) ? 'graded' : `still ${STATE_WORD[t.verdict].toLowerCase()}`}.`,
      body: isGraded(t) ? '' : 'Not enough settled markets to grade it yet.',
    };
  }
  const plural = label.endsWith('s');
  const d = t.deltaBrier?.[0];
  const worse = d !== undefined && d <= -WORSE_BY;
  const parts: string[] = [];
  if (isLead(t.leadsPrice)) {
    const within = leadWithin(t.leadsPrice);
    parts.push(
      `${plural ? 'They move' : 'It moves'} before the price, but the price catches up ${within ?? 'by the next forecast'}.`,
    );
    parts.push(
      worse
        ? `Adding ${plural ? 'them' : 'it'} made forecasts worse.`
        : `Adding ${plural ? 'them' : 'it'} did not improve forecasts.`,
    );
  } else if (t.hits !== undefined && t.falseAlarms !== undefined) {
    parts.push(`Fired ${(t.hits + t.falseAlarms).toString()} times, right ${t.hits.toString()}.`);
    const noun = FIRING[id] ?? 'firing';
    const A = noun === 'surge' ? 'A surge' : 'A firing';
    parts.push(
      t.pYesGivenFired !== undefined && t.baseRate !== undefined && t.pYesGivenFired < t.baseRate
        ? `${A} was more often routine than a strike.`
        : `${A} was no reliable sign of a strike.`,
    );
  }
  return { headline: `${label}: killed.`, body: parts.join(' ') };
}

/** The statistics line of a row: ΔBrier with its interval and the firings, or the counts. */
function statsOf(t: TellRecord): string {
  if (t.verdict !== 'killed') return '';
  const d = t.deltaBrier;
  if (d !== undefined && d[0] <= -WORSE_BY && t.hits !== undefined && t.falseAlarms !== undefined) {
    return `ΔBrier ${signed(d[0], 3)} [${signed(d[1], 3)}, ${signed(d[2], 3)}] ${DELTA_VS} · ${(t.hits + t.falseAlarms).toString()} firings, ${t.hits.toString()} right`;
  }
  const counts = countsPhrase(t);
  return counts === null ? '' : counts.replaceAll(', ', ' · ');
}

/** Read the verdict out of the parsed board data. */
export function verdictOf(data: BoardData): Verdict {
  const tells = VERDICT_ORDER.flatMap((id) => {
    const t = data.tells[id];
    return t === undefined ? [] : [[id, t] as const];
  });
  const graded = tells.filter(([, t]) => isGraded(t)).length;
  const killed = tells.filter(([, t]) => t.verdict === 'killed').length;
  const markets = data.provenance?.nMarketsScored ?? data.walkForward.markets.length;
  const rows = tells.map(([id, t]) => ({
    tell: id,
    label: labelOf(id),
    state: STATE_WORD[t.verdict],
    verdict: t.verdict,
    ...plainOf(id, t),
    stats: statsOf(t),
    detail:
      t.verdict === 'killed' ? (killDetail(t)?.text ?? '') : isGraded(t) ? '' : 'not graded yet',
  }));
  if (data.headline === undefined) throw new Error('board-data.json has no headline score');
  return {
    graded,
    killed,
    markets,
    sentence: `${numberWord(graded)} viral omens, graded against ${markets.toString()} settled markets. ${allWord(killed, graded)} were ghost stories.`,
    rows,
    brier: { plain: brierPlain(data.headline, graded), ...brierStat(data.headline) },
  };
}
