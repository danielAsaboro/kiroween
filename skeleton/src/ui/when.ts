import { SETTLED } from './replay.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const HOUR_MS = 3_600_000;

const two = (n: number): string => String(n).padStart(2, '0');

/** "Feb 27, 06:00 UTC" for an instant. */
export function formatInstant(iso: string): string {
  const d = new Date(iso);
  const month = MONTHS[d.getUTCMonth()] ?? '';
  return `${month} ${d.getUTCDate().toString()}, ${two(d.getUTCHours())}:${two(d.getUTCMinutes())} UTC`;
}

/**
 * Label for a replay position. Hour `p` is `p` hours after `startIso`, shown
 * as a UTC date and hour ("Feb 27, 06:00 UTC"). The terminal position reads
 * "Settled". Never "Hour 50".
 */
export function formatWhen(p: number, startIso: string, settled: number = SETTLED): string {
  if (p >= settled) return 'Settled';
  return formatInstant(new Date(Date.parse(startIso) + Math.max(0, p) * HOUR_MS).toISOString());
}
