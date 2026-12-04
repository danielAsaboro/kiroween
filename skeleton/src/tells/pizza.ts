import type { TellAdapter } from './types.js';

/**
 * PizzINT live busyness. It has no point-in-time history, so there is
 * nothing to replay: no readings, state Collecting.
 */
export const adapter: TellAdapter = {
  name: 'pizza',
  sourceLine: 'pizzint.watch: no history yet.',
  state: 'Collecting',
  line: undefined,
  readings: () => [],
};
