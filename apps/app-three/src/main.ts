import {
  attachOnboarding,
  glossary,
  monthExamples,
  monthSteps,
  mountMonth,
  parseMonth,
  parseTrending,
} from '@kiroween/skeleton';
import type { MonthBoard } from '@kiroween/skeleton';
import monthData from '../../../fixtures/omens/month.json';
import trendingData from '../../../fixtures/omens/trending.json';

/** Mount the "This month" board into `root`. */
export function mountAppThree(
  root: HTMLElement,
  data: unknown = monthData,
  trending: unknown = null,
): MonthBoard {
  return mountMonth(root, parseMonth(data), trending === null ? null : parseTrending(trending));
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
// The page shows the stories found by rule under the hand-checked ones.
if (root !== null) guideAppThree(root, mountAppThree(root, monthData, trendingData));
