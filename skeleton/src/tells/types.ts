import type { BoardData, Reading } from '../grader/types.js';

/** What a tell reports about itself. Live tells emit readings; the others wait. */
export type TellState = 'Live' | 'Pending' | 'Collecting';

/**
 * A node adapter: the sole source of readings for one tell
 * (`skeleton/src/tells/<name>.ts`, exported as `adapter`).
 *
 * Adapters carry no personal data and never assign their own weight.
 */
export interface TellAdapter {
  /** Tell identifier; equals the file name. */
  name: string;
  state: TellState;
  /**
   * What the tell's data source is and what is taken from it, in one plain line,
   * for the source cell on the board ("Polymarket trades: wallet age, size and timing. No addresses.").
   */
  sourceLine?: string;
  /** Fire line in the same 0–1 units as the readings; undefined when there are none. */
  line: number | undefined;
  /** Readings for the lead market, oldest first. Empty when the tell has none yet. */
  readings: (data: BoardData) => Reading[];
}
