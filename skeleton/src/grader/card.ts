import type { TellAdapter } from '../tells/types.js';
import type { BoardData, TellCard } from './types.js';

/**
 * Build the card for one tell from its adapter and the pipeline's settled
 * counts in board-data.json.
 *
 * - No settled history (n = 0): verdict `ungraded`, weight 0.
 * - Killed under the preregistered kill rule: verdict `killed`, weight 0.
 * - Otherwise graded: weight is the shrunk weight's point estimate, never below 0.
 */
export function tellCard(adapter: TellAdapter, data: BoardData): TellCard {
  const rec = data.tells[adapter.name];
  const hits = rec?.hits ?? 0;
  const misses = rec?.misses ?? 0;
  const falseAlarms = rec?.falseAlarms ?? 0;
  const n = hits + misses + falseAlarms;
  const readings = adapter.readings(data);

  let verdict: TellCard['verdict'] = 'ungraded';
  if (n > 0) verdict = rec?.verdict === 'killed' ? 'killed' : 'graded';
  const weight = verdict === 'graded' ? Math.max(0, rec?.shrunkWeight?.[0] ?? 0) : 0;

  return {
    tell: adapter.name,
    state: adapter.state,
    verdict,
    weight,
    n,
    lowN: n < 5,
    hits,
    misses,
    falseAlarms,
    pYesGivenFired: n > 0 ? (rec?.pYesGivenFired ?? null) : null,
    baseRate: n > 0 ? (rec?.baseRate ?? null) : null,
    shrunkWeight: n > 0 ? (rec?.shrunkWeight ?? null) : null,
    deltaBrier: n > 0 ? (rec?.deltaBrier ?? null) : null,
    readings: readings.length,
    fired: readings.filter((r) => r.fired).length,
    firedRows: hits + falseAlarms,
    rows: n > 0 ? (data.provenance?.nRowsScored ?? null) : null,
    leadsPrice: n > 0 ? (rec?.leadsPrice ?? null) : null,
  };
}

const isTriple = (v: unknown): v is [number, number, number] =>
  Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === 'number');

/** Validate a parsed card file. Throws `Error('tell card invalid: ...')`. */
export function parseTellCard(raw: unknown): TellCard {
  const bad = (why: string): never => {
    throw new Error(`tell card invalid: ${why}`);
  };
  if (typeof raw !== 'object' || raw === null) return bad('not an object');
  const c = raw as Record<string, unknown>;
  for (const k of ['tell', 'state'] as const)
    if (typeof c[k] !== 'string') bad(`${k} must be string`);
  if (c['verdict'] !== 'ungraded' && c['verdict'] !== 'killed' && c['verdict'] !== 'graded') {
    bad('verdict must be ungraded|killed|graded');
  }
  for (const k of [
    'weight',
    'n',
    'hits',
    'misses',
    'falseAlarms',
    'readings',
    'fired',
    'firedRows',
  ] as const) {
    if (typeof c[k] !== 'number') bad(`${k} must be number`);
  }
  if (typeof c['lowN'] !== 'boolean') bad('lowN must be boolean');
  if (c['verdict'] !== 'graded' && c['weight'] !== 0) bad('only a graded tell may carry weight');
  for (const k of ['shrunkWeight', 'deltaBrier'] as const) {
    if (c[k] !== null && !isTriple(c[k])) bad(`${k} must be [n, n, n] or null`);
  }
  if (c['rows'] !== null && typeof c['rows'] !== 'number') bad('rows must be number or null');
  if (c['leadsPrice'] !== null && typeof c['leadsPrice'] !== 'string') {
    bad('leadsPrice must be string or null');
  }
  for (const k of ['pYesGivenFired', 'baseRate'] as const) {
    if (c[k] !== null && typeof c[k] !== 'number') bad(`${k} must be number or null`);
  }
  return c as unknown as TellCard;
}
