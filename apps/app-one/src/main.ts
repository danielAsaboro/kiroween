import { mountBoard, parseBoardData } from '@kiroween/skeleton';
import type { BoardUI } from '@kiroween/skeleton';
import boardData from '../../../fixtures/omens/board-data.json';
import { hydrateAppOne, notesAppOne } from './hydrate.js';
import { buildAppOneTree } from './seed.js';

/** Mount the Geopolitics board (US strikes Iran) into `root`. */
export function mountAppOne(root: HTMLElement): BoardUI {
  const data = parseBoardData(boardData);
  return mountBoard({
    root,
    title: 'Omens · Geopolitics',
    tree: buildAppOneTree(),
    notes: notesAppOne(data),
    leadId: 'iran',
    valOf: hydrateAppOne(data),
    replay: true,
  });
}

const root = document.getElementById('app');
if (root !== null) mountAppOne(root);
