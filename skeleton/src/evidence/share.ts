import type { BoardData } from '../grader/types.js';
import { DELTA_VS, countsPhrase, labelOf } from '../landing/verdict.js';
import { KINDS } from './evidence.js';
import type { Kind } from './evidence.js';

const signed3 = (v: number): string => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(3)}`;

/** The plain text "Copy verdict" puts on the clipboard, or null for a tell with no verdict to share. */
export function shareText(data: BoardData, tell: string, boardUrl: string): string | null {
  const t = data.tells[tell];
  if (t === undefined || (t.verdict !== 'killed' && t.verdict !== 'graded')) return null;
  const counts = countsPhrase(t);
  if (counts === null) return null;
  const n = data.provenance?.nMarketsScored ?? data.walkForward.markets.length;
  const d = t.deltaBrier?.[0];
  const verdict =
    t.verdict === 'killed'
      ? "Adding it didn't beat the market."
      : `Adding it changed forecasts by ΔBrier ${d === undefined ? 'n/a' : signed3(d)} ${DELTA_VS}.`;
  return `${labelOf(tell)} as a strike omen: ${counts} on ${n.toString()} settled Polymarket markets. ${verdict} ${boardUrl}${hashFor({ tell })}`;
}

export type Route = { kind: 'tell'; tell: string; evidence: Kind } | { kind: 'market'; id: string };

/** The hash for a link: `#tell=tankers` (hits), `#tell=tankers&kind=miss` or `#market=508671`. */
export function hashFor(r: { tell: string; evidence?: Kind } | { market: string }): string {
  if ('market' in r) return `#market=${encodeURIComponent(r.market)}`;
  const kind = r.evidence !== undefined && r.evidence !== 'hit' ? `&kind=${r.evidence}` : '';
  return `#tell=${encodeURIComponent(r.tell)}${kind}`;
}

/** Read a location hash. Unknown tells, markets and kinds give null, so a bad link opens nothing. */
export function parseHash(hash: string, data: BoardData): Route | null {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  const tell = p.get('tell');
  if (tell !== null && data.walkForward.fireLines?.[tell] !== undefined) {
    const k = p.get('kind');
    const kind = KINDS.find((x) => x === k) ?? 'hit';
    return { kind: 'tell', tell, evidence: kind };
  }
  const id = p.get('market');
  if (id !== null && data.walkForward.markets.some((m) => m.id === id))
    return { kind: 'market', id };
  return null;
}
