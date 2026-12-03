import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { landingFigures } from '../skeleton/src/landing/figures.ts';

const BOARD_DATA = join(
  dirname(fileURLToPath(import.meta.url)),
  '../fixtures/omens/board-data.json',
);

/**
 * Writes the verdict sentence into the page's title and meta descriptions at
 * build time, so a crawler or a link preview sees it without running a script.
 * The sentence is read from board-data.json; index.html only holds {{verdict}}.
 */
export function verdictMeta(): Plugin {
  return {
    name: 'omens-verdict-meta',
    transformIndexHtml: {
      order: 'pre',
      handler(html: string): string {
        const { sentence } = landingFigures(
          JSON.parse(readFileSync(BOARD_DATA, 'utf8')) as unknown,
        ).verdict;
        return html.replaceAll(
          '{{verdict}}',
          sentence.replaceAll('&', '&amp;').replaceAll('"', '&quot;'),
        );
      },
    },
  };
}
