/**
 * GDELT DOC: spike detection and the headline check. Pure functions over the
 * JSON GDELT returns.
 */
import { SPIKE_BASELINE_DAYS, SPIKE_FACTOR, SPIKE_GAP_DAYS, SPIKE_MIN_ARTICLES } from './rules.js';

const DAY = 86_400_000;

/** "2026-11-23" for a time in milliseconds (UTC). */
export const dayKey = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
export const dayStart = (key: string): number => Date.parse(`${key}T00:00:00Z`);
export const addDays = (key: string, n: number): string => dayKey(dayStart(key) + n * DAY);
/** "20261123" for GDELT's date parameters. */
export const compact = (key: string): string => key.replaceAll('-', '');

/** GDELT writes times as 20261123T213000Z. */
export function gdeltTime(s: unknown): number | null {
  if (typeof s !== 'string') return null;
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(s);
  if (m === null) return null;
  return Date.UTC(
    Number(m[1]),
    Number(m[2]) - 1,
    Number(m[3]),
    Number(m[4]),
    Number(m[5]),
    Number(m[6]),
  );
}

/**
 * Article counts per UTC day from a `timelinevolraw` answer. Counts at a finer
 * resolution are added up into days. Null when the answer has no timeline.
 */
export function parseTimeline(json: unknown): Map<string, number> | null {
  const root = typeof json === 'object' && json !== null ? (json as Record<string, unknown>) : null;
  const timeline = root?.['timeline'];
  if (!Array.isArray(timeline)) return null;
  const series =
    timeline.find(
      (s): s is { series?: unknown; data?: unknown } =>
        typeof s === 'object' &&
        s !== null &&
        typeof (s as { series?: unknown }).series === 'string' &&
        /article/i.test((s as { series: string }).series) &&
        !/total/i.test((s as { series: string }).series),
    ) ?? timeline[0];
  const data = (series as { data?: unknown } | undefined)?.data;
  if (!Array.isArray(data)) return null;
  const out = new Map<string, number>();
  for (const row of data) {
    const r = row as { date?: unknown; value?: unknown };
    const t = gdeltTime(r.date);
    if (t === null || typeof r.value !== 'number') continue;
    const k = dayKey(t);
    out.set(k, (out.get(k) ?? 0) + r.value);
  }
  return out;
}

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1
    ? (s[mid] as number)
    : ((s[mid - 1] as number) + (s[mid] as number)) / 2;
};

export interface Spike {
  /** The UTC day, "2026-11-23". */
  day: string;
  articles: number;
  /** The median of the days before it that it was measured against. */
  baseline: number;
}

/**
 * Every day from `from` to `to` (inclusive) whose coverage reached
 * SPIKE_FACTOR times the median of the SPIKE_BASELINE_DAYS days before it, and
 * at least SPIKE_MIN_ARTICLES, with at least SPIKE_GAP_DAYS days between one
 * spike and the next. A day with no entry in the timeline counts as 0.
 */
export function findSpikes(daily: ReadonlyMap<string, number>, from: string, to: string): Spike[] {
  const out: Spike[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const articles = daily.get(day) ?? 0;
    if (articles < SPIKE_MIN_ARTICLES) continue;
    const before: number[] = [];
    for (let i = 1; i <= SPIKE_BASELINE_DAYS; i++) before.push(daily.get(addDays(day, -i)) ?? 0);
    const base = median(before);
    if (articles < SPIKE_FACTOR * base) continue;
    const last = out[out.length - 1];
    if (last !== undefined && (dayStart(day) - dayStart(last.day)) / DAY < SPIKE_GAP_DAYS) continue;
    out.push({ day, articles, baseline: base });
  }
  return out;
}

export interface Article {
  /** GDELT's first-seen time, in milliseconds. */
  seen: number;
  title: string;
  domain: string;
  url: string;
}

/** Articles from an `artlist` answer, oldest first. Null when the answer has no list. */
export function parseArticles(json: unknown): Article[] | null {
  const root = typeof json === 'object' && json !== null ? (json as Record<string, unknown>) : null;
  if (root === null) return null;
  // GDELT answers a query with no hits with an empty object.
  const list = root['articles'];
  if (list === undefined) return [];
  if (!Array.isArray(list)) return null;
  const out: Article[] = [];
  for (const a of list) {
    const r = a as Record<string, unknown>;
    const seen = gdeltTime(r['seendate']);
    if (seen === null || typeof r['title'] !== 'string' || typeof r['url'] !== 'string') continue;
    out.push({
      seen,
      title: r['title'].replace(/\s+/g, ' ').trim(),
      domain: typeof r['domain'] === 'string' ? r['domain'] : '',
      url: r['url'],
    });
  }
  return out.sort((x, y) => x.seen - y.seen);
}

/** The words of a query: "jensen huang" "resign" → jensen, huang, resign. */
export const queryWords = (query: string): string[] =>
  query
    .toLowerCase()
    .replace(/"/g, ' ')
    .split(/\s+/)
    .filter((w) => w !== '');

/**
 * GDELT matches the body of an article, so a spike for "marco rubio" can come
 * back with an Nvidia headline. A headline counts only if it holds every word
 * of the query, in any case.
 */
export function headlineHasQuery(title: string, query: string): boolean {
  const t = title.toLowerCase();
  const words = queryWords(query);
  return words.length > 0 && words.every((w) => t.includes(w));
}

/**
 * The earliest article seen on `day` or the day before whose headline holds
 * every word of the query, or null.
 */
export function pickArticle(
  articles: readonly Article[],
  query: string,
  day: string,
): Article | null {
  const from = dayStart(addDays(day, -1));
  const to = dayStart(addDays(day, 1));
  const found = articles
    .filter((a) => a.seen >= from && a.seen < to && headlineHasQuery(a.title, query))
    .sort((x, y) => x.seen - y.seen)[0];
  return found ?? null;
}

/** A short label for the chart: the headline without a trailing " - Source", at most 70 characters. */
export function newsLabel(title: string): string {
  const plain = title
    .replace(/\s+[-–|]\s+[^-–|]{2,40}$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (plain.length <= 70) return plain;
  const cut = plain.slice(0, 70).replace(/\s+\S*$/, '');
  return `${cut}…`;
}
