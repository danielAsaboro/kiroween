import { attachOnboarding, glossary, mountBoard } from '@kiroween/skeleton';
import type { BoardUI } from '@kiroween/skeleton';
import { hydrateAppTwo } from './hydrate.js';
import { buildAppTwoTree } from './seed.js';
import { layoffsExamples, layoffsSteps } from './onboarding.js';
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

/** The tour, the "Try this" panel and the underlined terms of the Layoffs board. */
export function guideAppTwo(root: HTMLElement): void {
  const tree = buildAppTwoTree();
  attachOnboarding({
    board: 'layoffs',
    root,
    steps: () => layoffsSteps(root, tree),
    examples: () => layoffsExamples(tree),
  });
  glossary(root);
}

const root = document.getElementById('app');
if (root !== null) {
  mountAppTwo(root);
  guideAppTwo(root);
}
