/**
 * The four sources, on top of Http: Polymarket Gamma (events), the Data API
 * (fills and a wallet's first activity), the CLOB (price history) and GDELT.
 * Everything here returns raw JSON values; the pure modules read them.
 */
import {
  GDELT_BACKOFF_MS,
  GDELT_GAP_MS,
  MAX_EVENTS,
  OTHER_BACKOFF_MS,
  OTHER_GAP_MS,
  PAGE_SIZE,
  PRICE_CHUNK_DAYS,
} from './rules.js';
import type { Http, Policy } from './http.js';

const GDELT: Policy = { gapMs: GDELT_GAP_MS, backoffMs: GDELT_BACKOFF_MS };
const OTHER: Policy = { gapMs: OTHER_GAP_MS, backoffMs: OTHER_BACKOFF_MS };

const GAMMA = 'https://gamma-api.polymarket.com';
const DATA = 'https://data-api.polymarket.com';
const CLOB = 'https://clob.polymarket.com';
const DOC = 'https://api.gdeltproject.org/api/v2/doc/doc';

/** A source answered or it did not. A failure is never read as an empty answer. */
export type Got<T> = { ok: true; value: T } | { ok: false; error: string; refused?: true };

const parse = <T>(body: string): Got<T> => {
  try {
    return { ok: true, value: JSON.parse(body) as T };
  } catch {
    return { ok: false, error: 'not JSON' };
  }
};

/** GDELT answers a query it will not run with a 200 and a line of text, before it counts the request. */
export const gdeltRefused = (body: string): boolean =>
  /^\s*(the specified|your query|the query|invalid|error)/i.test(body.slice(0, 80)) &&
  !body.trimStart().startsWith('{');

const isJson = (body: string): boolean => {
  try {
    JSON.parse(body);
    return true;
  } catch {
    return false;
  }
};

export class Sources {
  /** `day` (YYYY-MM-DD) salts every answer that changes from day to day. */
  constructor(
    private readonly http: Http,
    private readonly day: string,
  ) {}

  private async json<T>(
    url: string,
    key: string,
    policy: Policy,
    salted: boolean,
    refused?: (body: string) => boolean,
  ): Promise<Got<T>> {
    const a = await this.http.get(url, {
      policy,
      key,
      ...(salted ? { salt: this.day } : {}),
      validate: isJson,
      ...(refused === undefined ? {} : { refused }),
    });
    if (!a.ok)
      return a.final === true
        ? { ok: false, error: a.error, refused: true }
        : { ok: false, error: a.error };
    return parse<T>(a.body);
  }

  /** Gamma events opened since `startMin`, biggest volume first, up to MAX_EVENTS. */
  async events(startMinIso: string, log: (s: string) => void): Promise<Got<unknown[]>> {
    const out: unknown[] = [];
    for (let offset = 0; offset < MAX_EVENTS; offset += PAGE_SIZE) {
      const url = `${GAMMA}/events?start_date_min=${encodeURIComponent(startMinIso)}&order=volume&ascending=false&limit=${PAGE_SIZE.toString()}&offset=${offset.toString()}`;
      const page = await this.json<unknown[]>(url, 'gamma', OTHER, true);
      if (!page.ok) return page;
      if (!Array.isArray(page.value)) return { ok: false, error: 'events page is not a list' };
      out.push(...page.value);
      log(`  events ${out.length.toString()}`);
      if (page.value.length < PAGE_SIZE) break;
    }
    return { ok: true, value: out };
  }

  /**
   * $500+ fills on one market, newest first, paged by cursor, stopping once a
   * page reaches back past `sinceSec`.
   */
  async fills(condition: string, minUsd: number, sinceSec: number): Promise<Got<unknown[]>> {
    const out: unknown[] = [];
    let cursor = '';
    for (let page = 0; page < 200; page++) {
      const url = `${DATA}/v2/trades?condition=${condition}&filter_type=CASH&filter_amount=${minUsd.toString()}&limit=1000${cursor === '' ? '' : `&cursor=${encodeURIComponent(cursor)}`}`;
      const got = await this.json<{
        data?: Array<{ timestamp?: number }>;
        pagination?: { has_more?: boolean; next_cursor?: string | null };
      }>(url, 'data', OTHER, true);
      if (!got.ok) return got;
      const rows = got.value.data ?? [];
      out.push(...rows);
      const oldest = rows.reduce((m, r) => Math.min(m, r.timestamp ?? Infinity), Infinity);
      const next = got.value.pagination?.next_cursor;
      if (got.value.pagination?.has_more !== true || typeof next !== 'string' || oldest < sinceSec)
        break;
      cursor = next;
    }
    return { ok: true, value: out };
  }

  /** The time of a wallet's first activity, in seconds, or null when it has none. */
  async firstActivity(wallet: string): Promise<Got<number | null>> {
    const url = `${DATA}/v2/activity?user=${wallet}&sort_direction=ASC&limit=1`;
    const got = await this.json<{ data?: Array<{ timestamp?: number }> }>(
      url,
      'data',
      OTHER,
      false,
    );
    if (!got.ok) return got;
    const t = got.value.data?.[0]?.timestamp;
    return { ok: true, value: typeof t === 'number' ? t : null };
  }

  /** Hourly price history for one token, in chunks of PRICE_CHUNK_DAYS. */
  async prices(
    token: string,
    fromSec: number,
    toSec: number,
  ): Promise<Got<Array<{ t: number; p: number }>>> {
    const out: Array<{ t: number; p: number }> = [];
    const chunk = PRICE_CHUNK_DAYS * 86_400;
    for (let a = fromSec; a < toSec; a += chunk) {
      const b = Math.min(a + chunk, toSec);
      const url = `${CLOB}/prices-history?market=${token}&startTs=${a.toString()}&endTs=${b.toString()}&fidelity=60`;
      const got = await this.json<{ history?: Array<{ t: number; p: number }> }>(
        url,
        'clob',
        OTHER,
        true,
      );
      if (!got.ok) return got;
      out.push(...(got.value.history ?? []));
    }
    const seen = new Set<number>();
    return {
      ok: true,
      value: out
        .filter((r) => (seen.has(r.t) ? false : (seen.add(r.t), true)))
        .sort((x, y) => x.t - y.t),
    };
  }

  /** GDELT DOC timeline of article counts for `query`, from `startDay` to `endDay` (YYYYMMDD). */
  timeline(query: string, startDay: string, endDay: string): Promise<Got<unknown>> {
    const url = `${DOC}?query=${encodeURIComponent(query)}&mode=timelinevolraw&format=json&startdatetime=${startDay}000000&enddatetime=${endDay}235959`;
    return this.json<unknown>(url, 'gdelt', GDELT, false, gdeltRefused);
  }

  /** The earliest articles for `query` between two days, oldest first. */
  articles(query: string, startDay: string, endDay: string): Promise<Got<unknown>> {
    const url = `${DOC}?query=${encodeURIComponent(query)}&mode=artlist&sort=dateasc&maxrecords=250&format=json&startdatetime=${startDay}000000&enddatetime=${endDay}235959`;
    return this.json<unknown>(url, 'gdelt', GDELT, false, gdeltRefused);
  }
}
