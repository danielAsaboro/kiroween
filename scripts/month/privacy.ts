/**
 * Privacy, in code. The refresh holds wallet addresses and exact times only
 * while it runs and in the cache. Before it writes, `problems` walks every
 * string and number of the output and says where an address or a time finer
 * than the hour is left; any problem stops the write.
 */

/** A wallet address, or the first 40 digits of a longer hex id. */
export const ADDRESS = /0x[0-9a-fA-F]{40}/;

/** 2026-11-23T21:30:00+00:00, 2026-11-23 21:20:37.7339+00, with the minutes, seconds or fraction not zero. */
const ISO_TIME = /\d{4}-\d{2}-\d{2}[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?/g;
/** GDELT's 20261123T213000Z. */
const COMPACT_TIME = /\d{8}T(\d{2})(\d{2})(\d{2})Z/g;

/** The first time finer than the hour in `s`, or null. */
export function fineTime(s: string): string | null {
  for (const m of s.matchAll(ISO_TIME)) {
    const mm = m[2] ?? '00';
    const ss = m[3] ?? '00';
    const frac = m[4] ?? '';
    if (mm !== '00' || ss !== '00' || /[1-9]/.test(frac)) return m[0];
  }
  for (const m of s.matchAll(COMPACT_TIME)) {
    if (m[2] !== '00' || m[3] !== '00') return m[0];
  }
  return null;
}

/** A number that is a raw Unix time in seconds or milliseconds. */
const isEpoch = (n: number): boolean =>
  Number.isInteger(n) && ((n >= 1.4e9 && n <= 2.2e9) || (n >= 1.4e12 && n <= 2.2e15));

/** Where `value` still holds an address or a time finer than the hour. Empty when it is clean. */
export function problems(value: unknown, path = '$'): string[] {
  if (typeof value === 'string') {
    const out: string[] = [];
    if (ADDRESS.test(value)) out.push(`${path}: looks like an address`);
    const t = fineTime(value);
    if (t !== null) out.push(`${path}: time finer than the hour (${t})`);
    return out;
  }
  if (typeof value === 'number') return isEpoch(value) ? [`${path}: raw Unix time`] : [];
  if (Array.isArray(value)) return value.flatMap((v, i) => problems(v, `${path}[${i.toString()}]`));
  if (typeof value === 'object' && value !== null) {
    return Object.entries(value).flatMap(([k, v]) => {
      // A key is text too.
      const own = problems(k, `${path}.<key>`);
      return [...own, ...problems(v, `${path}.${k}`)];
    });
  }
  return [];
}

/** Throws with the first few problems when the output is not clean. */
export function assertClean(value: unknown): void {
  const found = problems(value);
  if (found.length > 0) {
    throw new Error(
      `refusing to write: ${found.length.toString()} privacy problem(s)\n  ${found.slice(0, 8).join('\n  ')}`,
    );
  }
}

/** W1, W2… in order of first appearance. */
export class Labels {
  private readonly map = new Map<string, string>();

  /** "W" for month.json; another letter keeps a second file's labels from colliding with them. */
  constructor(private readonly prefix = 'W') {}

  label(address: string): string {
    const have = this.map.get(address.toLowerCase());
    if (have !== undefined) return have;
    const next = `${this.prefix}${(this.map.size + 1).toString()}`;
    this.map.set(address.toLowerCase(), next);
    return next;
  }

  get size(): number {
    return this.map.size;
  }
}
