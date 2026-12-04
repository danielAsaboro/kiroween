/**
 * Discovery: from Gamma events to stories. Everything here is a pure function
 * of the events it is given.
 */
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

export interface Tag {
  slug: string;
  label: string;
}

export interface GammaMarket {
  conditionId: string;
  slug: string;
  question: string;
  /** The outcome names, in order. A binary market is exactly Yes and No. */
  outcomes: string[];
  /** The last price of each outcome (1 and 0 once settled). */
  prices: number[];
  /** The CLOB token of each outcome. */
  tokens: string[];
  volumeUsd: number;
  /** When the market opened. */
  opened: string;
  closed: boolean;
  /** When it closed, as Gamma writes it. */
  closedTime: string | null;
}

export interface GammaEvent {
  id: string;
  slug: string;
  title: string;
  startDate: string;
  volumeUsd: number;
  tags: Tag[];
  markets: GammaMarket[];
}

const rec = (v: unknown): Record<string, unknown> | null =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
const text = (v: unknown): string => (typeof v === 'string' ? v : '');
const number = (v: unknown): number => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : 0;
};
/** Gamma sends some lists as JSON text: '["Yes", "No"]'. */
const list = (v: unknown): unknown[] => {
  if (Array.isArray(v)) return v;
  if (typeof v !== 'string') return [];
  try {
    const x: unknown = JSON.parse(v);
    return Array.isArray(x) ? x : [];
  } catch {
    return [];
  }
};

function market(raw: unknown): GammaMarket | null {
  const m = rec(raw);
  if (m === null || text(m['conditionId']) === '') return null;
  return {
    conditionId: text(m['conditionId']),
    slug: text(m['slug']),
    question: text(m['question']),
    outcomes: list(m['outcomes']).map(text),
    prices: list(m['outcomePrices']).map(number),
    tokens: list(m['clobTokenIds']).map(text),
    volumeUsd: number(m['volumeNum'] ?? m['volume']),
    opened: text(m['startDate']) || text(m['createdAt']),
    closed: m['closed'] === true,
    closedTime: text(m['closedTime']) || null,
  };
}

/** Read one raw Gamma event, keeping only what the rules use. Null when it is not an event. */
export function normalizeEvent(raw: unknown): GammaEvent | null {
  const e = rec(raw);
  if (e === null || text(e['id']) === '') return null;
  const tags = (Array.isArray(e['tags']) ? e['tags'] : [])
    .map(rec)
    .filter((t): t is Record<string, unknown> => t !== null && text(t['slug']) !== '')
    .map((t) => ({ slug: text(t['slug']), label: text(t['label']) || text(t['slug']) }));
  return {
    id: text(e['id']),
    slug: text(e['slug']),
    title: text(e['title']),
    startDate: text(e['startDate']) || text(e['createdAt']),
    volumeUsd: number(e['volume']),
    tags,
    markets: (Array.isArray(e['markets']) ? e['markets'] : [])
      .map(market)
      .filter((m): m is GammaMarket => m !== null),
  };
}

/** How many of the fetched events carry each tag. */
export function tagCounts(events: readonly GammaEvent[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const e of events) {
    for (const s of new Set(e.tags.map((t) => t.slug))) out.set(s, (out.get(s) ?? 0) + 1);
  }
  return out;
}

/** The events that are candidates: enough volume, and not a scheduled or price-ladder market. */
export function keepEvents(events: readonly GammaEvent[]): GammaEvent[] {
  const drop = new Set(NOT_NEWS_TAGS);
  return events.filter(
    (e) => e.volumeUsd >= MIN_EVENT_USD && !e.tags.some((t) => drop.has(t.slug)),
  );
}

/** A tag is rare when few events carry it and it is not one of the broad ones. */
export function isRare(slug: string, counts: ReadonlyMap<string, number>): boolean {
  return (counts.get(slug) ?? 0) <= RARE_TAG_MAX_EVENTS && !GENERIC_TAGS.includes(slug);
}

/** A tag's words in lower case: "Jensen Huang" → ["jensen", "huang"]. */
export const wordsOf = (s: string): string[] =>
  s
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w !== '');

/** Title case, leaving a word that already has a capital after its first letter alone (FAA, IPO, iPhone). */
export function titleCase(s: string): string {
  return s
    .split(/\s+/)
    .filter((w) => w !== '')
    .map((w) => (/[A-Z]/.test(w.slice(1)) ? w : `${w.charAt(0).toUpperCase()}${w.slice(1)}`))
    .join(' ');
}

export interface StoryTag {
  slug: string;
  label: string;
  /** How many of the story's events carry it. */
  events: number;
}

export interface Story {
  /** A slug of the name. */
  id: string;
  /** Short name: the label of the most common rare tag, in title case. */
  name: string;
  /** The top event's title. */
  title: string;
  events: GammaEvent[];
  volumeUsd: number;
  /** The story's rare tags, best first. */
  tags: StoryTag[];
}

const slugify = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/**
 * The connected groups of kept events, where two events are joined by a rare
 * tag, ranked by total volume (largest first). A story's rare tags are ranked
 * by how many of its events carry them; a tie goes to a tag whose words are all
 * in the top event's title, then to the rarer tag, then to the slug.
 */
export function groupStories(
  kept: readonly GammaEvent[],
  counts: ReadonlyMap<string, number>,
): Story[] {
  const parent = kept.map((_, i) => i);
  const find = (i: number): number => {
    let x = i;
    while ((parent[x] as number) !== x) {
      parent[x] = parent[parent[x] as number] as number;
      x = parent[x] as number;
    }
    return x;
  };
  const byTag = new Map<string, number>();
  kept.forEach((e, i) => {
    for (const t of e.tags) {
      if (!isRare(t.slug, counts)) continue;
      const first = byTag.get(t.slug);
      if (first === undefined) byTag.set(t.slug, i);
      else parent[find(i)] = find(first);
    }
  });
  const groups = new Map<number, GammaEvent[]>();
  kept.forEach((e, i) => {
    const r = find(i);
    groups.set(r, [...(groups.get(r) ?? []), e]);
  });
  const stories = [...groups.values()].map((events): Story => {
    const sorted = [...events].sort(
      (a, b) => b.volumeUsd - a.volumeUsd || a.id.localeCompare(b.id),
    );
    const top = sorted[0] as GammaEvent;
    const titleWords = new Set(wordsOf(top.title));
    const found = new Map<string, StoryTag>();
    for (const e of events) {
      for (const t of e.tags) {
        if (!isRare(t.slug, counts)) continue;
        const have = found.get(t.slug);
        found.set(
          t.slug,
          have === undefined ? { ...t, events: 1 } : { ...have, events: have.events + 1 },
        );
      }
    }
    const inTitle = (t: StoryTag): boolean => wordsOf(t.label).every((w) => titleWords.has(w));
    const tags = [...found.values()].sort(
      (a, b) =>
        b.events - a.events ||
        Number(inTitle(b)) - Number(inTitle(a)) ||
        (counts.get(a.slug) ?? 0) - (counts.get(b.slug) ?? 0) ||
        a.slug.localeCompare(b.slug),
    );
    const name = storyName(tags, top.title);
    return {
      id: slugify(name),
      name,
      title: top.title,
      events: sorted,
      volumeUsd: events.reduce((n, e) => n + e.volumeUsd, 0),
      tags,
    };
  });
  stories.sort((a, b) => b.volumeUsd - a.volumeUsd || a.id.localeCompare(b.id));
  // Two stories can end up with one name; keep the ids apart.
  const seen = new Map<string, number>();
  for (const s of stories) {
    const n = (seen.get(s.id) ?? 0) + 1;
    seen.set(s.id, n);
    if (n > 1) s.id = `${s.id}-${n.toString()}`;
  }
  return stories;
}

/**
 * A short name that reads without the title. The rare tag whose words all
 * appear in the top event's title, preferring the one with more words. Two tags
 * that tie name the story no better than each other, so then, or when no tag
 * fits, the title is used up to its first "by", "before" or "?", cut to 40
 * characters at a word.
 */
export function storyName(tags: readonly StoryTag[], title: string): string {
  const titleWords = new Set(wordsOf(title));
  const fit = tags
    .filter((t) => wordsOf(t.label).length > 0 && wordsOf(t.label).every((w) => titleWords.has(w)))
    .map((t) => ({ t, n: wordsOf(t.label).length }))
    .sort((a, b) => b.n - a.n);
  const best = fit[0];
  if (best !== undefined && fit.filter((f) => f.n === best.n).length === 1)
    return titleCase(best.t.label);
  return titleHead(title);
}

/** "Russia x Ukraine energy ceasefire agreement by...?" → "Russia x Ukraine energy ceasefire". */
export function titleHead(title: string, max = 40): string {
  const head = (title.split(/\s(?:by|before)\b|\?/i)[0] ?? title).trim();
  if (head.length <= max) return head;
  const cut = head.slice(0, max + 1).replace(/\s+\S*$/, '');
  return cut === '' ? head.slice(0, max) : cut;
}

/** The stories that are examined: the top MAX_STORIES by volume. */
export const topStories = (stories: readonly Story[]): Story[] => stories.slice(0, MAX_STORIES);

/** The story's top two rare tags as quoted phrases, hyphens as spaces: the query, and what a headline must hold. */
export function storyQuery(story: Story): string {
  return phrases(story)
    .map((p) => `"${p}"`)
    .join(' ');
}

const phrases = (story: Story): string[] =>
  story.tags.slice(0, 2).map((t) => t.slug.replace(/-/g, ' '));

/**
 * What is sent to GDELT: the same phrases, less any that GDELT refuses for being
 * too short. A phrase left out of the search is still required in the headline.
 * Empty when no phrase is long enough.
 */
export function gdeltQuery(story: Story): string {
  return phrases(story)
    .filter((p) => p.length >= GDELT_MIN_PHRASE)
    .map((p) => `"${p}"`)
    .join(' ');
}

/** One market of a story, with the event it belongs to. */
export interface PickedMarket {
  event: GammaEvent;
  market: GammaMarket;
}

const isBinary = (m: GammaMarket): boolean =>
  m.outcomes.length === 2 &&
  m.outcomes[0] === 'Yes' &&
  m.outcomes[1] === 'No' &&
  m.tokens.length === 2;

/** Binary markets of $100k or more, biggest first, at most MAX_MARKETS for the story. */
export function pickMarkets(story: Story): PickedMarket[] {
  const all: PickedMarket[] = [];
  for (const event of story.events) {
    for (const market of event.markets) {
      if (isBinary(market) && market.volumeUsd >= MIN_MARKET_USD) all.push({ event, market });
    }
  }
  all.sort(
    (a, b) =>
      b.market.volumeUsd - a.market.volumeUsd ||
      a.market.conditionId.localeCompare(b.market.conditionId),
  );
  return all.slice(0, MAX_MARKETS);
}
