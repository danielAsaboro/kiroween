/**
 * What is lining up: for each question, the gap, the lead source and every
 * tell's verdict and n. Read from the grader and board-data.json; nothing is
 * estimated here.
 */
import { tellCard } from '../src/grader/card.js';
import { hourIx } from '../src/grader/desk.js';
import type { BoardData, TellCard } from '../src/grader/types.js';
import { TELLS } from '../src/tells/index.js';
import type { TellAdapter } from '../src/tells/types.js';

interface QuestionDef {
  id: string;
  name: string;
  board: 'app-one' | 'app-two';
  /** Tells attached to the question: an adapter name, or a plain source name. */
  tells: string[];
}

/** The questions on the two boards (the seed trees under apps, src/seed.ts). */
export const QUESTIONS: readonly QuestionDef[] = [
  {
    id: 'iran',
    name: 'US strikes Iran',
    board: 'app-one',
    tells: ['fresh-wallets', 'tankers', 'pizza'],
  },
  { id: 'hormuz', name: 'Hormuz closure', board: 'app-one', tells: ['tankers'] },
  { id: 'taiwan', name: 'China × Taiwan', board: 'app-one', tells: ['fresh-wallets'] },
  {
    id: 'msft',
    name: 'Microsoft 2026 layoffs',
    board: 'app-two',
    tells: ['WARN filings', 'EDGAR 8-K Item 2.05', 'Job boards'],
  },
  {
    id: 'meta',
    name: 'Meta 2026 layoffs',
    board: 'app-two',
    tells: ['WARN filings', 'Job boards'],
  },
];

/** The question the replay in board-data.json belongs to. */
const GRADED_ID = 'iran';

export interface TellLine {
  tell: string;
  state: string;
  verdict: TellCard['verdict'];
  /** Settled markets scored (0 when the tell has no settled history). */
  n: number;
  /** Rows of the walk-forward scored; null when n is 0. */
  rows: number | null;
  lowN: boolean;
  weight: number;
}

export interface QuestionLine {
  id: string;
  question: string;
  board: string;
  status: 'graded' | 'ungraded';
  /** Tells minus market at the hour, in points. Null when there is no replay. */
  gap: { points: number; tells: number; market: number; hour: string } | null;
  /** The tell with the most weight, or null when none carries any. */
  leadSource: { tell: string; weight: number } | null;
  leadSourceNote?: string;
  tells: TellLine[];
}

export interface LiningUp {
  /** Replay hour the gaps are read at. */
  asOf: { hour: string; index: number } | null;
  note: string;
  questions: QuestionLine[];
}

const pct1 = (x: number): number => Math.round(x * 1000) / 10;

function adapterFor(name: string): TellAdapter {
  return (
    TELLS[name] ?? {
      name,
      state: 'Collecting',
      line: undefined,
      readings: () => [],
    }
  );
}

export function whatIsLiningUp(data: BoardData, opts: { hour?: number } = {}): LiningUp {
  const hours = data.replay?.hours ?? [];
  const at = hours.length > 0 ? hourIx(hours, opts.hour ?? hours.length - 1) : -1;
  const row = hours[at];
  // Questions other than the replay's own have no settled history here.
  const ungradedData: BoardData = { ...data, tells: {} };

  const questions = QUESTIONS.map((q): QuestionLine => {
    const graded = q.id === GRADED_ID && row !== undefined;
    const source = graded ? data : ungradedData;
    const tells: TellLine[] = q.tells.map((t) => {
      // Outside the replay's own question there is nothing to replay: no readings.
      const adapter = graded ? adapterFor(t) : { ...adapterFor(t), readings: () => [] };
      const c = tellCard(adapter, source);
      return {
        tell: t,
        state: c.state,
        verdict: c.verdict,
        n: c.n,
        rows: c.rows,
        lowN: c.lowN,
        weight: c.weight,
      };
    });
    const best = tells.reduce<TellLine | undefined>(
      (a, b) => (a === undefined || b.weight > a.weight ? b : a),
      undefined,
    );
    const lead = best !== undefined && best.weight > 0 ? best : undefined;
    return {
      id: q.id,
      question: q.id === GRADED_ID ? (data.replay?.question ?? q.name) : q.name,
      board: q.board,
      status: graded ? 'graded' : 'ungraded',
      gap:
        graded && row !== undefined
          ? {
              points: pct1(row.fused - row.market),
              tells: pct1(row.fused),
              market: pct1(row.market),
              hour: row.hour,
            }
          : null,
      leadSource: lead === undefined ? null : { tell: lead.tell, weight: lead.weight },
      ...(lead === undefined
        ? { leadSourceNote: 'no tell carries weight: each is killed or ungraded' }
        : {}),
      tells,
    };
  });

  return {
    asOf: row === undefined ? null : { hour: row.hour, index: at },
    note: 'Signals and gaps from the grader. Tells at weight 0 are shown, not counted.',
    questions,
  };
}
