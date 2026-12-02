// Tell adapters. Add a tell: write skeleton/src/tells/<name>.ts exporting `adapter`,
// then list it here so the board and the grader see it.
import { adapter as freshWallets } from './fresh-wallets.js';
import { adapter as pizza } from './pizza.js';
import { adapter as tankers } from './tankers.js';
import type { TellAdapter } from './types.js';

export const TELLS: Record<string, TellAdapter> = {
  'fresh-wallets': freshWallets,
  tankers,
  pizza,
};

export type { TellAdapter, TellState } from './types.js';
export { normaliseUsd, slugify } from './fresh-wallets.js';
export { normaliseT } from './tankers.js';
