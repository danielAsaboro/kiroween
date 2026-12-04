import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  type GammaEvent,
  gdeltQuery,
  groupStories,
  isRare,
  keepEvents,
  normalizeEvent,
  pickMarkets,
  storyName,
  storyQuery,
  titleHead,
  tagCounts,
  titleCase,
  topStories,
} from './discover.js';
import {
  GDELT_MIN_PHRASE,
  GENERIC_TAGS,
  MAX_MARKETS,
  MAX_STORIES,
  MIN_EVENT_USD,
  MIN_MARKET_USD,
  NOT_NEWS_TAGS,
  RARE_TAG_MAX_EVENTS,
} from './rules.js';

const here = dirname(fileURLToPath(import.meta.url));
const recorded = JSON.parse(readFileSync(join(here, '__fixtures__/gamma-dec4.json'), 'utf8')) as {
  fetched: number;
  tagCounts: Record<string, number>;
  events: unknown[];
};
const events = recorded.events.map(normalizeEvent).filter((e): e is GammaEvent => e !== null);
const counts = new Map(Object.entries(recorded.tagCounts));

/** A small event for the rule tests. */
const ev = (id: string, volumeUsd: number, tags: string[], title = `Event ${id}`): GammaEvent => ({
  id,
  slug: `event-${id}`,
  title,
  startDate: '2026-11-20T00:00:00Z',
  volumeUsd,
  tags: tags.map((slug) => ({ slug, label: slug })),
  markets: [],
});

describe('the rules as constants', () => {
  it('keep the numbers and lists the spec names', () => {
    expect(MIN_EVENT_USD).toBe(250_000);
    expect(MIN_MARKET_USD).toBe(100_000);
    expect(RARE_TAG_MAX_EVENTS).toBe(25);
    expect(MAX_STORIES).toBe(6);
    expect(MAX_MARKETS).toBe(4);
    expect(NOT_NEWS_TAGS).toHaveLength(28);
    expect(NOT_NEWS_TAGS).toContain('hit-price');
    expect(NOT_NEWS_TAGS).toContain('mention-markets');
    expect(GENERIC_TAGS).toHaveLength(22);
    expect(GENERIC_TAGS).toContain('parent-for-derivative');
  });
});

describe('keepEvents', () => {
  it('needs $250k of volume, and drops any event tagged as scheduled or a price ladder', () => {
    const list = [
      ev('a', 250_000, ['jensen-huang']),
      ev('b', 249_999, ['jensen-huang']),
      ev('c', 9_000_000, ['sports', 'nba']),
      ev('d', 9_000_000, ['politics', 'hit-price']),
      ev('e', 300_000, ['crypto-prices']),
      ev('f', 300_000, ['pop-culture']),
      ev('g', 300_000, []),
    ];
    expect(keepEvents(list).map((e) => e.id)).toEqual(['a', 'g']);
  });
  it('drops every tag on the list', () => {
    for (const tag of NOT_NEWS_TAGS) expect(keepEvents([ev('x', 1e6, [tag])]), tag).toEqual([]);
  });
});

describe('rare tags', () => {
  it('counts each tag once per event, over all the fetched events', () => {
    const c = tagCounts([ev('a', 1, ['x', 'x', 'y']), ev('b', 1, ['x']), ev('c', 1, [])]);
    expect(c.get('x')).toBe(2);
    expect(c.get('y')).toBe(1);
  });
  it('are carried by at most 25 events and are not generic', () => {
    const c = new Map([
      ['quiet', 25],
      ['busy', 26],
      ['politics', 1],
    ]);
    expect(isRare('quiet', c)).toBe(true);
    expect(isRare('busy', c)).toBe(false);
    expect(isRare('politics', c)).toBe(false);
    expect(isRare('unseen', c)).toBe(true);
  });
});

describe('groupStories', () => {
  it('joins two events that share a rare tag, and follows a chain of them', () => {
    const c = new Map<string, number>();
    const list = [
      ev('1', 1e6, ['alpha']),
      ev('2', 2e6, ['alpha', 'beta']),
      ev('3', 3e6, ['beta']),
      ev('4', 9e6, ['politics']),
      ev('5', 5e5, ['politics']),
    ];
    for (const [k, v] of tagCounts(list)) c.set(k, v);
    const stories = groupStories(list, c);
    // politics is generic: 4 and 5 are not joined by it.
    expect(stories.map((s) => s.events.map((e) => e.id).sort())).toEqual([
      ['4'],
      ['1', '2', '3'],
      ['5'],
    ]);
    expect(stories.map((s) => s.volumeUsd)).toEqual([9e6, 6e6, 5e5]);
  });
  it('does not join on a tag that more than 25 events carry', () => {
    const list = [ev('1', 1e6, ['wide']), ev('2', 1e6, ['wide'])];
    const wide = groupStories(list, new Map([['wide', 26]]));
    expect(wide).toHaveLength(2);
    const narrow = groupStories(list, new Map([['wide', 2]]));
    expect(narrow).toHaveLength(1);
  });
  it('names a story after its most common rare tag, in title case, and its title is the top event’s', () => {
    const list = [
      ev('1', 1e6, ['jensen-huang', 'resign'], 'Jensen Huang announced resignation'),
      ev('2', 4e6, ['jensen-huang', 'ceo'], 'Jensen Huang out as CEO?'),
      ev('3', 2e6, ['jensen-huang'], 'Huang again'),
    ];
    list[0]?.tags.splice(0, 1, { slug: 'jensen-huang', label: 'Jensen Huang' });
    const [story] = groupStories(list, tagCounts(list));
    expect(story?.name).toBe('Jensen Huang');
    expect(story?.id).toBe('jensen-huang');
    expect(story?.title).toBe('Jensen Huang out as CEO?');
    expect(story?.tags.map((t) => [t.slug, t.events])).toEqual([
      ['jensen-huang', 3],
      ['ceo', 1],
      ['resign', 1],
    ]);
  });
  it('names a story by the tag in its title, and by the title when no tag is in it', () => {
    const list = [ev('1', 1e6, ['zeta', 'rubio', 'shakeup'], 'Marco Rubio out by...?')];
    list[0]?.tags.splice(
      0,
      3,
      { slug: 'zeta', label: 'Zeta' },
      { slug: 'rubio', label: 'rubio' },
      { slug: 'shakeup', label: 'Shakeup' },
    );
    expect(groupStories(list, tagCounts(list))[0]?.name).toBe('Rubio');
    const rare = [ev('1', 1e6, ['a-tag', 'b-tag'])];
    expect(
      groupStories(
        rare,
        new Map([
          ['a-tag', 9],
          ['b-tag', 3],
        ]),
      )[0]?.name,
    ).toBe('Event 1');
  });
  it('names a story by the tag whose words are all in the title, the longest one, or else by the title', () => {
    const tag = (slug: string, label: string): { slug: string; label: string; events: number } => ({
      slug,
      label,
      events: 1,
    });
    expect(
      storyName(
        [tag('anthropic', 'Anthropic'), tag('anthropic-ipo', 'Anthropic IPO')],
        'Anthropic closes below IPO price ($83) by...?',
      ),
    ).toBe('Anthropic IPO');
    expect(
      storyName(
        [tag('faa', 'FAA'), tag('ground-stop', 'Ground Stop')],
        'Nationwide ground stop lifted by...?',
      ),
    ).toBe('Ground Stop');
    expect(
      storyName(
        [tag('rubio', 'rubio'), tag('cabinet-shakeup', 'Cabinet Shakeup')],
        'Marco Rubio out as Secretary of State by...?',
      ),
    ).toBe('Rubio');
    // Two one-word tags tie, so neither names it alone: the title does.
    expect(
      storyName(
        [tag('energy', 'energy'), tag('ukraine', 'Ukraine')],
        'Russia x Ukraine energy ceasefire agreement by...?',
      ),
    ).toBe('Russia x Ukraine energy ceasefire');
    // No tag is in the title.
    expect(storyName([tag('resign', 'resign')], 'Who will be the next CEO?')).toBe(
      'Who will be the next CEO',
    );
  });
  it('cuts a title at its first by, before or ?, and to 40 characters at a word', () => {
    expect(titleHead('Russia x Ukraine energy ceasefire agreement by...?')).toBe(
      'Russia x Ukraine energy ceasefire',
    );
    expect(titleHead('Jensen Huang out before 2027?')).toBe('Jensen Huang out');
    expect(titleHead('Bystander effect?')).toBe('Bystander effect');
    expect(titleHead('One two three four five six seven eight nine ten?')).toBe(
      'One two three four five six seven eight',
    );
    expect(
      titleHead('One two three four five six seven eight nine ten?').length,
    ).toBeLessThanOrEqual(40);
  });
  it('title-cases a label and leaves FAA and IPO as they are', () => {
    expect(titleCase('jensen huang')).toBe('Jensen Huang');
    expect(titleCase('FAA ground stop')).toBe('FAA Ground Stop');
    expect(titleCase('Anthropic IPO')).toBe('Anthropic IPO');
  });
});

describe('what the rules found on Dec 4 (recorded)', () => {
  const stories = groupStories(keepEvents(events), counts);
  const top = topStories(stories);

  it('starts from 2,000 fetched events, and 26 pass the volume and not-news rules', () => {
    expect(recorded.fetched).toBe(2000);
    expect(keepEvents(events)).toHaveLength(26);
    expect(stories).toHaveLength(11);
  });

  it('finds Jensen Huang, the Iran ceasefire, FAA ground stop, Anthropic, Rubio and the Russia–Ukraine energy ceasefire, biggest first', () => {
    expect(top.map((s) => [s.id, s.events.length, Math.round(s.volumeUsd / 1e5) / 10])).toEqual([
      ['jensen-huang', 10, 54.6],
      ['iran-ceasefire', 2, 4.9],
      ['ground-stop', 4, 2.7],
      ['anthropic-ipo', 3, 1.5],
      ['rubio', 1, 1.1],
      ['russia-x-ukraine-energy-ceasefire', 1, 0.7],
    ]);
    expect(top.map((s) => s.name)).toEqual([
      'Jensen Huang',
      'Iran Ceasefire',
      'Ground Stop',
      'Anthropic IPO',
      'Rubio',
      'Russia x Ukraine energy ceasefire',
    ]);
    expect(top.map((s) => s.title)).toEqual([
      'Jensen Huang announced resignation or removal by...?',
      'US x Iran Effective Ceasefire begins by...? (2 week pause)',
      'Nationwide ground stop lifted by...?',
      'Anthropic closes below IPO price ($83) by...?',
      'Marco Rubio out as Secretary of State by...?',
      'Russia x Ukraine energy ceasefire agreement by...?',
    ]);
    expect(top[0]?.events.every((e) => e.tags.some((t) => t.slug === 'jensen-huang'))).toBe(true);
  });

  it('keeps no event from a scheduled or price-ladder market', () => {
    const kept = new Set(keepEvents(events).map((e) => e.id));
    for (const s of top) for (const e of s.events) expect(kept.has(e.id)).toBe(true);
    for (const e of keepEvents(events)) {
      expect(
        e.tags.some((t) => NOT_NEWS_TAGS.includes(t.slug)),
        e.title,
      ).toBe(false);
      expect(e.volumeUsd).toBeGreaterThanOrEqual(MIN_EVENT_USD);
    }
  });

  it('asks GDELT for the top two rare tags as quoted phrases, with hyphens as spaces', () => {
    expect(top.map(storyQuery)).toEqual([
      '"jensen huang" "resign"',
      '"diplomacy ceasefire" "trump iran"',
      '"ground stop" "faa"',
      '"anthropic" "anthropic ipo"',
      '"rubio" "cabinet shakeup"',
      '"energy" "ukraine"',
    ]);
  });

  it('sends GDELT only the phrases it accepts: "faa" is under 4 characters and stays in the headline check', () => {
    expect(top.map(gdeltQuery)).toEqual([
      '"jensen huang" "resign"',
      '"diplomacy ceasefire" "trump iran"',
      '"ground stop"',
      '"anthropic" "anthropic ipo"',
      '"rubio" "cabinet shakeup"',
      '"energy" "ukraine"',
    ]);
    expect(storyQuery(top[2] as (typeof top)[number])).toBe('"ground stop" "faa"');
    expect(GDELT_MIN_PHRASE).toBe(4);
    const short = {
      ...(top[2] as (typeof top)[number]),
      tags: [{ slug: 'ai', label: 'AI', events: 1 }],
    };
    expect(gdeltQuery(short)).toBe('');
  });

  it('shows at most four Yes/No markets of $100k or more per story, biggest first', () => {
    const volumes = top.map((s) =>
      pickMarkets(s).map((m) => Math.round(m.market.volumeUsd / 1000)),
    );
    expect(volumes).toEqual([
      [13286, 7123, 6060, 5784],
      [1384, 1013, 799, 685],
      [348, 319, 315, 315],
      [203, 157, 153, 144],
      [412, 305, 189],
      [279, 222, 143],
    ]);
    for (const s of top) {
      for (const p of pickMarkets(s)) {
        expect(p.market.outcomes).toEqual(['Yes', 'No']);
        expect(p.market.volumeUsd).toBeGreaterThanOrEqual(MIN_MARKET_USD);
      }
    }
  });

  it('leaves out a market under $100k, a market that is not Yes/No, and the fifth market', () => {
    const base = top[0] as (typeof top)[number];
    const ev0 = structuredClone(base.events[0] as GammaEvent);
    const mk = (id: string, volumeUsd: number, outcomes: string[]) => ({
      ...(ev0.markets[0] as GammaEvent['markets'][number]),
      conditionId: id,
      volumeUsd,
      outcomes,
    });
    ev0.markets = [
      mk('a', 99_999, ['Yes', 'No']),
      mk('b', 900_000, ['Team A', 'Team B']),
      mk('c', 500_000, ['Yes', 'No']),
      mk('d', 400_000, ['Yes', 'No']),
      mk('e', 300_000, ['Yes', 'No']),
      mk('f', 200_000, ['Yes', 'No']),
      mk('g', 150_000, ['Yes', 'No']),
    ];
    const picked = pickMarkets({ ...base, events: [ev0] }).map((p) => p.market.conditionId);
    expect(picked).toEqual(['c', 'd', 'e', 'f']);
  });
});
