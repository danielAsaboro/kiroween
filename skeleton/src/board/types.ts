// Types for the board-cell component

export type Tier = 'full' | 'card' | 'chip' | 'dot' | 'tile';

export type NodeKind = 'page' | 'section' | 'question' | 'source' | 'node';

export interface Delta {
  /** +1, 0 or -1 */
  direction: 1 | 0 | -1;
  /** e.g. '▲ 2 pts' */
  display: string;
}

/** The three slot values shown in a cell. */
export interface SlotValues {
  /** 'Tells' or 'Reading' */
  labelA: string;
  valueA: string;
  /** A shorter form of valueA for a cell too narrow for it. */
  valueAShort?: string;
  deltaA?: Delta;
  /** 'Market' or 'Fire line' */
  labelB: string;
  valueB: string;
  deltaB?: Delta;
  /** 'Gap' or 'State' */
  labelC: string;
  valueC: string;
  /** true when fired or gap >= 5 points */
  lit: boolean;
  /** One plain sentence per slot, shown as a tooltip. */
  tips?: [string, string, string];
  /**
   * Coarse signature: changes only on a significant data move
   * (a whole point, a fire, a 25% wallet step) — never on camera moves.
   */
  sig: string;
}

/** A topic-tree node in renderable form. */
export interface CellNode {
  id: string;
  kind: NodeKind;
  name: string;
  /** Longer title for full and card tiers (a question's full text). Defaults to `name`. */
  headline?: string;
  /** Names of all ancestors, root first, excluding this node's own name */
  ancestorNames: string[];
  /** 0 = ungraded/killed; used for dimming */
  weight: number;
  slots: SlotValues;
  recordLine: string;
  /** The chart's key, for the lead cell: which line is which and what the shading means. */
  legend?: boolean;
  /** What a source cell is and what we take from it, in one plain line. */
  sourceLine?: string;
  /** The Keeper's caption. While it speaks it takes the place of the record line. */
  keeper?: string;
  /** A link under the Keeper's answer (opens the cases it points to). */
  keeperLink?: string;
  /** A graded tell's counts, shown as buttons when the cell is big enough. */
  counts?: { tell: string; hits: number; falseAlarms: number; misses: number };
  /** What an empty question cell is waiting for (one centred line). */
  waiting?: string;
  /** A Killed tell's epitaph, shown when the cell is big enough for it. */
  epitaph?: string;
  /** The lead question: it carries a small raven on its corner. */
  omen?: boolean;
  /** True when this cell is the focused (framed) cell */
  focused: boolean;
}

/** Screen rectangle available for a cell. */
export interface RenderOptions {
  screenW: number;
  screenH: number;
  /** Header height available (smaller than screenH under parent header strips) */
  headerH: number;
  /** Chip layout chosen by the fit check. */
  chipMode?: 'row' | 'stack' | 'name';
  /** Large-leaf treatment (full tier, big leaf cells). */
  lg?: boolean;
  /** Full tier: draw the record line. Default true. */
  record?: boolean;
  /** Draw the counts buttons (the fit check found room for them). Default false. */
  counts?: boolean;
  /** Draw the epitaph (the fit check found room for it). Default false. */
  epitaph?: boolean;
}
