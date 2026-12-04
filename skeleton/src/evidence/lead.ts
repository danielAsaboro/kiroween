/**
 * Who moves first? The lead-lag evidence behind a tell, in words and as bars.
 * Everything is read from board-data.json (scoreTable.leadlag_T2 for wallets,
 * scoreTable.leadlag_T1 for tankers). For wallets a positive lag means wallet
 * money at hour h against the price change at h + lag, so wallets come first.
 */
import type { BoardData, LeadLagWallets } from '../grader/types.js';

/** The link is called real when the leader's Granger p is under this ... */
export const REAL_P = 0.01;
/** ... and the other direction's is over this. */
export const OTHER_WAY_P = 0.05;
/** Correlation bands: under WEAK is weak, under MODERATE is moderate, above is strong. */
export const WEAK_BELOW = 0.3;
export const MODERATE_BELOW = 0.5;
/** Both tanker correlations under this means no lead. */
export const NO_LEAD_BELOW = 0.1;
/** A head start under this share of the forecast horizon does not change the grade. */
export const SHORT_FRACTION = 0.1;

export interface LeadBar {
  /** "−24", "+1", "Forward"... */
  label: string;
  /** The lag in hours for a lag bar. */
  lag?: number;
  r: number;
  peak?: boolean;
}

export interface LeadStory {
  tell: string;
  kind: 'lags' | 'pair';
  headline: string;
  detail: string;
  /** Ties the evidence to the verdict. */
  verdictLine: string;
  /** "about 1 h, correlation 0.10 at its peak": a phrase for other sentences. Null when there is no lead to name. */
  brief: string | null;
  /** One sentence for Copy verdict. Null when there is nothing to add. */
  shareLine: string | null;
  bars: LeadBar[];
}

const minus = (v: number): string => `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)}`;
const hoursWord = (n: number): string => `${n.toString()} ${n === 1 ? 'hour' : 'hours'}`;

/** "p < 1e-17" or "p = 0.45". */
export function formatP(p: number): string {
  if (p >= 0.01) return `p = ${p.toFixed(2)}`;
  return `p < 1e-${Math.max(1, -Math.ceil(Math.log10(p))).toString()}`;
}

/** "p<1e-17" or "p=0.45", the compact form the card line uses. */
function pCompact(p: number): string {
  return p >= 0.01
    ? `p=${p.toFixed(2)}`
    : `p<1e-${Math.max(1, -Math.ceil(Math.log10(p))).toString()}`;
}

/** A lagged correlation with an ASCII minus, as the card line writes it: "-0.06". */
const r2 = (v: number): string => v.toFixed(2);

/** Is the wallets' lead real? The leader's Granger test passes and the other direction's does not. */
function isReal(w: LeadLagWallets, walletsFirst: boolean): boolean {
  const [leaderP, otherP] = walletsFirst
    ? [w.grangerWalletToPrice, w.grangerPriceToWallet]
    : [w.grangerPriceToWallet, w.grangerWalletToPrice];
  return leaderP < REAL_P && otherP > OTHER_WAY_P;
}

/**
 * How many hours the wallets lead the price, when they do: the strongest lag is
 * positive and the Granger tests agree. Null otherwise. Computed from the lags.
 */
export function leadHours(data: BoardData, tell: string): number | null {
  const w = data.leadLag?.['fresh-wallets'];
  if (tell !== 'fresh-wallets' || w === undefined) return null;
  const peak = peakOf(w.xcorr);
  return peak !== undefined && peak.lag > 0 && isReal(w, true) ? peak.lag : null;
}

/** True when the data says the tell leads the price. */
export const hasLead = (data: BoardData, tell: string): boolean => leadHours(data, tell) !== null;

/**
 * The card's "Leads the price" line, built from the lead-lag numbers and not from
 * the tell's stored string: "about 1 h (Granger p<1e-17, reverse p=0.45)" or
 * "no (lagged corr -0.06 forward, -0.08 back, n=215)". Null when the data has none.
 */
export function leadsPriceText(data: BoardData, tell: string): string | null {
  const ll = data.leadLag;
  if (ll === undefined) return null;
  const w = ll['fresh-wallets'];
  if (tell === 'fresh-wallets' && w !== undefined) {
    const lead = leadHours(data, tell);
    if (lead !== null) {
      return `about ${lead.toString()} h (Granger ${pCompact(w.grangerWalletToPrice)}, reverse ${pCompact(w.grangerPriceToWallet)})`;
    }
    const peak = peakOf(w.xcorr);
    return `no (Granger ${pCompact(w.grangerWalletToPrice)}, reverse ${pCompact(w.grangerPriceToWallet)}${peak === undefined ? '' : `, peak correlation ${r2(peak.r)} at ${peak.lag.toString()} h`})`;
  }
  const t = ll.tankers;
  if (tell === 'tankers' && t !== undefined) {
    const none = Math.abs(t.forward) < NO_LEAD_BELOW && Math.abs(t.backward) < NO_LEAD_BELOW;
    return `${none ? 'no' : 'some'} (lagged corr ${r2(t.forward)} forward, ${r2(t.backward)} back, n=${t.n.toString()})`;
  }
  return null;
}

/** The strongest correlation away from lag 0: recomputed from the lags, never trusted from a summary field. */
export function peakOf(
  xcorr: ReadonlyArray<{ lag: number; r: number }>,
): { lag: number; r: number } | undefined {
  let best: { lag: number; r: number } | undefined;
  for (const x of xcorr) {
    if (x.lag !== 0 && (best === undefined || x.r > best.r)) best = x;
  }
  return best;
}

/** The gap between forecasts, in hours: the smallest spacing of the walk-forward dates. */
export function forecastHorizonHours(data: BoardData): number | undefined {
  const days = [...new Set(data.walkForward.rows.map((r) => r.t))]
    .map((t) => Date.parse(`${t}T00:00:00Z`))
    .sort((a, b) => a - b);
  let min: number | undefined;
  for (let i = 1; i < days.length; i++) {
    const d = ((days[i] as number) - (days[i - 1] as number)) / 3_600_000;
    if (d > 0 && (min === undefined || d < min)) min = d;
  }
  return min;
}

const horizonName = (h: number): string =>
  h === 168 ? 'weekly' : h === 24 ? 'daily' : `${(h / 24).toString()}-day`;
const aHeadStart = (lead: number): string =>
  lead === 1 ? "An hour's" : `A ${lead.toString()}-hour`;

function strength(r: number): string {
  const a = Math.abs(r);
  return a < WEAK_BELOW ? 'weak' : a < MODERATE_BELOW ? 'moderate' : 'strong';
}

function walletStory(data: BoardData, w: LeadLagWallets): LeadStory | null {
  const peak = peakOf(w.xcorr);
  if (peak === undefined) return null;
  const lead = Math.abs(peak.lag);
  const walletsFirst = peak.lag > 0;
  // "Real" asks the leader's Granger test to pass and the other direction's not to.
  const real = isReal(w, walletsFirst);
  const r = peak.r.toFixed(2);
  const link = real
    ? `The link is real${strength(peak.r) === 'weak' ? ' but' : ' and'} ${strength(peak.r)}: correlation ${r} at its peak.`
    : `The statistics do not settle whether the link is real: correlation ${r} at its peak.`;
  const headline = `${walletsFirst ? 'New-wallet money' : 'The price'} comes first, by about ${hoursWord(lead)}. ${link}`;
  const detail = `${w.markets.toString()} markets, ${w.hours.toLocaleString('en-US')} hours. Wallets → price: ${formatP(w.grangerWalletToPrice)}. Price → wallets: ${formatP(w.grangerPriceToWallet)}.`;

  const horizon = forecastHorizonHours(data);
  const verdict = data.tells['fresh-wallets']?.verdict;
  let verdictLine: string;
  if (!walletsFirst) {
    verdictLine = 'Money that follows the price gives a forecast nothing to use.';
  } else if (horizon !== undefined && lead < SHORT_FRACTION * horizon) {
    const tail =
      verdict === 'killed'
        ? "so it doesn't change the grade."
        : 'so it is not what the grade rests on.';
    verdictLine = `${aHeadStart(lead)} head start is too short for a ${horizonName(horizon)} forecast, ${tail}`;
  } else {
    verdictLine = 'The grade rests on the settled record above, not on this.';
  }
  const how = real ? strength(peak.r) : 'unclear';
  return {
    tell: 'fresh-wallets',
    kind: 'lags',
    headline,
    detail,
    verdictLine,
    brief: `about ${lead.toString()} h, correlation ${r} at its peak`,
    shareLine: walletsFirst
      ? `They move about ${lead.toString()} h before the price (${how}, r ${r}).`
      : `The price moves about ${lead.toString()} h before them (${how}, r ${r}).`,
    bars: w.xcorr.map((x) => ({
      label:
        x.lag > 0 ? `+${x.lag.toString()}` : x.lag < 0 ? `−${Math.abs(x.lag).toString()}` : '0',
      lag: x.lag,
      r: x.r,
      ...(x.lag === peak.lag ? { peak: true } : {}),
    })),
  };
}

/** The lead-lag story for a tell, or null when the data has none. */
export function leadStory(data: BoardData, tell: string): LeadStory | null {
  const ll = data.leadLag;
  if (ll === undefined) return null;
  if (tell === 'fresh-wallets' && ll['fresh-wallets'] !== undefined)
    return walletStory(data, ll['fresh-wallets']);
  if (tell === 'tankers' && ll.tankers !== undefined) {
    const t = ll.tankers;
    const none = Math.abs(t.forward) < NO_LEAD_BELOW && Math.abs(t.backward) < NO_LEAD_BELOW;
    return {
      tell,
      kind: 'pair',
      headline: none
        ? 'No lead: tanker counts and the price move together or not at all.'
        : `The data shows a link: tanker counts and the price line up at ${minus(t.forward)} forward and ${minus(t.backward)} back.`,
      detail: `n = ${t.n.toString()}. Forward: correlation ${minus(t.forward)}. Back: correlation ${minus(t.backward)}.`,
      verdictLine: none
        ? 'With no lead, the grade stands on the settled record above.'
        : 'The grade stands on the settled record above, not on this.',
      brief: none ? null : `forward ${minus(t.forward)}, back ${minus(t.backward)}`,
      shareLine: null,
      bars: [
        { label: 'Forward', r: t.forward },
        { label: 'Back', r: t.backward },
      ],
    };
  }
  return null;
}

/**
 * Who moves first, for new-wallet money and the price, in plain words and from
 * the two tests: "New-wallet money moves about an hour before the price. The
 * price doesn't move it." Null when the data has no lead-lag for the wallets.
 */
export function walletLeadPlain(data: BoardData): string | null {
  const w = data.leadLag?.['fresh-wallets'];
  if (w === undefined) return null;
  const peak = peakOf(w.xcorr);
  if (peak === undefined) return null;
  const walletsFirst = peak.lag > 0;
  if (!isReal(w, walletsFirst)) return 'The tests do not settle which one moves first.';
  const lead = Math.abs(peak.lag);
  const span = lead === 1 ? 'an hour' : hoursWord(lead);
  return walletsFirst
    ? `New-wallet money moves about ${span} before the price. The price doesn't move it.`
    : `The price moves about ${span} before new-wallet money. New-wallet money doesn't move it.`;
}
