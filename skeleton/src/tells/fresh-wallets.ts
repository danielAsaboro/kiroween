import { FIRE_LINE } from '../grader/desk.js';
import type { BoardData, Reading } from '../grader/types.js';
import type { TellAdapter } from './types.js';

const NAME = 'fresh-wallets';

/** Log scale so $10k and $1M both sit inside 0–1. Monotone, so fire order is kept. */
export const normaliseUsd = (usd: number): number => Math.min(1, Math.log10(1 + usd) / 6);

const LINE = normaliseUsd(FIRE_LINE);

/** Lower-case, hyphenated slug of a market question. */
export function slugify(question: string): string {
  return question
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Replays the hourly 72 h fresh-wallet figure from the grader pipeline's
 * output against the $10k line. Only the aggregate USD figure is used: no
 * wallet address or other identifier ever reaches a reading.
 */
export const adapter: TellAdapter = {
  name: NAME,
  state: 'Live',
  line: LINE,
  readings(data: BoardData): Reading[] {
    const hours = data.replay?.hours ?? [];
    const market = slugify(data.replay?.question ?? '');
    const method = data.tells[NAME]?.rule ?? 'YES fills from fresh wallets, trailing 72 h';
    const first = hours[0];
    const baseline = first === undefined ? 0 : normaliseUsd(first.fresh_wallet_usd_72h);
    return hours.map((h) => {
      const value = normaliseUsd(h.fresh_wallet_usd_72h);
      return {
        tell: NAME,
        market,
        createdAt: new Date(h.hour).toISOString(),
        value,
        baseline,
        line: LINE,
        fired: value >= LINE,
        method,
        src: 'https://polymarket.com/',
        weight: 0,
      };
    });
  },
};
