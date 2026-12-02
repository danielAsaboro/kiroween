import { nodeInterest } from '@kiroween/skeleton';
import type { BoardNode } from '@kiroween/skeleton';

/** Every layoff source is Collecting, so none is graded. */
const leaf = (siblingCount: number): number =>
  nodeInterest({
    questionGraded: false,
    sourceGraded: false,
    sourceIsAiConnection: false,
    siblingCount,
  });

function source(id: string, name: string, nodes: Array<[string, string]>): BoardNode {
  return {
    id,
    kind: 'source',
    name,
    v: 0,
    children: nodes.map(([key, label]) => ({
      id: `${id}.${key}`,
      kind: 'node' as const,
      name: label,
      v: leaf(nodes.length),
    })),
  };
}

/** Topic tree for the Layoffs board. */
export function buildAppTwoTree(): BoardNode {
  return {
    id: 'all',
    kind: 'page',
    name: 'Front page',
    v: 0,
    children: [
      {
        id: 'layoffs',
        kind: 'section',
        name: 'Layoffs',
        v: 0,
        children: [
          {
            id: 'msft',
            kind: 'question',
            name: 'Microsoft 2026 layoffs',
            v: 0,
            children: [
              source('msft.warn', 'WARN filings', [
                ['wa-esd', 'WA ESD'],
                ['ca-edd', 'CA EDD'],
              ]),
              source('msft.edgar', 'EDGAR 8-K Item 2.05', [['edgar', 'SEC EDGAR']]),
              source('msft.jobs', 'Job boards', [['greenhouse', 'Greenhouse, Lever, Ashby']]),
            ],
          },
          {
            id: 'meta',
            kind: 'question',
            name: 'Meta 2026 layoffs',
            v: 0,
            children: [
              source('meta.warn', 'WARN filings', [['ca-edd', 'CA EDD']]),
              source('meta.jobs', 'Job boards', [['greenhouse', 'Greenhouse, Lever, Ashby']]),
            ],
          },
        ],
      },
    ],
  };
}
