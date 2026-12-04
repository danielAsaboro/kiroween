import type { BoardNode } from '@kiroween/skeleton';

/**
 * Where the Layoffs board stands. board-data.json holds no layoff data, so the
 * counts live here, in one place: about 12 layoff markets have settled, below
 * the preregistered floor of 30 needed to grade a tell (hackathon/preregistration.md,
 * "Layoffs has about 12 settled markets, below the 30 floor"). The landing page
 * and the app both read this.
 */
export const LAYOFFS = { settled: 12, floor: 30 } as const;

/** "12 settled · floor 30", the line on the scorecard. */
export const UNGRADED_NOTE = `${LAYOFFS.settled.toString()} settled · floor ${LAYOFFS.floor.toString()}`;

/** The landing page's secondary link. */
export const LAYOFFS_LINK = `Second board: Layoffs, collecting (${LAYOFFS.settled.toString()} of ${LAYOFFS.floor.toString()} settled markets needed)`;

/** The distinct source names under a question, for example "WARN filings". */
export function sourceNames(q: BoardNode): string[] {
  const names = (q.children ?? []).filter((c) => c.kind === 'source').map((c) => c.name);
  return Array.from(new Set(names));
}

/** "WARN filings, EDGAR 8-K Item 2.05 and Job boards" */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1] ?? ''}`;
}

/**
 * What a question is waiting for, from its own sources: no score until its
 * tells have history and enough layoff markets have settled.
 */
export function waitingLine(q: BoardNode): string {
  const sources = sourceNames(q);
  const need = `${LAYOFFS.settled.toString()} of ${LAYOFFS.floor.toString()} settled layoff markets`;
  return sources.length === 0
    ? `Waiting for ${need} before any score.`
    : `Waiting for ${joinNames(sources)} to collect history, and for ${need}.`;
}

/** A question's waiting line by node id. */
export function waitingOf(tree: BoardNode): (id: string) => string | null {
  const lines = new Map<string, string>();
  (function walk(n: BoardNode): void {
    if (n.kind === 'question') lines.set(n.id, waitingLine(n));
    for (const c of n.children ?? []) walk(c);
  })(tree);
  return (id) => lines.get(id) ?? null;
}
