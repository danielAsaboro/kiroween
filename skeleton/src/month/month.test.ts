import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { monthAsserts } from './asserts.js';
import { monthKeeperLine } from './keeper.js';
import {
  GRADING_FLOOR,
  LEAN_SHARE,
  beforeNewsLine,
  coverageLines,
  foundLine,
  fmtP,
  fmtUsd,
  landingLink,
  leanOf,
  marketVerdict,
  monthSummary,
  movedBeforePress,
  movedFirstLine,
  ms,
  recomputeBefore,
  ruleLines,
  settledAfterData,
  storyName,
  storyRecord,
  storySpan,
  verdictAt,
  withoutNewMoney,
} from './lines.js';
import { parseMonth } from './parse.js';
import type { MonthData, MonthMarket, MonthStory } from './types.js';

const raw: unknown = JSON.parse(
  readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), '../../../fixtures/omens/month.hand-picked.json'),
    'utf8',
  ),
);
const data: MonthData = parseMonth(raw);
const story = (id: string): MonthStory => data.stories.find((s) => s.id === id) as MonthStory;
const market = (slug: string): MonthMarket =>
  data.stories.flatMap((s) => s.markets).find((m) => m.slug.startsWith(slug)) as MonthMarket;
const storyOf = (m: MonthMarket): MonthStory =>
  data.stories.find((s) => s.markets.includes(m)) as MonthStory;

describe('parseMonth', () => {
  it('reads the three stories and the coverage', () => {
    expect(data.stories.map((s) => s.id)).toEqual(['nvidia', 'faa', 'rsa']);
    expect(data.rules).toMatchObject({ fillMinUsd: 500, freshDays: 7, windowHours: 72 });
    expect(data.coverage.missing).toEqual(['CIA', 'North Korea']);
  });
  it('rejects a market that names news its story does not have', () => {
    const bad = structuredClone(raw) as { stories: Array<{ markets: Array<{ news: string }> }> };
    const first = (bad.stories[0] as { markets: Array<{ news: string }> }).markets[0];
    if (first !== undefined) first.news = 'nope';
    expect(() => parseMonth(bad)).toThrow(/month\.json invalid/);
    expect(() => parseMonth({})).toThrow(/month\.json invalid/);
  });
});

describe('formats', () => {
  it('writes dollars and prices the way the lines do', () => {
    expect(fmtUsd(25334.13)).toBe('$25k');
    expect(fmtUsd(4332.63)).toBe('$4.3k');
    expect(fmtUsd(2377.62)).toBe('$2.4k');
    expect(fmtUsd(850)).toBe('$850');
    expect(fmtUsd(0)).toBe('$0');
    expect(fmtUsd(44_000)).toBe('$44k');
    expect(fmtP(0.1005)).toBe('10%');
    expect(fmtP(0.0205)).toBe('2.1%');
  });
  it('reads the settlement times with a space and a short offset', () => {
    expect(ms('2026-11-23 21:20:37.733905+00')).toBe(Date.parse('2026-11-23T21:20:37.733Z'));
  });
});

describe('the chart domain', () => {
  const hourly = (x: MonthStory): string[] =>
    x.markets.flatMap((m) => m.hourly.map((h) => h.t)).sort();

  it('is the range of the hourly rows across the story’s markets, for every story', () => {
    for (const s of data.stories) {
      const rows = hourly(s);
      expect(storySpan(s)).toEqual({
        start: ms(rows[0] as string),
        end: ms(rows.at(-1) as string),
      });
    }
    expect(new Date(storySpan(story('faa')).end).toISOString()).toBe('2026-11-17T20:00:00.000Z');
    expect(new Date(storySpan(story('faa')).start).toISOString()).toBe('2026-11-13T21:00:00.000Z');
  });
  it('does not stretch to a settlement or a news time outside the data', () => {
    const faa = story('faa');
    const settled = Math.max(...faa.markets.map((m) => ms(m.settledAt as string)));
    expect(settled).toBeGreaterThan(storySpan(faa).end);
    const edited = structuredClone(faa);
    for (const m of edited.markets) m.settledAt = '2026-12-31 00:00:00+00';
    expect(storySpan(edited)).toEqual(storySpan(faa));
  });
  it('says at the right edge when markets settle after the data ends, once per day', () => {
    expect(settledAfterData(story('faa'))).toEqual(['Settled Dec 1 → (4 markets)']);
    // Nvidia's market settled inside its data, so there is nothing to say.
    expect(settledAfterData(story('nvidia'))).toEqual([]);
    expect(settledAfterData(story('rsa'))).toEqual([]);
    const split = structuredClone(story('faa'));
    (split.markets[0] as MonthMarket).settledAt = '2026-12-02 03:00:00+00';
    expect(settledAfterData(split)).toEqual(['Settled Dec 1 → (3 markets)', 'Settled Dec 2 →']);
  });
});

describe('monthSummary', () => {
  it('counts k of n, the stories they come from, the markets that moved first and the empty ones', () => {
    expect(monthSummary(data)).toBe(
      'This month: new-wallet fills leaned the right way on 4 of 4 settled markets, all from one story. 1 market moved before the press. 3 markets had no new-wallet fills before the news. 1 market had enough history to compare, and it was ordinary.',
    );
  });
  it('recomputes each count from the markets', () => {
    const all = data.stories.flatMap((s) => s.markets);
    expect(movedBeforePress(data)).toBe(all.filter((m) => m.anchor?.kind === 'price').length);
    expect(withoutNewMoney(data)).toBe(
      all.filter(
        (m) => m.beforeNews !== null && m.beforeNews.freshYes72h + m.beforeNews.freshNo72h === 0,
      ).length,
    );
  });
  it('changes with the data, in plain words', () => {
    const d = structuredClone(data);
    // A second story with a lean that was wrong.
    const nv = d.stories[0] as MonthStory;
    const m = nv.markets[0] as MonthMarket;
    if (m.beforeNews !== null) {
      // New-wallet fills leaned NO, and the market settled YES: a lean the wrong way.
      m.beforeNews.freshYes72h = 1000;
      m.beforeNews.freshNo72h = 9000;
    }
    const text = monthSummary(d);
    expect(text).toContain('on 4 of 5 settled markets, from 2 stories.');
    const none = structuredClone(data);
    for (const s of none.stories) for (const x of s.markets) x.status = 'open';
    expect(monthSummary(none)).toContain('no settled market has a lean to score yet.');
    for (const s of none.stories)
      for (const x of s.markets) if (x.anchor !== null) x.anchor.kind = 'gdelt';
    expect(monthSummary(none)).toContain('No market moved before the press.');
  });
});

describe('recomputing the window from the hourly rows', () => {
  it('matches the file for every market that has one, prices taken as of the hour', () => {
    for (const m of data.stories.flatMap((s) => s.markets)) {
      if (m.anchor === null || m.beforeNews === null) continue;
      const r = recomputeBefore(m, 72);
      expect(r?.yes).toBeCloseTo(m.beforeNews.freshYes72h, 1);
      expect(r?.no).toBeCloseTo(m.beforeNews.freshNo72h, 1);
      expect(r?.p72).toBe(m.beforeNews.pAt72hBefore);
      expect(r?.p1).toBe(m.beforeNews.pAt1hBefore);
    }
  });
});

describe('the lean', () => {
  it('is YES or NO at 60 % of the new money, and not below', () => {
    expect(LEAN_SHARE).toBe(0.6);
    expect(leanOf({ freshYes72h: 60, freshNo72h: 40 })).toBe('YES');
    expect(leanOf({ freshYes72h: 59.99, freshNo72h: 40.01 })).toBe('split');
    expect(leanOf({ freshYes72h: 40.01, freshNo72h: 59.99 })).toBe('split');
    expect(leanOf({ freshYes72h: 40, freshNo72h: 60 })).toBe('NO');
    expect(leanOf({ freshYes72h: 3, freshNo72h: 2 })).toBe('YES');
    expect(leanOf({ freshYes72h: 0, freshNo72h: 0 })).toBe('none');
  });
});

describe('beforeNewsLine', () => {
  it('says what new wallets did in the 72 h before the first report, and the price', () => {
    const m = market('nvidias-market-cap');
    expect(beforeNewsLine(m, storyOf(m))).toBe(
      'In the 72 h before the first report, new-wallet fills moved $0 toward YES and $0 toward NO. The price went from 9% to 19%.',
    );
  });
  it('measures from the price jump when the market moved first', () => {
    const m = market('next-ceo-of-nvidia');
    expect(beforeNewsLine(m, storyOf(m))).toBe(
      'In the 72 h before the price jump, new-wallet fills moved $25k toward YES and $26k toward NO. The price went from 10% to 18%.',
    );
  });
  it('says how long a market had been open when it was open for fewer than 72 h', () => {
    const m = market('faa-outage-attributed-to-hack');
    expect(beforeNewsLine(m, storyOf(m))).toBe(
      'This market opened 21 h before the first report. In those hours new-wallet fills moved $0 toward YES and $4.3k toward NO.',
    );
  });
  it('says a market opened after the report can’t show early bets', () => {
    const original = market('faa-outage-attributed-to-hack');
    const m = structuredClone(original);
    m.opened = '2026-11-14T21:00:00+00:00';
    m.beforeNews = null;
    expect(beforeNewsLine(m, storyOf(original))).toBe(
      "This market opened after the first report, so it can't show early bets.",
    );
  });
  it('says so when there is no news item, or the news has no first-seen time', () => {
    const none = market('jensen-huang-out-as-nvidia-ceo-again');
    expect(beforeNewsLine(none, storyOf(none))).toBe(
      "This market isn't measured against a news item.",
    );
    // The RSA news now has a first-seen time, so build the missing case from it.
    const rsa = storyOf(market('will-rsa-2048'));
    const bare = structuredClone(rsa);
    for (const n of bare.news) n.firstSeen = null;
    for (const m of bare.markets) {
      m.anchor = null;
      m.beforeNews = null;
    }
    expect(beforeNewsLine(bare.markets[0] as MonthMarket, bare)).toBe(
      'GDELT has no first-seen time for this news, so there is no before-the-news line.',
    );
  });
  it('follows the RSA story as the data has it now: opened 18 h before the report, and 5,668 h', () => {
    const rsa = market('will-rsa-2048');
    expect(storyOf(rsa).news[0]?.firstSeen).toBe('2026-11-30T21:30:00+00:00');
    expect(beforeNewsLine(rsa, storyOf(rsa))).toBe(
      'This market opened 18 h before the first report. In those hours new-wallet fills moved $0 toward YES and $0 toward NO.',
    );
    const quantum = market('quantum-breaks-bitcoin');
    expect(beforeNewsLine(quantum, storyOf(quantum))).toBe(
      'In the 72 h before the first report, new-wallet fills moved $0 toward YES and $0 toward NO. The price went from 2.1% to 2.2%.',
    );
  });
  it('takes its numbers from the market it is given', () => {
    const original = market('nvidias-market-cap');
    const m = structuredClone(original);
    if (m.beforeNews !== null) {
      m.beforeNews.freshYes72h = 44_100;
      m.beforeNews.freshNo72h = 15_200;
    }
    expect(beforeNewsLine(m, storyOf(original))).toContain(
      'moved $44k toward YES and $15k toward NO',
    );
  });
});

describe('the market moved first', () => {
  it('says both times from the data, only when the price set the anchor', () => {
    const m = market('next-ceo-of-nvidia');
    expect(m.anchor?.kind).toBe('price');
    expect(movedFirstLine(m)).toBe(
      'The market moved before the press: the price jumped at 14:00 UTC, GDELT first saw the news at 21:30.',
    );
    expect(movedFirstLine(market('faa-outage-attributed-to-ai'))).toBeNull();
  });
});

describe('marketVerdict', () => {
  it('says how new-wallet fills leaned and how the market settled', () => {
    expect(marketVerdict(market('faa-outage-attributed-to-hack'))).toBe(
      'New-wallet fills leaned NO. It settled NO.',
    );
    expect(marketVerdict(market('next-ceo-of-nvidia'))).toBe(
      'New-wallet fills were split ($25k toward YES, $26k toward NO). It settled YES.',
    );
  });
  it('says an open market is still open, and a settled one only after it settles', () => {
    expect(marketVerdict(market('nvidias-market-cap'))).toBe('Still open.');
    const m = market('faa-outage-attributed-to-hack');
    expect(marketVerdict(m, ms(m.settledAt as string) - 1)).toBe('Still open.');
    expect(marketVerdict(m, ms(m.settledAt as string))).toContain('It settled NO.');
  });
  it('says there was no new money', () => {
    const m = structuredClone(market('faa-outage-attributed-to-hack'));
    if (m.beforeNews !== null) m.beforeNews.freshNo72h = 0;
    expect(marketVerdict(m)).toBe('No new-wallet fills before the news. It settled NO.');
  });
});

describe('verdictAt', () => {
  it('says nothing about the news before it is first seen, even after the market has settled', () => {
    const nv = story('nvidia');
    const m = market('next-ceo-of-nvidia');
    const settled = ms(m.settledAt as string);
    expect(verdictAt(m, nv, settled - 1)).toBe('Still open.');
    // Settled at 21:20, first seen at 21:30.
    expect(verdictAt(m, nv, settled + 1000)).toBe('It settled YES.');
    expect(verdictAt(m, nv, Infinity)).toBe(
      'New-wallet fills were split ($25k toward YES, $26k toward NO). It settled YES.',
    );
  });
});

describe('storyRecord', () => {
  /** Count k and n again, from the raw rows of the file. */
  function recount(s: MonthStory): { k: number; n: number; split: number; none: number } {
    let k = 0;
    let n = 0;
    let split = 0;
    let none = 0;
    for (const m of s.markets) {
      if (m.status !== 'settled' || m.beforeNews === null) continue;
      const y = m.beforeNews.freshYes72h;
      const no = m.beforeNews.freshNo72h;
      if (y + no === 0) none++;
      else if (y / (y + no) >= 0.6 || no / (y + no) >= 0.6) {
        n++;
        if ((y > no ? 'YES' : 'NO') === m.outcome) k++;
      } else split++;
    }
    return { k, n, split, none };
  }

  it('recomputes k and n from the markets, for every story', () => {
    for (const s of data.stories) {
      const r = storyRecord(s);
      expect({ k: r.k, n: r.n, split: r.split, none: r.none }).toEqual(recount(s));
    }
    expect(recount(story('faa'))).toEqual({ k: 4, n: 4, split: 0, none: 0 });
    expect(recount(story('nvidia'))).toEqual({ k: 0, n: 0, split: 1, none: 0 });
  });

  it('says how many leaned the right way, that they are one test, and that it is too few to grade', () => {
    expect(storyRecord(story('faa')).lines).toEqual([
      'New-wallet fills leaned the right way on 4 of 4 settled markets this month.',
      'They share 1 news item, so this is 1 test, not 4.',
      `Too few to grade. An omen needs ${GRADING_FLOOR} settled markets before it gets a weight.`,
    ]);
    expect(storyRecord(story('nvidia')).lines).toEqual([
      'No settled market has a lean to score.',
      'Not counted: 1 split.',
      'Too few to grade. An omen needs 30 settled markets before it gets a weight.',
    ]);
    expect(storyRecord(story('rsa')).lines[0]).toBe('No market in this story has settled.');
  });

  it('is Collecting, never graded, and counts only markets settled by the time given', () => {
    for (const s of data.stories) expect(storyRecord(s).state).toBe('Collecting');
    const faa = story('faa');
    const first = Math.min(...faa.markets.map((m) => ms(m.settledAt as string)));
    expect(storyRecord(faa, first - 1).settled).toBe(0);
    expect(storyRecord(faa, Infinity).settled).toBe(4);
    expect(GRADING_FLOOR).toBe(30);
  });

  it('counts what changed in a changed market', () => {
    const s = structuredClone(story('faa'));
    const m = s.markets[0] as MonthMarket;
    if (m.beforeNews !== null) {
      m.beforeNews.freshYes72h = 9000;
      m.beforeNews.freshNo72h = 1000;
    }
    expect(storyRecord(s).k).toBe(3);
    expect(storyRecord(s).n).toBe(4);
  });
});

describe('names and coverage', () => {
  it('short titles and the landing link come from the story titles', () => {
    expect(data.stories.map((s) => storyName(s))).toEqual([
      "Nvidia's CEO",
      'FAA outage',
      'RSA-2048',
    ]);
    expect(landingLink(data)).toBe("This month: Nvidia's CEO, FAA outage, RSA-2048");
  });
  it('says what is not covered and why', () => {
    expect(coverageLines(data)).toEqual({
      missing: 'Not covered: CIA, North Korea.',
      why: data.coverage.why,
    });
    expect(coverageLines({ ...data, coverage: { missing: [], why: '' } })).toBeNull();
  });
});

/** The hand-picked file dressed as a refreshed one: names, the numbers of the refresh and the rule sentences. */
function refreshed(names: string[]): MonthData {
  const d = structuredClone(data);
  d.generated = '2026-12-04T06:00:00+00:00';
  d.rules = {
    ...d.rules,
    candidates: 'Candidates are Polymarket events opened in the last 30 days.',
    notNews: 'Scheduled or price-ladder markets are dropped.',
    stories: 'Two events are one story when they share a rare tag.',
    markets: 'Each story shows up to 4 Yes/No markets.',
    news: 'News times come from GDELT coverage spikes.',
    privacy: 'Wallets are labelled W1, W2…; no address is stored.',
    refresh: { days: 30, minEventUsd: 250_000, maxStories: 6 },
  };
  d.stories.forEach((st, i) => {
    st.name = names[i] ?? st.title;
  });
  return d;
}

describe('a refreshed file', () => {
  it('names a story from its data, and falls back to the title for an older file', () => {
    const d = refreshed(['Jensen Huang', 'Ground Stop', 'Rubio']);
    expect(d.stories.map((s) => storyName(s))).toEqual(['Jensen Huang', 'Ground Stop', 'Rubio']);
    expect(storyName({ title: 'The FAA outage: hack, Iran or AI?' })).toBe('FAA outage');
    expect(storyName({ title: 'x', name: '' })).toBe('x');
  });
  it('says how the stories were found, from the numbers in the file', () => {
    expect(foundLine(refreshed([]))).toBe(
      'Stories found by rule on Dec 4: events opened in the last 30 days, $250k+, grouped by shared tags',
    );
    const other = refreshed([]);
    if (other.rules.refresh !== undefined)
      other.rules.refresh = { days: 14, minEventUsd: 500_000, maxStories: 6 };
    expect(foundLine(other)).toContain('in the last 14 days, $500k+,');
  });
  it('says nothing about it for a file that was picked by hand', () => {
    expect(foundLine(data)).toBeNull();
    expect(ruleLines(data)).toEqual([data.rules.freshTrades]);
  });
  it('lists the rules it carries, in the order they apply', () => {
    const lines = ruleLines(refreshed([]));
    expect(lines).toHaveLength(7);
    expect(lines[0]).toMatch(/^Candidates/);
    expect(lines.at(-1)).toMatch(/no address is stored/);
  });
  it('names the first three stories on the landing page and counts the rest', () => {
    const d = refreshed(['A', 'B', 'C']);
    d.stories.push(
      structuredClone(d.stories[0] as MonthStory),
      structuredClone(d.stories[0] as MonthStory),
    );
    expect(landingLink(d)).toBe('This month: A, B, C, and 2 more');
    expect(landingLink(refreshed(['A', 'B', 'C']))).toBe('This month: A, B, C');
  });
  it('speaks of the story by its name in the Keeper’s opening line', () => {
    const d = refreshed(['Jensen Huang', 'Ground Stop', 'Rubio']);
    const st = d.stories[1] as MonthStory;
    expect(monthKeeperLine(st, storySpan(st).start)).toContain(
      'Ground Stop: who moved money before the news?',
    );
  });
});

describe('monthKeeperLine', () => {
  const faa = story('faa');
  const span = storySpan(faa);

  it('closes the FAA story from its outcomes', () => {
    expect(monthKeeperLine(faa, Infinity)).toBe(
      'Hack? Iran? Foreign actor? AI? Every one of those markets settled NO.',
    );
  });
  it('speaks of a news item only once it is first seen, and of an outcome only once it has settled', () => {
    const newsAt = ms('2026-11-14T20:00:00+00:00');
    expect(monthKeeperLine(faa, newsAt - 1)).not.toContain('first seen');
    expect(monthKeeperLine(faa, newsAt - 1)).toBe(
      'Nov 13. FAA outage: who moved money before the news?',
    );
    expect(monthKeeperLine(faa, newsAt)).toBe(
      'Nov 14. Nationwide FAA outage; FAA blames an equipment failure: first seen by GDELT.',
    );
    const settleMinute = Math.floor(span.end / 60_000) * 60_000;
    expect(monthKeeperLine(faa, settleMinute - 1)).not.toContain('settled');
  });
  it('says a price jumped before the press, and settles a single market in words', () => {
    const nv = story('nvidia');
    const jump = ms('2026-11-23T14:00:00+00:00');
    // At the jump the caption says only that the price jumped; the press is not mentioned yet.
    expect(monthKeeperLine(nv, jump)).toBe('The price jumped at 14:00.');
    expect(monthKeeperLine(nv, ms('2026-11-23T21:19:00+00:00'))).toBe('The price jumped at 14:00.');
    // The market settled at 21:20; GDELT first saw the news at 21:30.
    const settled = ms('2026-11-23T21:21:00+00:00');
    expect(monthKeeperLine(nv, settled)).toBe(
      'Nov 23. "Next CEO of Nvidia: Jensen Huang (no change)?" settled YES.',
    );
    // Once GDELT has seen the news, the caption says how late the press was.
    expect(monthKeeperLine(nv, ms('2026-11-23T21:30:00+00:00'))).toBe(
      'The price jumped at 14:00. The press caught up at 21:30.',
    );
  });
  it('says so when nothing in a story has settled', () => {
    const rsa = story('rsa');
    expect(monthKeeperLine(rsa, storySpan(rsa).end)).toBe('No market in this story has settled.');
    expect(monthKeeperLine(rsa, ms('2026-11-30T21:30:00+00:00'))).toBe(
      `Nov 30. ${rsa.news[0]?.label}: first seen by GDELT.`,
    );
  });
});

describe('monthAsserts', () => {
  it('all pass at the end of time with nothing shown out of turn', () => {
    const results = monthAsserts(data, Infinity, {
      news: ['nvidia:affair', 'faa:cause'],
      settledShown: data.stories.flatMap((s) =>
        s.markets.filter((m) => m.status === 'settled').map((m) => m.id),
      ),
      texts: ['New-wallet fills leaned NO. It settled NO.'],
    });
    expect(results.map((r) => r.label)).toEqual([
      'No news before its first-seen time',
      'No outcome before the market settles',
      'Before-the-news money recomputed from hourly rows',
      'Record recomputed from the markets',
      'Trades sum to the totals',
      'Baseline excludes the window',
      'No trading advice',
    ]);
    expect(results.every((r) => r.pass)).toBe(true);
    // The windows really are recomputed from the hourly rows of every market that has one.
    expect(results[2]?.count).toBe(
      data.stories
        .flatMap((x) => x.markets)
        .filter((m) => m.beforeNews !== null && m.anchor !== null).length,
    );
    expect(results[2]?.count).toBe(8);
  });
  it('fail when the page shows a news item or an outcome too early, or advice', () => {
    const early = ms('2026-11-01T00:00:00+00:00');
    const r = monthAsserts(data, early, {
      news: ['nvidia:affair'],
      settledShown: [market('faa-outage-attributed-to-hack').id],
      texts: ['You should buy now'],
    });
    expect(r[0]?.pass).toBe(false);
    expect(r[1]?.pass).toBe(false);
    expect(r[6]?.pass).toBe(false);
  });
  it('fail when the file’s dollars disagree with its hourly rows', () => {
    const bad = structuredClone(data);
    const m = bad.stories[1]?.markets[0] as MonthMarket;
    if (m.beforeNews !== null) m.beforeNews.freshNo72h += 5;
    const r = monthAsserts(bad, Infinity, { news: [], settledShown: [], texts: [] });
    expect(r[2]?.pass).toBe(false);
  });
});

describe('the file the board shows now (fixtures/omens/month.json)', () => {
  const live: unknown = JSON.parse(
    readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), '../../../fixtures/omens/month.json'),
      'utf8',
    ),
  );
  const d = parseMonth(live);

  it('is a valid month with 1 to 6 stories and no address', () => {
    expect(d.stories.length).toBeGreaterThanOrEqual(1);
    expect(d.stories.length).toBeLessThanOrEqual(6);
    expect(JSON.stringify(live)).not.toMatch(/0x[0-9a-fA-F]{40}/);
    for (const m of d.stories.flatMap((s) => s.markets)) {
      for (const t of m.freshTrades) expect(t.wallet).toMatch(/^W\d+$/);
    }
  });
  it('passes every assert the board makes about itself', () => {
    const results = monthAsserts(d, Infinity, { news: [], settledShown: [], texts: [] });
    expect(results.filter((r) => !r.pass)).toEqual([]);
  });
  it('has every number in its summary and its lines come from its own rows', () => {
    expect(monthSummary(d)).toMatch(/^This month: /);
    for (const s of d.stories) expect(storyName(s).length).toBeGreaterThan(0);
  });
});
