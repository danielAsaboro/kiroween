/**
 * `pnpm month:refresh --no-news`: discovery, grouping, markets, fills and fresh
 * wallets, with no news times. GDELT is not asked. The output is
 * fixtures/omens/trending.json; month.json is not touched.
 */
import type { TrendingData, TrendMarket, TrendStory } from '../../skeleton/src/month/trending.js';
import { type World, fillOf, settlement } from './build.js';
import {
  type GammaEvent,
  groupStories,
  keepEvents,
  normalizeEvent,
  pickMarkets,
  tagCounts,
  topStories,
} from './discover.js';
import { baseline, summarize } from '../../skeleton/src/month/baseline.js';
import type { MonthMarket } from '../../skeleton/src/month/types.js';
import { type Fill, HOUR, bigMove, buildRows, floorHour, iso, priceRows } from './market.js';
import { MOVE_RULE } from './rules.js';
import { Labels } from './privacy.js';
import { FILL_MIN_USD, MAX_STORIES, MIN_EVENT_USD, ruleText } from './rules.js';

/** What a --no-news run asks of the world: Polymarket only, never GDELT. */
export type TrendWorld = Pick<World, 'events' | 'fills' | 'firstActivity' | 'prices'>;

const DAY = 24 * HOUR;
/** Why there are no news times, as the board says it. A --no-news run is the one made when GDELT refuses. */
export const NO_NEWS_NOTE = "GDELT didn't answer";

export interface TrendOptions {
  days: number;
  asOf: number;
  log: (line: string) => void;
}

export async function buildTrending(world: TrendWorld, o: TrendOptions): Promise<TrendingData> {
  const from = floorHour(o.asOf - o.days * DAY);
  const to = floorHour(o.asOf);
  const startMin = new Date(from).toISOString().replace('.000Z', 'Z');
  const got = await world.events(startMin);
  if (!got.ok) throw new Error(`Gamma did not answer: ${got.error}`);
  const all = got.value
    .map(normalizeEvent)
    .filter((e): e is GammaEvent => e !== null && Date.parse(e.startDate) <= o.asOf);
  const stories = topStories(groupStories(keepEvents(all), tagCounts(all)));
  o.log(`events ${all.length.toString()}, stories ${stories.length.toString()}`);

  // Labels in the order wallets first appear in the output.
  const labels = new Labels('T');
  const out: TrendStory[] = [];
  for (const story of stories) {
    o.log(`story ${story.name}`);
    const markets: TrendMarket[] = [];
    for (const { event, market: m } of pickMarkets(story)) {
      const opened = Date.parse(m.opened);
      const { outcome, settledAt } = settlement(m);
      const start = Math.max(floorHour(opened), from);
      const end = Math.min(settledAt === null ? Infinity : floorHour(settledAt), to);
      const fillsGot = await world.fills(m.conditionId, FILL_MIN_USD, start / 1000);
      const fills = (fillsGot.ok ? fillsGot.value : [])
        .map(fillOf)
        .filter((f): f is Fill => f !== null);
      const inWindow = fills.filter((f) => {
        const h = floorHour(f.sec * 1000);
        return h >= start && h <= end;
      });
      const first = new Map<string, number>();
      for (const w of new Set(inWindow.map((f) => f.wallet))) {
        const a = await world.firstActivity(w);
        if (a.ok && a.value !== null) first.set(w, a.value);
      }
      // Hourly prices over the same window, and the first big move in it.
      const yesToken = m.tokens[0] as string;
      const priceGot =
        end >= start ? await world.prices(yesToken, start / 1000, (end + HOUR) / 1000) : null;
      const prices = priceGot?.ok === true ? priceRows(priceGot.value, start, end) : [];
      const move = bigMove(prices, outcome);
      const rows =
        end >= start
          ? buildRows({
              window: { start, end },
              anchor: move?.at ?? null,
              opened,
              fills: inWindow,
              firstActivity: first,
              prices,
            })
          : { fills: 0, trades: [], hourly: [], beforeNews: null };
      // The baseline, measured exactly as for the hand-checked markets: the move is the anchor.
      const asMarket = {
        opened: iso(floorHour(opened)),
        anchor:
          move === null
            ? null
            : { at: iso(move.at), kind: 'price', gdeltAt: null, moveRule: MOVE_RULE },
        beforeNews: rows.beforeNews,
        hourly: rows.hourly,
      } as unknown as MonthMarket;
      const base = move === null ? null : summarize(baseline(asMarket));
      const yes = rows.hourly.reduce((n, r) => n + r.freshYes, 0);
      const no = rows.hourly.reduce((n, r) => n + r.freshNo, 0);
      const largest = [...rows.trades]
        .sort((a, b) => b.usd - a.usd || Date.parse(a.t) - Date.parse(b.t))
        .slice(0, 3);
      markets.push({
        question: m.question,
        url: `https://polymarket.com/event/${event.slug}`,
        opened: iso(floorHour(opened)),
        status: outcome === null ? 'open' : 'settled',
        outcome,
        volumeUsd: Math.round(m.volumeUsd),
        fills: rows.fills,
        newWallet: {
          fills: rows.trades.length,
          towardYes: Math.round(yes * 100) / 100,
          towardNo: Math.round(no * 100) / 100,
        },
        // A market without prices says nothing about a move, rather than that there was none.
        ...(priceGot?.ok === true
          ? {
              priceMove: move === null ? null : { at: iso(move.at), from: move.from, to: move.to },
              beforeMove: move === null ? null : rows.beforeNews,
              baseline: base,
            }
          : {}),
        largest: largest.map((t) => ({
          t: t.t,
          wallet: labels.label(t.wallet),
          side: t.side,
          action: t.action,
          shares: t.shares,
          usd: t.usd,
          walletAgeHours: t.walletAgeHours,
        })),
      });
    }
    out.push({
      id: story.id,
      name: story.name,
      title: story.title,
      events: story.events.length,
      volumeUsd: Math.round(story.volumeUsd),
      markets,
    });
  }
  const text = ruleText(o.days);
  return {
    generated: iso(to),
    window: { days: o.days, from: iso(from), to: iso(to) },
    news: { measured: false, note: NO_NEWS_NOTE },
    rules: {
      days: o.days,
      minEventUsd: MIN_EVENT_USD,
      maxStories: MAX_STORIES,
      candidates: text.candidates,
      notNews: text.notNews,
      stories: text.stories,
      markets: text.markets,
      fills: `Fills are $${FILL_MIN_USD.toString()} or more in the last ${o.days.toString()} days (or since the market opened), by any wallet; a new wallet is one whose first Polymarket activity was within 7 days before the fill.`,
      privacy:
        'Wallets are labelled T1, T2… in order of first appearance, apart from the W labels of the stories above; no address is stored. Times are rounded to the hour and dollars to $10.',
    },
    stories: out,
  };
}
