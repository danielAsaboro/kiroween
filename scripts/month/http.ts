/**
 * A cached, throttled fetch with backoff. Every successful response is kept
 * under the cache directory, keyed by the URL (and a salt for answers that
 * change from day to day), so a rerun only fetches what is missing. Raw
 * responses, which can hold wallet addresses and names, never leave that
 * directory.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/** How often a host may be called, and how long to wait after each failed try. */
export interface Policy {
  gapMs: number;
  backoffMs: readonly number[];
}

export interface Deps {
  fetchImpl: (url: string, init?: RequestInit) => Promise<Response>;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
  cacheDir: string;
  log: (line: string) => void;
}

export type Answer =
  | { ok: true; body: string; cached: boolean }
  | { ok: false; status: number; error: string; final?: true };

export interface GetOptions {
  policy: Policy;
  /** Calls under one key share one gap, e.g. the host name. */
  key: string;
  /** Answers that change from day to day carry the day here. */
  salt?: string;
  /** A body that fails this is treated as an error (GDELT answers a throttle with a 200 and plain text). */
  validate?: (body: string) => boolean;
  /** A body that says the request itself is refused (GDELT: "The specified phrase is too short."). Waiting will not change it. */
  refused?: (body: string) => boolean;
}

export const cacheFile = (dir: string, url: string, salt = ''): string =>
  join(dir, `${createHash('sha1').update(`${salt}|${url}`).digest('hex')}.json`);

export class Http {
  private last = new Map<string, number>();

  constructor(private readonly deps: Deps) {}

  async get(url: string, o: GetOptions): Promise<Answer> {
    const { deps } = this;
    const file = cacheFile(deps.cacheDir, url, o.salt);
    try {
      const body = await readFile(file, 'utf8');
      return { ok: true, body, cached: true };
    } catch {
      // not cached yet
    }
    let failure: { status: number; error: string } = { status: 0, error: 'not tried' };
    for (let attempt = 0; attempt <= o.policy.backoffMs.length; attempt++) {
      if (attempt > 0) {
        const wait = o.policy.backoffMs[attempt - 1] as number;
        deps.log(
          `  ${failure.error}; waiting ${(wait / 1000).toString()} s (try ${(attempt + 1).toString()})`,
        );
        await deps.sleep(wait);
      }
      // One call per gap for each key.
      const since = deps.now() - (this.last.get(o.key) ?? -Infinity);
      if (since < o.policy.gapMs) await deps.sleep(o.policy.gapMs - since);
      this.last.set(o.key, deps.now());
      try {
        const res = await deps.fetchImpl(url, { headers: { accept: 'application/json' } });
        const body = await res.text();
        if (res.status === 200 && o.refused?.(body) === true) {
          return {
            ok: false,
            status: 200,
            error: `refused: ${body.trim().slice(0, 80)}`,
            final: true,
          };
        }
        if (res.status === 200 && (o.validate === undefined || o.validate(body))) {
          await mkdir(deps.cacheDir, { recursive: true });
          await writeFile(file, body);
          return { ok: true, body, cached: false };
        }
        failure = {
          status: res.status,
          error:
            res.status === 200
              ? `HTTP 200 but not the answer (${body.slice(0, 60).replace(/\s+/g, ' ')})`
              : `HTTP ${res.status.toString()}`,
        };
        // A client error other than "slow down" will not get better by waiting.
        if (res.status >= 400 && res.status < 500 && res.status !== 429)
          return { ok: false, ...failure };
      } catch (e) {
        failure = { status: 0, error: e instanceof Error ? e.message : String(e) };
      }
    }
    return { ok: false, ...failure };
  }
}
