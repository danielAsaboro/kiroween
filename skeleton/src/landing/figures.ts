import { parseBoardData } from '../grader/parse.js';
import { verdictOf } from './verdict.js';
import type { Verdict } from './verdict.js';

/**
 * The verdict shown on the landing page and the share image. Every value is
 * read from board-data.json; nothing here is typed in by hand.
 */
export interface LandingFigures {
  markets: number;
  forecasts: number;
  /** Verdict word per graded tell, as shown on the board ("Killed"). */
  freshWallets: string;
  tankers: string;
  /** "−0.143" */
  skill: string;
  /** "[−0.233, −0.068]" */
  interval: string;
  /** First 12 characters of the preregistration hash. */
  prereg: string;
  /** The verdict in words: the sentence, one row per tell and the Brier line. */
  verdict: Verdict;
}

const signed3 = (v: number): string => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(3)}`;
const VERDICT = {
  killed: 'Killed',
  pending: 'Pending',
  collecting: 'Collecting',
  graded: 'Graded',
};

/** Read the landing figures out of the parsed contents of board-data.json. */
export function landingFigures(raw: unknown): LandingFigures {
  const data = parseBoardData(raw);
  const { headline, provenance } = data;
  if (headline === undefined || provenance === undefined) {
    throw new Error('board-data.json has no headline score or provenance');
  }
  const verdict = (tell: string): string => {
    const t = data.tells[tell];
    if (t === undefined) throw new Error(`board-data.json has no tell "${tell}"`);
    return VERDICT[t.verdict];
  };
  return {
    markets: provenance.nMarketsScored,
    forecasts: provenance.nRowsScored,
    freshWallets: verdict('fresh-wallets'),
    tankers: verdict('tankers'),
    skill: signed3(headline.value),
    interval: `[${signed3(headline.ci95[0])}, ${signed3(headline.ci95[1])}]`,
    prereg: provenance.preregSha256.slice(0, 12),
    verdict: verdictOf(data),
  };
}
