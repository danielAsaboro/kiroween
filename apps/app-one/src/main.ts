import {
  attachOnboarding,
  geopoliticsExamples,
  geopoliticsSteps,
  glossary,
  mountBoard,
  parseBoardData,
  parseTellCard,
} from '@kiroween/skeleton';
import { ForwardFeed } from '@kiroween/skeleton';
import type { BoardUI, ForwardSource } from '@kiroween/skeleton';
import boardData from '../../../fixtures/omens/board-data.json';
import {
  countsAppOne,
  deltasAppOne,
  epitaphsAppOne,
  hydrateAppOne,
  notesAppOne,
  recordsAppOne,
  seriesAppOne,
  signaturesAppOne,
  sourceLinesAppOne,
} from './hydrate.js';
import { buildAppOneTree } from './seed.js';

// Score cards written by `pnpm grade <tell>`; a new tell's card shows up here on its own.
const cardFiles = import.meta.glob<unknown>('../../../fixtures/omens/cards/*.json', {
  eager: true,
  import: 'default',
});

/** Mount the Geopolitics board (US strikes Iran) into `root`. */
export function mountAppOne(
  root: HTMLElement,
  forward: ForwardSource = new ForwardFeed(),
  now?: () => number,
  initialPlayhead?: number,
): BoardUI {
  const data = parseBoardData(boardData);
  return mountBoard({
    root,
    title: 'Omens · Geopolitics',
    tree: buildAppOneTree(data.replay?.question),
    notes: notesAppOne(data),
    leadId: 'iran',
    forward,
    ...(now !== undefined ? { now } : {}),
    ...(initialPlayhead !== undefined ? { initialPlayhead } : {}),
    valOf: hydrateAppOne(data),
    ...(data.replay?.hours[0] !== undefined ? { replayStart: data.replay.hours[0].hour } : {}),
    seriesOf: seriesAppOne(data),
    recordOf: recordsAppOne(data),
    data,
    cards: Object.values(cardFiles).map(parseTellCard),
    deltaOf: deltasAppOne(data),
    epitaphOf: epitaphsAppOne(data),
    countsOf: countsAppOne(data),
    sourceOf: sourceLinesAppOne(),
    sigOf: signaturesAppOne(data),
    walletsId: 'iran.wallets.poly',
    call: { ask: 'Will the US strike Iran' },
  });
}

/** The tour, the "Try this" panel and the underlined terms of the Geopolitics board. */
export function guideAppOne(root: HTMLElement): void {
  const deps = {
    root,
    data: parseBoardData(boardData),
    cards: Object.values(cardFiles).map(parseTellCard),
  };
  attachOnboarding({
    board: 'geopolitics',
    root,
    // The call card waits for its step, so the first thing the tour shows is the question.
    hold: { className: 'tour-hold-call', releaseAt: 'call' },
    steps: () => geopoliticsSteps(deps),
    examples: () =>
      geopoliticsExamples(deps, {
        play: () => root.querySelector<HTMLElement>('.scrub .play')?.click(),
      }),
  });
  glossary(root);
}

const root = document.getElementById('app');
if (root !== null) {
  mountAppOne(root);
  guideAppOne(root);
}
