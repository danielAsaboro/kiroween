import { mountBoard } from '@kiroween/skeleton';
import type { BoardUI } from '@kiroween/skeleton';
import { hydrateAppTwo } from './hydrate.js';
import { buildAppTwoTree } from './seed.js';

/**
 * The one line the scorecard carries. The counts are the project's own tally of
 * settled layoff markets and its preregistered floor (README, preregistration);
 * board-data.json holds no layoff data.
 */
export const UNGRADED_NOTE = '12 settled · floor 30';

/** Mount the Layoffs board (Microsoft, Meta) into `root`. */
export function mountAppTwo(root: HTMLElement): BoardUI {
  return mountBoard({
    root,
    title: 'Omens · Layoffs',
    tree: buildAppTwoTree(),
    notes: [],
    leadId: 'msft',
    valOf: hydrateAppTwo(),
    ungradedNote: UNGRADED_NOTE,
  });
}

const root = document.getElementById('app');
if (root !== null) mountAppTwo(root);
