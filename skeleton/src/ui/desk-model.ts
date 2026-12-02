/** Tree logic for the desk. Pure. */
import type { BoardNode } from './types.js';

export function findNode(tree: BoardNode, id: string): BoardNode | undefined {
  if (tree.id === id) return tree;
  for (const c of tree.children ?? []) {
    const f = findNode(c, id);
    if (f !== undefined) return f;
  }
  return undefined;
}

/** Nodes from the root down to `id`, or [] when absent. */
export function pathTo(tree: BoardNode, id: string): BoardNode[] {
  if (tree.id === id) return [tree];
  for (const c of tree.children ?? []) {
    const p = pathTo(c, id);
    if (p.length > 0) return [tree, ...p];
  }
  return [];
}

export function leaves(node: BoardNode, kind: BoardNode['kind'] = 'node'): BoardNode[] {
  const out: BoardNode[] = [];
  (function walk(n: BoardNode): void {
    if (n.kind === kind) out.push(n);
    for (const c of n.children ?? []) walk(c);
  })(node);
  return out;
}

function firstQuestion(n: BoardNode): BoardNode | undefined {
  if (n.kind === 'question') return n;
  for (const c of n.children ?? []) {
    const q = firstQuestion(c);
    if (q !== undefined) return q;
  }
  return undefined;
}

/**
 * The question every panel follows: the framed question, the question above
 * the framed source or node, or the lead question when a section or the
 * front page is framed.
 */
export function frameQuestion(tree: BoardNode, frameId: string, leadId: string): BoardNode {
  const above = pathTo(tree, frameId)
    .reverse()
    .find((n) => n.kind === 'question');
  if (above !== undefined) return above;
  const lead = findNode(tree, leadId);
  if (lead !== undefined) return lead;
  return firstQuestion(tree) ?? tree;
}

/** True when `nodeId` is `ancestorId` or lies under it. */
export function isUnder(tree: BoardNode, ancestorId: string, nodeId: string): boolean {
  return pathTo(tree, nodeId).some((n) => n.id === ancestorId);
}

/**
 * Replay hour under a pointer on the event chart. `x` is relative to the
 * canvas, `left` and `width` describe the plot area. Clamped to 0..lasth.
 */
export function hourAtX(
  x: number,
  left: number,
  width: number,
  settled: number,
  lasth: number,
): number {
  if (width <= 0) return 0;
  return Math.max(0, Math.min(lasth, Math.round(((x - left) / width) * settled)));
}
