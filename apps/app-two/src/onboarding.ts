import { define, textOf } from '@kiroween/skeleton';
import type { BoardNode, Example, TourStep } from '@kiroween/skeleton';
import { LAYOFFS, joinNames, sourceNames, waitingLine } from './status.js';

/** The first layoff question on the tree: what the board is about. */
export function firstQuestion(tree: BoardNode): BoardNode | undefined {
  let found: BoardNode | undefined;
  (function walk(n: BoardNode): void {
    if (found === undefined && n.kind === 'question') found = n;
    for (const c of n.children ?? []) walk(c);
  })(tree);
  return found;
}

const settledLine = `${LAYOFFS.settled.toString()} of the ${LAYOFFS.floor.toString()} settled layoff markets a grade needs`;

/** The tour of the Layoffs board. */
export function layoffsSteps(root: HTMLElement, tree: BoardNode): TourStep[] {
  const q = firstQuestion(tree);
  const sources = q === undefined ? [] : sourceNames(q);
  return [
    {
      id: 'question',
      target: '.cell-hd--full .cell-title--q',
      title: 'A layoff question',
      text: () =>
        `${textOf(root, '.cell-hd--full .cell-title--q')}: the board will score each omen against how these layoffs turn out.`,
    },
    {
      id: 'ungraded',
      target: '.cell-hd--full .ghost-state',
      title: 'Ungraded',
      text: () => `${define('ungraded')} Here only ${settledLine} have settled.`,
    },
    {
      id: 'waiting',
      target: '.cell-waiting',
      title: 'What it is waiting for',
      text: () => (q === undefined ? textOf(root, '.cell-waiting') : waitingLine(q)),
    },
    {
      id: 'omens',
      target: '.cell--dim .cell-title--nm',
      title: 'The omens',
      text: () =>
        `${sources.length === 0 ? 'Each card' : joinNames(sources)} ${sources.length > 1 ? 'are the omens here' : 'is the omen here'}, and each is Collecting. ${define('collecting')}`,
      side: 'right',
    },
    {
      id: 'score',
      target: '.score .hl',
      title: 'How far from a grade',
      text: () =>
        `${textOf(root, '.score .hl')}: the scorecard shows how many of the ${LAYOFFS.floor.toString()} settled markets are in.`,
      side: 'left',
    },
    {
      id: 'asserts',
      target: '.asserts',
      title: 'The asserts',
      text: () =>
        `The board re-checks its own claims from the data: ${textOf(root, '.asserts .rd')} pass, including that nothing here reads as advice.`,
      side: 'right',
    },
  ];
}

/** The three examples of the Layoffs board. */
export function layoffsExamples(tree: BoardNode): Example[] {
  const q = firstQuestion(tree);
  const sources = q === undefined ? [] : sourceNames(q);
  const out: Example[] = [
    {
      id: 'why',
      question: 'Why isn’t this graded yet?',
      answer: `Only ${settledLine} have settled, and the floor is ${LAYOFFS.floor.toString()}.`,
      run: () => undefined,
      highlight: '.score .hl',
    },
  ];
  if (q !== undefined) {
    out.push({
      id: 'what-grades',
      question: 'What will grade it?',
      answer: waitingLine(q),
      run: () => undefined,
      highlight: '.cell-waiting',
    });
  }
  if (sources.length > 0) {
    out.push({
      id: 'omens',
      question: 'Which omens are being collected?',
      answer: `${joinNames(sources)}: ${sources.length.toString()} omens, all Collecting.`,
      run: () => undefined,
      highlight: '.score .srcs',
    });
  }
  return out;
}
