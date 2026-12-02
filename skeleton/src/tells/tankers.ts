import type { TellAdapter } from './types.js';

/**
 * KC-135 / KC-46 count in a Europe + Middle East box against an 8-week
 * median (adsb.lol globe_history). No collection yet: no readings, state
 * Pending.
 */
export const adapter: TellAdapter = {
  name: 'tankers',
  state: 'Pending',
  line: undefined,
  readings: () => [],
};
