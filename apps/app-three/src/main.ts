import { mountMonth, parseMonth } from '@kiroween/skeleton';
import type { MonthBoard } from '@kiroween/skeleton';
import monthData from '../../../fixtures/omens/month.json';

/** Mount the "This month" board into `root`. */
export function mountAppThree(root: HTMLElement, data: unknown = monthData): MonthBoard {
  return mountMonth(root, parseMonth(data));
}

const root = document.getElementById('app');
if (root !== null) mountAppThree(root);
