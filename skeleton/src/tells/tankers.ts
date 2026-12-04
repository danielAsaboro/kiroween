import { tankerLine } from '../grader/desk.js';
import type { BoardData, Reading } from '../grader/types.js';
import { slugify } from './fresh-wallets.js';
import type { TellAdapter } from './types.js';

const NAME = 'tankers';

/** Sigmoid centred on the line, so the line is 0.5 and `value >= line` is `T >= line`. */
export const normaliseT = (t: number, line: number): number => 1 / (1 + Math.exp(-(t - line)));

/**
 * KC-135 / KC-46 aircraft in a Europe + Middle East box: the day's distinct
 * count against its 8-week median, scaled to T. Replays `tanker_T` for each
 * replay hour (hours with no extracted day are skipped) against the tell's
 * fire line. Only the aircraft count is used; no airframe or operator
 * identifier reaches a reading.
 */
export const adapter: TellAdapter = {
  name: NAME,
  sourceLine: 'adsb.lol daily ADS-B archive: KC-135 and KC-46 in a Europe and Middle East box.',
  state: 'Live',
  line: 0.5,
  readings(data: BoardData): Reading[] {
    const rule = data.tells[NAME]?.rule;
    const line = tankerLine(rule);
    if (line === undefined) {
      throw new Error('tankers: no fire line in tells.tankers.rule ("fired at T >= ...")');
    }
    const market = slugify(data.replay?.question ?? '');
    const method = rule ?? 'KC-135/KC-46 daily count vs 8-week median';
    const hours = (data.replay?.hours ?? []).filter((h) => h.tanker_T !== null);
    const first = hours[0];
    const baseline = first?.tanker_T == null ? 0 : normaliseT(first.tanker_T, line);
    return hours.map((h) => {
      const value = normaliseT(h.tanker_T ?? 0, line);
      return {
        tell: NAME,
        market,
        createdAt: new Date(h.hour).toISOString(),
        value,
        baseline,
        line: 0.5,
        fired: (h.tanker_T ?? -Infinity) >= line,
        method,
        src: 'https://adsb.lol/',
        weight: 0,
      };
    });
  },
};
