import { nodeInterest } from '@kiroween/skeleton';
import type { BoardNode } from '@kiroween/skeleton';

/** A tell source with one node. No tell here is graded, so sourceGraded is false. */
function source(
  questionId: string,
  key: string,
  name: string,
  nodeKey: string,
  nodeName: string,
  v: number,
): BoardNode {
  const id = `${questionId}.${key}`;
  return {
    id,
    kind: 'source',
    name,
    v: 0,
    children: [{ id: `${id}.${nodeKey}`, kind: 'node', name: nodeName, v }],
  };
}

/** Share of its normal size an ungraded question gets on the Front page. */
const UNGRADED_SHARE = 0.45;

/** Topic tree for the Geopolitics board. Interest values only size the cells. */
/** `leadQuestion` is the lead market's full text (from board-data.json). */
export function buildAppOneTree(leadQuestion?: string): BoardNode {
  const iranLeaf = nodeInterest({
    questionGraded: true,
    sourceGraded: false,
    sourceIsAiConnection: false,
    siblingCount: 3,
  });
  // A question with no data and no sources has the least to show: it shares its
  // interest three ways, so the graded question gets most of the board.
  // They are also shrunk, so they read as compact cells beside the lead.
  const bareQuestion =
    UNGRADED_SHARE *
    nodeInterest({
      questionGraded: false,
      sourceGraded: false,
      sourceIsAiConnection: false,
      siblingCount: 3,
    });
  return {
    id: 'all',
    kind: 'page',
    name: 'Front page',
    v: 0,
    children: [
      {
        id: 'geo',
        kind: 'section',
        name: 'Geopolitics',
        v: 0,
        children: [
          {
            id: 'iran',
            kind: 'question',
            name: 'US strikes Iran',
            ...(leadQuestion !== undefined ? { headline: leadQuestion } : {}),
            v: 0,
            children: [
              source('iran', 'wallets', 'Fresh wallets', 'poly', 'Polymarket', iranLeaf),
              source('iran', 'tankers', 'Tankers', 'adsb', 'adsb.lol', iranLeaf),
              source('iran', 'pizza', 'Pizza', 'pizzint', 'pizzint.watch', iranLeaf),
            ],
          },
          { id: 'hormuz', kind: 'question', name: 'Hormuz closure', v: bareQuestion },
          { id: 'taiwan', kind: 'question', name: 'China × Taiwan', v: bareQuestion },
        ],
      },
    ],
  };
}
