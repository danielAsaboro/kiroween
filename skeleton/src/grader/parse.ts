import type {
  BoardData,
  FireLine,
  BoardNote,
  MarketEntry,
  ModelEntry,
  Provenance,
  ReplayData,
  TellRecord,
  WalkForwardRow,
} from './types.js';

function invalid(reason: string): never {
  throw new Error(`board-data invalid: ${reason}`);
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function validateRow(r: unknown, i: number): WalkForwardRow {
  if (!isRecord(r)) invalid(`walkForward.rows[${i.toString()}] is not an object`);
  const row = r as Record<string, unknown>;
  if (typeof row['t'] !== 'string') invalid(`rows[${i.toString()}].t must be string`);
  if (typeof row['market'] !== 'string') invalid(`rows[${i.toString()}].market must be string`);
  if (typeof row['pMarket'] !== 'number') invalid(`rows[${i.toString()}].pMarket must be number`);
  if (typeof row['m1'] !== 'number') invalid(`rows[${i.toString()}].m1 must be number`);
  if (typeof row['m2w'] !== 'number') invalid(`rows[${i.toString()}].m2w must be number`);
  if (typeof row['m2'] !== 'number') invalid(`rows[${i.toString()}].m2 must be number`);
  if (typeof row['m2t'] !== 'number') invalid(`rows[${i.toString()}].m2t must be number`);
  if (row['y'] !== 0 && row['y'] !== 1) invalid(`rows[${i.toString()}].y must be 0 or 1`);
  const tv = row['T'];
  if (tv !== undefined && tv !== null && typeof tv !== 'number')
    invalid(`rows[${i.toString()}].T must be number or null`);
  const wv = row['wUsd'];
  if (wv !== undefined && typeof wv !== 'number')
    invalid(`rows[${i.toString()}].wUsd must be number`);
  return row as unknown as WalkForwardRow;
}

function validateMarket(m: unknown, i: number): MarketEntry {
  if (!isRecord(m)) invalid(`walkForward.markets[${i.toString()}] is not an object`);
  const mkt = m as Record<string, unknown>;
  if (typeof mkt['id'] !== 'string') invalid(`markets[${i.toString()}].id must be string`);
  if (typeof mkt['question'] !== 'string')
    invalid(`markets[${i.toString()}].question must be string`);
  if (mkt['outcome'] !== 0 && mkt['outcome'] !== 1)
    invalid(`markets[${i.toString()}].outcome must be 0 or 1`);
  return mkt as unknown as MarketEntry;
}

function validateTell(name: string, t: unknown): TellRecord {
  if (!isRecord(t)) invalid(`tells.${name} is not an object`);
  const tell = t as Record<string, unknown>;
  const verdicts = ['killed', 'pending', 'collecting', 'graded'];
  if (!verdicts.includes(tell['verdict'] as string))
    invalid(`tells.${name}.verdict must be one of ${verdicts.join('|')}`);
  return tell as unknown as TellRecord;
}

/** `{ [key]: { brier } }` when the score is present, else nothing. */
function optionalScore<K extends 'M2' | 'M2T'>(
  sc: Record<string, unknown>,
  key: K,
): Partial<Record<K, { brier: number }>> {
  const v = sc[key];
  if (isRecord(v) && typeof v['brier'] === 'number') {
    return { [key]: { brier: v['brier'] } } as Record<K, { brier: number }>;
  }
  return {};
}

const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : undefined;

/** The lead-lag blocks of the score table (leadlag_T2 for wallets, leadlag_T1 for tankers), when present and whole. */
function leadLagOf(st: Record<string, unknown>): BoardData['leadLag'] {
  const out: NonNullable<BoardData['leadLag']> = {};
  const w = st['leadlag_T2'];
  if (isRecord(w) && isRecord(w['xcorr'])) {
    const xcorr = Object.entries(w['xcorr'])
      .map(([lag, r]) => ({ lag: Number(lag), r: num(r) }))
      .filter((x): x is { lag: number; r: number } => Number.isInteger(x.lag) && x.r !== undefined)
      .sort((a, b) => a.lag - b.lag);
    const m = num(w['markets']);
    const h = num(w['hours']);
    const pl = num(w['peak_lag_excl0']);
    const pc = num(w['peak_corr']);
    const g1 = num(w['granger_wallet_to_price_p']);
    const g2 = num(w['granger_price_to_wallet_p']);
    if (
      xcorr.length > 0 &&
      m !== undefined &&
      h !== undefined &&
      pl !== undefined &&
      pc !== undefined &&
      g1 !== undefined &&
      g2 !== undefined
    ) {
      out['fresh-wallets'] = {
        markets: m,
        hours: h,
        xcorr,
        peakLag: pl,
        peakCorr: pc,
        grangerWalletToPrice: g1,
        grangerPriceToWallet: g2,
      };
    }
  }
  const t = st['leadlag_T1'];
  if (isRecord(t)) {
    const n = num(t['n']);
    const f = num(t['corr_forward']);
    const b = num(t['corr_backward']);
    if (n !== undefined && f !== undefined && b !== undefined)
      out['tankers'] = { n, forward: f, backward: b };
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function fireLinesOf(v: unknown): { fireLines?: Record<string, FireLine> } {
  if (!isRecord(v)) return {};
  const out: Record<string, FireLine> = {};
  for (const [tell, line] of Object.entries(v)) {
    if (!isRecord(line)) invalid(`fireLines.${tell} is not an object`);
    const l = line as Record<string, unknown>;
    if ((l['field'] !== 'T' && l['field'] !== 'wUsd') || typeof l['atLeast'] !== 'number')
      invalid(`fireLines.${tell} needs a field (T or wUsd) and a number atLeast`);
    out[tell] = { field: l['field'] as 'T' | 'wUsd', atLeast: l['atLeast'] as number };
  }
  return { fireLines: out };
}

/**
 * Browser-safe validation of a parsed board-data.json (no node:fs).
 * Throws `Error('board-data invalid: ...')` on any structural problem.
 */
export function parseBoardData(raw: unknown): BoardData {
  if (!isRecord(raw)) invalid('root is not an object');
  const root = raw as Record<string, unknown>;

  // walkForward
  if (!isRecord(root['walkForward'])) invalid('missing walkForward');
  const wf = root['walkForward'] as Record<string, unknown>;
  if (!Array.isArray(wf['rows'])) invalid('walkForward.rows must be array');
  if (!Array.isArray(wf['markets'])) invalid('walkForward.markets must be array');
  const rows = (wf['rows'] as unknown[]).map(validateRow);
  const markets = (wf['markets'] as unknown[]).map(validateMarket);

  // scoreTable
  if (!isRecord(root['scoreTable'])) invalid('missing scoreTable');
  const st = root['scoreTable'] as Record<string, unknown>;
  if (!isRecord(st['scores'])) invalid('missing scoreTable.scores');
  const sc = st['scores'] as Record<string, unknown>;
  for (const key of ['M0', 'M1', 'M2W'] as const) {
    if (!isRecord(sc[key]) || typeof (sc[key] as Record<string, unknown>)['brier'] !== 'number')
      invalid(`scoreTable.scores.${key}.brier must be a number`);
  }

  // tells
  if (!isRecord(root['tells'])) invalid('missing tells');
  const rawTells = root['tells'] as Record<string, unknown>;
  const tells: Record<string, TellRecord> = {};
  for (const [name, val] of Object.entries(rawTells)) {
    tells[name] = validateTell(name, val);
  }

  const out: BoardData = {
    walkForward: { rows, markets, ...fireLinesOf(wf['fireLines']) },
    scoreTable: {
      scores: {
        M0: { brier: (sc['M0'] as Record<string, unknown>)['brier'] as number },
        M1: { brier: (sc['M1'] as Record<string, unknown>)['brier'] as number },
        M2W: { brier: (sc['M2W'] as Record<string, unknown>)['brier'] as number },
        ...optionalScore(sc, 'M2'),
        ...optionalScore(sc, 'M2T'),
      },
    },
    tells,
  };
  const hb = st['headline_bss_M2_vs_M0'];
  if (isRecord(hb) && typeof hb['value'] === 'number' && Array.isArray(hb['ci95'])) {
    const ci = hb['ci95'] as unknown[];
    if (typeof ci[0] === 'number' && typeof ci[1] === 'number') {
      out.headline = { value: hb['value'], ci95: [ci[0], ci[1]] };
    }
  }

  if (
    isRecord(root['replay']) &&
    Array.isArray((root['replay'] as Record<string, unknown>)['hours'])
  ) {
    out.replay = root['replay'] as unknown as ReplayData;
  }
  if (Array.isArray(root['models'])) out.models = root['models'] as ModelEntry[];
  const p = st['prereg_sha256'];
  const h = st['input_hash'];
  const nr = st['n_rows_scored'];
  const nm = st['n_markets_scored'];
  if (
    typeof p === 'string' &&
    typeof h === 'string' &&
    typeof nr === 'number' &&
    typeof nm === 'number'
  ) {
    const prov: Provenance = { preregSha256: p, inputHash: h, nRowsScored: nr, nMarketsScored: nm };
    out.provenance = prov;
  }
  const leadLag = leadLagOf(st);
  if (leadLag !== undefined) out.leadLag = leadLag;
  if (Array.isArray(root['notes'])) out.notes = root['notes'] as BoardNote[];
  return out;
}
