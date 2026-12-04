import type { BoardData } from '../grader/types.js';
import { DELTA_VS, countsPhrase, labelOf } from '../landing/verdict.js';
import { KINDS, readingIsShared, weekCounts } from './evidence.js';
import { leadStory } from './lead.js';
import type { Kind } from './evidence.js';

const signed3 = (v: number): string => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(3)}`;

/** The plain text "Copy verdict" puts on the clipboard, or null for a tell with no verdict to share. */
export function shareText(data: BoardData, tell: string, boardUrl: string): string | null {
  const t = data.tells[tell];
  if (t === undefined || (t.verdict !== 'killed' && t.verdict !== 'graded')) return null;
  const plain = countsPhrase(t);
  if (plain === null) return null;
  // A tell whose reading is one number per week (tankers) counts one surge once per open market:
  // say how many separate weeks the false alarms fall on.
  const weeks = readingIsShared(data, tell) ? weekCounts(data, tell).falseAlarm : undefined;
  const counts =
    weeks === undefined
      ? plain
      : plain.replace(
          /(\d+ false alarms?)/,
          `$1 (on ${weeks.toString()} separate ${weeks === 1 ? 'week' : 'weeks'})`,
        );
  const n = data.provenance?.nMarketsScored ?? data.walkForward.markets.length;
  const d = t.deltaBrier?.[0];
  const verdict =
    t.verdict === 'killed'
      ? "Adding it didn't beat the market."
      : `Adding it changed forecasts by ΔBrier ${d === undefined ? 'n/a' : signed3(d)} ${DELTA_VS}.`;
  // Did they move first? One sentence from the lead-lag evidence, when there is any to give.
  const lead = leadStory(data, tell)?.shareLine;
  const tail = lead === null || lead === undefined ? verdict : `${verdict} ${lead}`;
  return `${labelOf(tell)} as a strike omen: ${counts} on ${n.toString()} settled Polymarket markets. ${tail} ${boardUrl}${hashFor({ tell })}`;
}

export type Route =
  { kind: 'tell'; tell: string; evidence: Kind; view?: 'lead' } | { kind: 'market'; id: string };

/** The hash for a link: `#tell=tankers` (hits), `#tell=tankers&kind=miss` or `#market=508671`. */
export function hashFor(
  r: { tell: string; evidence?: Kind; view?: 'lead' } | { market: string },
): string {
  if ('market' in r) return `#market=${encodeURIComponent(r.market)}`;
  if (r.view === 'lead') return `#tell=${encodeURIComponent(r.tell)}&view=lead`;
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
    // #tell=<id>&view=lead opens "Who moves first?" when there is lead-lag evidence for the tell.
    if (p.get('view') === 'lead' && leadStory(data, tell) !== null) {
      return { kind: 'tell', tell, evidence: kind, view: 'lead' };
    }
    return { kind: 'tell', tell, evidence: kind };
  }
  const id = p.get('market');
  if (id !== null && data.walkForward.markets.some((m) => m.id === id))
    return { kind: 'market', id };
  return null;
}
