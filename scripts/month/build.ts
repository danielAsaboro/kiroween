/**
 * Assemble month.json from the sources. The world is injected, so the same
 * code runs against the network and against recorded answers.
 */
import type {
  MonthData,
  MonthMarket,
  MonthStory,
  NewsItem,
} from '../../skeleton/src/month/types.js';
import {
  type GammaEvent,
  type GammaMarket,
  type PickedMarket,
  type Story,
  keepEvents,
  groupStories,
  normalizeEvent,
  pickMarkets,
  gdeltQuery,
  storyQuery,
  tagCounts,
  topStories,
} from './discover.js';
import {
  addDays,
  compact,
  dayKey,
  findSpikes,
  newsLabel,
  parseArticles,
  parseTimeline,
  pickArticle,
} from './gdelt.js';
import {
  HOUR,
  type Fill,
  type RawTrade,
  buildRows,
  chooseAnchor,
  firstPriceMove,
  floorHour,
  iso,
  priceRows,
  seriesWindow,
} from './market.js';
import { Labels } from './privacy.js';
import {
  FILL_MIN_USD,
  MAX_STORIES,
  MIN_EVENT_USD,
  SERIES_DAYS_AFTER,
  SERIES_DAYS_BEFORE,
  SPIKE_BASELINE_DAYS,
  ruleText,
} from './rules.js';

export type Got<T> = { ok: true; value: T } | { ok: false; error: string; refused?: true };

/** What the build asks of the outside world. */
export interface World {
  events(startMinIso: string): Promise<Got<unknown[]>>;
  timeline(query: string, startDay: string, endDay: string): Promise<Got<unknown>>;
  articles(query: string, startDay: string, endDay: string): Promise<Got<unknown>>;
  fills(condition: string, minUsd: number, sinceSec: number): Promise<Got<unknown[]>>;
  firstActivity(wallet: string): Promise<Got<number | null>>;
  prices(
    token: string,
    fromSec: number,
    toSec: number,
  ): Promise<Got<Array<{ t: number; p: number }>>>;
}

export interface Options {
  days: number;
  /** The end of the window, in milliseconds: the present, or the end of the day given to --until. */
  asOf: number;
  log: (line: string) => void;
}

const DAY = 24 * HOUR;
/** Stories in a row that GDELT may leave unanswered before the rest are skipped. */
export const GDELT_GIVE_UP = 2;

/** Why a story that was found is not on the board. */
export type Why =
  | 'no market with $100k volume'
  | 'no coverage spike'
  | "GDELT didn't answer"
  | 'no article with the query in its headline'
  | 'GDELT refused the query'
  | 'no fills of $500+'
  | 'smaller than the top 6';

export interface Report {
  discovered: number;
  kept: number;
  fetched: number;
  examined: Array<{
    name: string;
    events: number;
    volumeUsd: number;
    shown: boolean;
    why: Why | null;
  }>;
  walletFailures: number;
}

export const fillOf = (raw: unknown): Fill | null => {
  const r = raw as Record<string, unknown>;
  const wallet = r['proxy_wallet'];
  const side = r['side'];
  const size = r['size'];
  const price = r['price'];
  const sec = r['timestamp'];
  const idx = r['outcome_index'];
  if (
    typeof wallet !== 'string' ||
    (side !== 'BUY' && side !== 'SELL') ||
    typeof size !== 'number' ||
    typeof price !== 'number' ||
    typeof sec !== 'number' ||
    typeof idx !== 'number'
  )
    return null;
  return { sec, wallet, side, outcomeIndex: idx, usd: size * price };
};

/** How a Gamma market stands: settled with an outcome, or open. */
export function settlement(m: GammaMarket): {
  outcome: 'YES' | 'NO' | null;
  settledAt: number | null;
} {
  if (!m.closed) return { outcome: null, settledAt: null };
  const [yes, no] = m.prices;
  const outcome = (yes ?? 0) >= 0.99 ? 'YES' : (no ?? 0) >= 0.99 ? 'NO' : null;
  if (outcome === null || m.closedTime === null) return { outcome: null, settledAt: null };
  // Gamma writes "2026-11-23 21:20:37.733905+00".
  const t = Date.parse(m.closedTime.replace(' ', 'T').replace(/\+00$/, '+00:00'));
  return Number.isNaN(t) ? { outcome: null, settledAt: null } : { outcome, settledAt: t };
}

interface Found {
  news: Array<{ id: string; item: NewsItem; at: number }>;
  failed: boolean;
  /** GDELT answered, but said the query itself cannot be run. */
  refused?: boolean;
  spikes: number;
}

/** The news items of a story: every GDELT spike in the window with a verified headline. */
async function findNews(world: World, story: Story, o: Options): Promise<Found> {
  // The headline must hold every word of the story's query; GDELT is sent the part of it it accepts.
  const query = storyQuery(story);
  const ask = gdeltQuery(story);
  if (ask === '') return { news: [], failed: false, refused: true, spikes: 0 };
  const asOfDay = dayKey(o.asOf);
  const from = dayKey(o.asOf - o.days * DAY);
  const t = await world.timeline(
    ask,
    compact(addDays(from, -SPIKE_BASELINE_DAYS)),
    compact(asOfDay),
  );
  if (!t.ok)
    return t.refused === true
      ? { news: [], failed: false, refused: true, spikes: 0 }
      : { news: [], failed: true, spikes: 0 };
  const daily = parseTimeline(t.value);
  if (daily === null) return { news: [], failed: true, spikes: 0 };
  const spikes = findSpikes(daily, from, asOfDay);
  const news: Found['news'] = [];
  let failed = false;
  for (const s of spikes) {
    const a = await world.articles(ask, compact(addDays(s.day, -1)), compact(s.day));
    const list = a.ok ? parseArticles(a.value) : null;
    if (list === null) {
      failed = true;
      continue;
    }
    const pick = pickArticle(list, query, s.day);
    if (pick === null) continue;
    const at = floorHour(pick.seen);
    news.push({
      id: `d${compact(s.day)}`,
      at,
      item: {
        id: `d${compact(s.day)}`,
        label: newsLabel(pick.title),
        firstSeen: iso(at),
        source: { domain: pick.domain, title: pick.title, url: pick.url },
      },
    });
  }
  return { news, failed: failed && news.length === 0, spikes: spikes.length };
}

interface BuiltRaw {
  market: Omit<MonthMarket, 'freshTrades'>;
  trades: RawTrade[];
}

async function buildMarket(
  world: World,
  pick: PickedMarket,
  news: Found['news'],
  o: Options,
  report: Report,
): Promise<BuiltRaw> {
  const { event, market: m } = pick;
  const opened = Date.parse(m.opened);
  const openedHour = floorHour(opened);
  const asOfHour = floorHour(o.asOf);
  const { outcome, settledAt } = settlement(m);
  const settledHour = settledAt === null ? null : floorHour(settledAt);
  const first = news.find((n) => n.at > openedHour) ?? null;
  const yesToken = m.tokens[0] as string;

  // 1. The anchor: the earlier of the news hour and the first big price move.
  let anchor: ReturnType<typeof chooseAnchor> = null;
  if (first !== null) {
    const a = Math.max(openedHour, first.at - SERIES_DAYS_BEFORE * DAY);
    const b = Math.min(settledHour ?? Infinity, first.at + SERIES_DAYS_AFTER * DAY, asOfHour);
    const got = await world.prices(yesToken, a / 1000, (b + HOUR) / 1000);
    const rows = got.ok ? priceRows(got.value, a, b) : [];
    const move = firstPriceMove(
      rows.filter((r) => r.hour <= first.at),
      outcome,
    );
    anchor = chooseAnchor(first.at, move);
  }
  const anchorMs = anchor === null ? null : Date.parse(anchor.at);

  // 2. The chart's hours, then prices, fills and first activities inside them.
  let window = seriesWindow({ opened, settled: settledAt, asOf: o.asOf, anchor: anchorMs });
  if (anchorMs === null)
    window = { ...window, start: Math.max(window.start, floorHour(o.asOf - o.days * DAY)) };
  const priceGot = await world.prices(yesToken, window.start / 1000, (window.end + HOUR) / 1000);
  const prices = priceRows(priceGot.ok ? priceGot.value : [], window.start, window.end);
  const fillGot = await world.fills(m.conditionId, FILL_MIN_USD, window.start / 1000);
  const fills = (fillGot.ok ? fillGot.value : []).map(fillOf).filter((f): f is Fill => f !== null);
  const inWindow = fills.filter((f) => {
    const h = floorHour(f.sec * 1000);
    return h >= window.start && h <= window.end;
  });
  const firstActivity = new Map<string, number>();
  for (const wallet of new Set(inWindow.map((f) => f.wallet))) {
    const got = await world.firstActivity(wallet);
    if (got.ok && got.value !== null) firstActivity.set(wallet, got.value);
    else report.walletFailures++;
  }
  const rows = buildRows({
    window,
    anchor: anchorMs,
    opened,
    fills: inWindow,
    firstActivity,
    prices,
  });
  return {
    trades: rows.trades,
    market: {
      id: m.conditionId.slice(0, 12),
      slug: event.slug,
      question: m.question,
      news: first === null ? null : first.id,
      opened: iso(openedHour),
      status: outcome === null ? 'open' : 'settled',
      outcome,
      settledAt: settledHour === null ? null : iso(settledHour),
      volumeUsd: Math.round(m.volumeUsd),
      fills: rows.fills,
      url: `https://polymarket.com/event/${event.slug}`,
      anchor,
      beforeNews: rows.beforeNews,
      hourly: rows.hourly,
    },
  };
}

/** The whole month.json, from the world. Throws when Gamma does not answer. */
export async function buildMonth(
  world: World,
  o: Options,
): Promise<{ data: MonthData; report: Report }> {
  const startMin = new Date(floorHour(o.asOf - o.days * DAY)).toISOString().replace('.000Z', 'Z');
  const got = await world.events(startMin);
  if (!got.ok) throw new Error(`Gamma did not answer: ${got.error}`);
  const all = got.value
    .map(normalizeEvent)
    .filter((e): e is GammaEvent => e !== null && Date.parse(e.startDate) <= o.asOf);
  const counts = tagCounts(all);
  const kept = keepEvents(all);
  const stories = groupStories(kept, counts);
  const examined = topStories(stories);
  const report: Report = {
    discovered: stories.length,
    kept: kept.length,
    fetched: all.length,
    examined: [],
    walletFailures: 0,
  };
  o.log(
    `events ${all.length.toString()}, kept ${kept.length.toString()}, stories ${stories.length.toString()}`,
  );

  const shown: Array<{ story: Story; out: Omit<MonthStory, 'markets'>; markets: BuiltRaw[] }> = [];
  const notShown: Array<{ name: string; why: Why }> = [];
  // After two stories in a row get no answer from GDELT, the rest are not tried: each try costs the whole backoff.
  let silent = 0;
  for (const story of examined) {
    o.log(`story ${story.name} (${story.events.length.toString()} events)`);
    const picks = pickMarkets(story);
    const fail = (why: Why): void => {
      notShown.push({ name: story.name, why });
      report.examined.push({
        name: story.name,
        events: story.events.length,
        volumeUsd: story.volumeUsd,
        shown: false,
        why,
      });
    };
    if (picks.length === 0) {
      fail('no market with $100k volume');
      continue;
    }
    const found: Found =
      silent >= GDELT_GIVE_UP
        ? { news: [], failed: true, spikes: 0 }
        : await findNews(world, story, o);
    silent = found.failed ? silent + 1 : 0;
    if (found.refused === true) {
      fail('GDELT refused the query');
      continue;
    }
    if (found.failed) {
      fail("GDELT didn't answer");
      continue;
    }
    if (found.news.length === 0) {
      fail(found.spikes === 0 ? 'no coverage spike' : 'no article with the query in its headline');
      continue;
    }
    const markets: BuiltRaw[] = [];
    for (const p of picks) {
      o.log(`  market ${p.market.question.slice(0, 50)}`);
      markets.push(await buildMarket(world, p, found.news, o, report));
    }
    if (markets.every((m) => m.market.fills === 0)) {
      fail('no fills of $500+');
      continue;
    }
    shown.push({
      story,
      out: {
        id: story.id,
        title: story.title,
        name: story.name,
        news: found.news
          .map((n) => n.item)
          .sort((a, b) => (a.firstSeen ?? '').localeCompare(b.firstSeen ?? '')),
      },
      markets,
    });
    report.examined.push({
      name: story.name,
      events: story.events.length,
      volumeUsd: story.volumeUsd,
      shown: true,
      why: null,
    });
  }
  for (const s of stories.slice(MAX_STORIES))
    notShown.push({ name: s.name, why: 'smaller than the top 6' });

  // Labels, in the order wallets first appear in the output.
  const labels = new Labels();
  const outStories: MonthStory[] = shown.map((s) => ({
    ...s.out,
    markets: s.markets.map((b) => ({
      ...b.market,
      freshTrades: b.trades.map((t) => ({
        t: t.t,
        wallet: labels.label(t.wallet),
        side: t.side,
        action: t.action,
        shares: t.shares,
        usd: t.usd,
        walletAgeHours: t.walletAgeHours,
        beforeNews: t.beforeNews,
      })),
    })),
  }));

  const examinedFailed = notShown.filter((n) => n.why !== 'smaller than the top 6');
  const smaller = notShown.filter((n) => n.why === 'smaller than the top 6');
  const why = [
    ...examinedFailed.map((n) => `${n.name}: ${n.why}.`),
    smaller.length > 0
      ? `${smaller.length.toString()} smaller ${smaller.length === 1 ? 'story' : 'stories'} (${smaller
          .slice(0, 6)
          .map((n) => n.name)
          .join(
            ', ',
          )}${smaller.length > 6 ? ', …' : ''}) ranked below the top ${MAX_STORIES.toString()} by volume.`
      : '',
  ]
    .filter((x) => x !== '')
    .join(' ');
  const generated = iso(floorHour(o.asOf));
  const text = ruleText(o.days);
  const data: MonthData = {
    generated,
    rules: {
      ...text,
      refresh: { days: o.days, minEventUsd: MIN_EVENT_USD, maxStories: MAX_STORIES },
    },
    stories: outStories,
    coverage: {
      missing: [...examinedFailed, ...smaller.slice(0, 6)].map((n) => n.name),
      why,
    },
  };
  return { data, report };
}
