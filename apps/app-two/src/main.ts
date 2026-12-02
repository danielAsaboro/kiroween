import { mountBoard } from '@kiroween/skeleton';
import type { BoardUI } from '@kiroween/skeleton';
import { hydrateAppTwo } from './hydrate.js';
import { buildAppTwoTree } from './seed.js';

/**
 * Banner text. The count is the project's own tally of settled layoff
 * markets (README, preregistration); board-data.json holds no layoff data.
 */
export const UNGRADED_BANNER =
  'Ungraded. About 12 layoff markets have settled, under the floor of 30 needed to score a tell. ' +
  'WARN filings, EDGAR 8-K Item 2.05 and job-board openings are Collecting.';

/** Mount the Layoffs board (Microsoft, Meta) into `root`. */
export function mountAppTwo(root: HTMLElement): BoardUI {
  return mountBoard({
    root,
    title: 'Omens · Layoffs',
    tree: buildAppTwoTree(),
    notes: [],
    leadId: 'msft',
    valOf: hydrateAppTwo(),
    replay: false,
    banner: UNGRADED_BANNER,
  });
}

const root = document.getElementById('app');
if (root !== null) mountAppTwo(root);
