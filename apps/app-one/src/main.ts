import { mountBoard, parseBoardData } from '@kiroween/skeleton';
import type { BoardUI } from '@kiroween/skeleton';
import boardData from '../../../fixtures/omens/board-data.json';
import {
  deltasAppOne,
  hydrateAppOne,
  notesAppOne,
  recordsAppOne,
  seriesAppOne,
  signaturesAppOne,
} from './hydrate.js';
import { buildAppOneTree } from './seed.js';

/** Mount the Geopolitics board (US strikes Iran) into `root`. */
export function mountAppOne(root: HTMLElement): BoardUI {
  const data = parseBoardData(boardData);
  return mountBoard({
    root,
    title: 'Omens · Geopolitics',
    tree: buildAppOneTree(data.replay?.question),
    notes: notesAppOne(data),
    leadId: 'iran',
    valOf: hydrateAppOne(data),
    ...(data.replay?.hours[0] !== undefined ? { replayStart: data.replay.hours[0].hour } : {}),
    seriesOf: seriesAppOne(data),
    recordOf: recordsAppOne(data),
    data,
    deltaOf: deltasAppOne(data),
    sigOf: signaturesAppOne(data),
    walletsId: 'iran.wallets.poly',
  });
}

const root = document.getElementById('app');
if (root !== null) mountAppOne(root);
