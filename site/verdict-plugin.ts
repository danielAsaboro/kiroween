import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { landingFigures } from '../skeleton/src/landing/figures.ts';
import { landingLink } from '../skeleton/src/month/lines.ts';
import { parseMonth } from '../skeleton/src/month/parse.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const BOARD_DATA = join(HERE, '../fixtures/omens/board-data.json');
const MONTH_DATA = join(HERE, '../fixtures/omens/month.json');

const escape = (x: string): string =>
  x.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');

/**
 * Writes the verdict sentence into the page's title and meta descriptions at
 * build time, so a crawler or a link preview sees it without running a script,
 * and names the third board's stories on its link. Both come from the data
 * files; index.html only holds {{verdict}} and {{month}}.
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
        const month = landingLink(
          parseMonth(JSON.parse(readFileSync(MONTH_DATA, 'utf8')) as unknown),
        );
        return html
          .replaceAll('{{verdict}}', escape(sentence))
          .replaceAll('{{month}}', escape(month));
      },
    },
  };
}
