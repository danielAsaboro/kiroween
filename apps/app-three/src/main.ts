import {
  attachOnboarding,
  glossary,
  monthExamples,
  monthSteps,
  mountMonth,
  parseMonth,
} from '@kiroween/skeleton';
import type { MonthBoard } from '@kiroween/skeleton';
import monthData from '../../../fixtures/omens/month.json';

/** Mount the "This month" board into `root`. */
export function mountAppThree(root: HTMLElement, data: unknown = monthData): MonthBoard {
  return mountMonth(root, parseMonth(data));
}

/** The tour, the "Try this" panel and the underlined terms of the This month board. */
export function guideAppThree(
  root: HTMLElement,
  board: MonthBoard,
  raw: unknown = monthData,
): void {
  const data = parseMonth(raw);
  attachOnboarding({
    board: 'month',
    root,
    steps: () => monthSteps({ root, data, board }),
    examples: () => monthExamples({ root, data, board }),
  });
  glossary(root);
}

const root = document.getElementById('app');
if (root !== null) guideAppThree(root, mountAppThree(root));
