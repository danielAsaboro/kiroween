import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  addDays,
  compact,
  dayKey,
  findSpikes,
  gdeltTime,
  headlineHasQuery,
  newsLabel,
  parseArticles,
  parseTimeline,
  pickArticle,
  queryWords,
} from './gdelt.js';

const here = dirname(fileURLToPath(import.meta.url));
const load = (name: string): unknown =>
  JSON.parse(readFileSync(join(here, '__fixtures__', name), 'utf8')) as unknown;

/** A timeline of daily counts, from a start day. */
const daily = (start: string, counts: number[]): Map<string, number> =>
  new Map(counts.map((n, i) => [addDays(start, i), n]));

describe('days and times', () => {
  it('reads GDELT’s time stamps and writes day keys', () => {
    expect(gdeltTime('20261123T213000Z')).toBe(Date.UTC(2026, 10, 23, 21, 30, 0));
    expect(gdeltTime('2026-11-23')).toBeNull();
    expect(dayKey(Date.UTC(2026, 10, 23, 23, 59))).toBe('2026-11-23');
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(compact('2026-11-23')).toBe('20261123');
  });
});

describe('parseTimeline', () => {
  it('takes the article counts, not the monitored total, from the recorded answer', () => {
    const t = parseTimeline(load('gdelt-timeline-rubio.json')) as Map<string, number>;
    expect(t.get('2026-11-20')).toBe(62);
    expect(t.get('2026-11-04')).toBe(6);
  });
  it('adds counts at a finer resolution into days', () => {
    const t = parseTimeline({
      timeline: [
        {
          series: 'Article Count',
          data: [
            { date: '20261120T000000Z', value: 3 },
            { date: '20261120T001500Z', value: 4 },
            { date: '20261120T233000Z', value: 5 },
            { date: '20261121T000000Z', value: 1 },
          ],
        },
      ],
    });
    expect([...(t as Map<string, number>)]).toEqual([
      ['2026-11-20', 12],
      ['2026-11-21', 1],
    ]);
  });
  it('is null for an answer that is not a timeline, so a failure is never read as no coverage', () => {
    expect(parseTimeline({})).toBeNull();
    expect(parseTimeline('Please limit requests')).toBeNull();
    expect(parseTimeline({ timeline: [{ series: 'x' }] })).toBeNull();
  });
});

describe('findSpikes', () => {
  it('finds the days that reach 4× the median of the 7 days before, with at least 20 articles', () => {
    // Quiet at 5, then 20 (4× the median of 5, and 20): a spike. 19 is not.
    const d = daily('2026-11-01', [5, 5, 5, 5, 5, 5, 5, 20, 5, 5, 5, 5, 5, 5, 5, 5, 19]);
    expect(
      findSpikes(d, '2026-11-08', '2026-11-17').map((s) => [s.day, s.articles, s.baseline]),
    ).toEqual([['2026-11-08', 20, 5]]);
  });
  it('needs the factor and the floor at once: 4× a small median is not enough, nor is 20 over a busy median', () => {
    const quiet = daily('2026-11-01', [1, 1, 1, 1, 1, 1, 1, 4, 1]);
    expect(findSpikes(quiet, '2026-11-08', '2026-11-09')).toEqual([]);
    const busy = daily('2026-11-01', [10, 10, 10, 10, 10, 10, 10, 39, 41]);
    expect(findSpikes(busy, '2026-11-08', '2026-11-09').map((s) => s.day)).toEqual(['2026-11-09']);
  });
  it('measures a spike in the first days of the window against the 7 days before the window', () => {
    // The timeline starts a week before the window, so day one of the window has its baseline.
    const d = daily('2026-11-01', [6, 6, 6, 6, 6, 6, 6, 50]);
    expect(findSpikes(d, '2026-11-08', '2026-11-08').map((s) => s.day)).toEqual(['2026-11-08']);
    // Without those days the same count has no baseline: the median is 0 and the count alone decides.
    expect(findSpikes(daily('2026-11-08', [50]), '2026-11-08', '2026-11-08')).toHaveLength(1);
  });
  it('finds every spike, at least 3 days apart: the recorded Rubio coverage has two', () => {
    const t = parseTimeline(load('gdelt-timeline-rubio.json')) as Map<string, number>;
    const spikes = findSpikes(t, '2026-11-04', '2026-12-04');
    // Nov 12 has 19 (under the floor); Nov 21 and 22 are within 3 days of Nov 20.
    expect(spikes.map((s) => [s.day, s.articles])).toEqual([
      ['2026-11-20', 62],
      ['2026-11-27', 45],
    ]);
  });
  it('allows a spike exactly 3 days after the last one, and not 2', () => {
    const d = daily('2026-11-01', [5, 5, 5, 5, 5, 5, 5, 50, 5, 5, 50, 5, 50]);
    // Spikes on Nov 8, Nov 11 (3 days later) and Nov 13 (2 days after that).
    expect(findSpikes(d, '2026-11-08', '2026-11-13').map((s) => s.day)).toEqual([
      '2026-11-08',
      '2026-11-11',
    ]);
  });
  it('treats a day missing from the timeline as no articles', () => {
    const d = new Map([['2026-11-08', 40]]);
    expect(findSpikes(d, '2026-11-07', '2026-11-09').map((s) => s.day)).toEqual(['2026-11-08']);
  });
});

describe('the headline check', () => {
  it('needs every word of the query in the headline, in any case', () => {
    expect(queryWords('"marco rubio" "resign"')).toEqual(['marco', 'rubio', 'resign']);
    expect(headlineHasQuery('MARCO RUBIO resigns as Secretary of State', '"marco rubio"')).toBe(
      true,
    );
    expect(headlineHasQuery('Rubio resigns', '"marco rubio"')).toBe(false);
    expect(headlineHasQuery('Nvidia shares fall as chip curbs widen', '"marco rubio"')).toBe(false);
    expect(headlineHasQuery('anything', '')).toBe(false);
  });
});

describe('pickArticle', () => {
  const list = parseArticles(load('gdelt-artlist-rubio.json')) ?? [];
  it('reads the recorded artlist, oldest first', () => {
    expect(list).toHaveLength(5);
    expect(list.map((a) => a.domain)).toEqual([
      'old.example',
      'news.example',
      'wire.example',
      'late.example',
      'later.example',
    ]);
  });
  it('takes the earliest article of the day or the day before whose headline holds the query', () => {
    const a = pickArticle(list, '"rubio"', '2026-11-20');
    expect(a?.domain).toBe('wire.example');
    expect(new Date(a?.seen ?? 0).toISOString()).toBe('2026-11-19T23:10:00.000Z');
  });
  it('skips an Nvidia headline that GDELT matched on the body of the article', () => {
    const a = pickArticle(list, '"rubio"', '2026-11-20');
    expect(a?.title).not.toMatch(/nvidia/i);
    expect(pickArticle(list, '"marco rubio"', '2026-11-20')?.domain).toBe('late.example');
  });
  it('ignores an article from before the day before, and gives null when nothing fits', () => {
    expect(pickArticle(list, '"marco rubio"', '2026-11-22')).toBeNull();
    expect(pickArticle(list, '"anthropic"', '2026-11-20')).toBeNull();
  });
  it('is null, not empty, for an answer that is not a list, so a failure is never read as no articles', () => {
    expect(parseArticles('Please limit requests')).toBeNull();
    expect(parseArticles({ articles: 'x' })).toBeNull();
    expect(parseArticles({})).toEqual([]);
  });
});

describe('newsLabel', () => {
  it('drops a trailing source and shortens a long headline at a word', () => {
    expect(newsLabel('Rubio expected to leave State Department, sources say - Wire')).toBe(
      'Rubio expected to leave State Department, sources say',
    );
    const long = 'Rubio '.repeat(30).trim();
    const label = newsLabel(long);
    expect(label.length).toBeLessThanOrEqual(71);
    expect(label.endsWith('…')).toBe(true);
  });
});
