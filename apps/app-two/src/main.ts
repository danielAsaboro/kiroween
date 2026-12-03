import { mountBoard } from '@kiroween/skeleton';
import type { BoardUI } from '@kiroween/skeleton';
import { hydrateAppTwo } from './hydrate.js';
import { buildAppTwoTree } from './seed.js';
import { UNGRADED_NOTE, waitingOf } from './status.js';

export { UNGRADED_NOTE } from './status.js';

/** Mount the Layoffs board (Microsoft, Meta) into `root`. */
export function mountAppTwo(root: HTMLElement): BoardUI {
  const tree = buildAppTwoTree();
  return mountBoard({
    root,
    title: 'Omens · Layoffs',
    tree,
    waitingOf: waitingOf(tree),
    notes: [],
    leadId: 'msft',
    valOf: hydrateAppTwo(),
    ungradedNote: UNGRADED_NOTE,
  });
}

const root = document.getElementById('app');
if (root !== null) mountAppTwo(root);
