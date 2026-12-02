import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseBoardData } from './parse.js';
import type { BoardData } from './types.js';

const DEFAULT_PATH = fileURLToPath(
  new URL('../../../fixtures/omens/board-data.json', import.meta.url),
);

/**
 * Load and validate fixtures/omens/board-data.json (Node only).
 * Pass an explicit file path to override the default (useful in tests).
 * Throws `Error('board-data invalid: ...')` on any structural problem.
 */
export function loadBoardData(path?: string): BoardData {
  const filePath = path ?? DEFAULT_PATH;
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(filePath, 'utf8')) as unknown;
  } catch (e) {
    throw new Error(`board-data invalid: could not read file: ${String(e)}`, { cause: e });
  }
  return parseBoardData(raw);
}
