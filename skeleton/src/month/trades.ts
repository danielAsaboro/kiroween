/**
 * The trades behind the totals, in words. Pure functions over month.json.
 * Wallets are labels (W1, W2…) and nothing here ever holds an address. These are
 * patterns in the data, not claims about who a wallet is or what it knew.
 */
import { dayLabel, fmtUsd, ms, seenAt } from './lines.js';
import type { FreshTrade, MonthData, MonthMarket, MonthStory } from './types.js';

/** A wallet under this many hours old is called out when it trades before the news. */
export const YOUNG_HOURS = 24;
/** One wallet on at least this many of a story's markets is called out. */
export const REPEAT_MARKETS = 3;
/** The most lines under a story's before-the-news lines. */
export const MAX_NOTABLE = 3;

/** Words the generated text on this board never uses: they say what a wallet is, which the data cannot. */
export const BANNED =
  /\b(insider|insiders|knew|cheat|cheats|cheating|fraud|fraudulent|suspicious|manipulation|manipulated)\b/i;

/** The trades of a market that happened by time `t`, oldest first. */
export function tradesOf(market: MonthMarket, t: number = Infinity): FreshTrade[] {
  return market.freshTrades
    .filter((x) => ms(x.t) <= t)
    .sort((a, b) => ms(a.t) - ms(b.t) || a.wallet.localeCompare(b.wallet, 'en', { numeric: true }));
}

/**
 * The one formatter for a wallet's age on this board: whole hours up to two
 * days, then whole days, rounded down so an age never reads longer than it is.
 */
function agePart(hours: number): { n: number; unit: 'hour' | 'day' } | null {
  if (hours < 1) return null;
  if (hours < 48) return { n: Math.floor(hours), unit: 'hour' };
  return { n: Math.floor(hours / 24), unit: 'day' };
}

/** "under an hour", "1 hour", "3 hours", "4 days". */
export function ageLabel(hours: number): string {
  const p = agePart(hours);
  if (p === null) return 'under an hour';
  return `${p.n.toString()} ${p.unit}${p.n === 1 ? '' : 's'}`;
}

/** "4-day-old", "3-hour-old", "under-an-hour-old": the same age before a noun. */
export function ageAdjective(hours: number): string {
  const p = agePart(hours);
  return p === null ? 'under-an-hour-old' : `${p.n.toString()}-${p.unit}-old`;
}

/** The wallet labels on the board, in order of first appearance as W1, W2…. */
export function walletsOf(data: MonthData): string[] {
  const seen = new Set<string>();
  for (const s of data.stories)
    for (const m of s.markets) for (const x of m.freshTrades) seen.add(x.wallet);
  return [...seen].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
}

export interface WalletTrade extends FreshTrade {
  storyId: string;
  marketId: string;
  question: string;
  /** The reference of this fill's market: the first report or the price jump. */
  ref: string;
}

const refOf = (m: MonthMarket): string =>
  m.anchor?.kind === 'price' ? 'the price jump' : 'the first report';

/** Every fill a wallet label made on this board, oldest first. */
export function walletTrades(data: MonthData, wallet: string): WalletTrade[] {
  const out: WalletTrade[] = [];
  for (const s of data.stories) {
    for (const m of s.markets) {
      for (const x of m.freshTrades) {
        if (x.wallet === wallet)
          out.push({ ...x, storyId: s.id, marketId: m.id, question: m.question, ref: refOf(m) });
      }
    }
  }
  return out.sort((a, b) => ms(a.t) - ms(b.t));
}

const plural = (n: number, one: string, many: string): string =>
  `${n.toString()} ${n === 1 ? one : many}`;

/**
 * A plain header for a wallet, built from its fills:
 * "W73: 4 fills on 3 markets, all toward NO. Its first Polymarket activity was
 * 2 days before its first fill here."
 */
export function walletHeader(data: MonthData, wallet: string): string | null {
  const fills = walletTrades(data, wallet);
  const first = fills[0];
  if (first === undefined) return null;
  const markets = new Set(fills.map((x) => x.marketId)).size;
  const stories = new Set(fills.map((x) => x.storyId)).size;
  const yes = fills.filter((x) => x.side === 'YES').length;
  const no = fills.length - yes;
  const one = fills.length === 1;
  const sides =
    no === 0
      ? `${one ? '' : 'all '}toward YES`
      : yes === 0
        ? `${one ? '' : 'all '}toward NO`
        : `${yes.toString()} toward YES and ${no.toString()} toward NO`;
  const where = `${plural(markets, 'market', 'markets')}${stories > 1 ? ` in ${stories.toString()} stories` : ''}`;
  const fill = one ? 'this fill' : 'its first fill here';
  return `${wallet}: ${plural(fills.length, 'fill', 'fills')} on ${where}, ${sides}. Its first Polymarket activity was ${ageLabel(first.walletAgeHours)} before ${fill}.`;
}

/** One line under the before-the-news lines, and the wallet it belongs to. */
export interface Notable {
  kind: 'largest' | 'young' | 'repeat';
  text: string;
  wallet: string;
  /** The earliest time the line can be shown: when the news it mentions is first seen. Null when there is no such time. */
  at: number | null;
  /** The wallet's age at the fill the line is about, in hours. Null when the line is about several fills. */
  ageHours: number | null;
  /** The earlier purchase the line names, if it names one. */
  boughtAt: string | null;
  /** The fill the line is about. */
  fillAt: string | null;
}

/** What a fill did, in words, and the earlier purchase the words name (when they name one). */
export interface Did {
  text: string;
  boughtAt: string | null;
}

/**
 * What a fill did, from its own words: "bought $5k of YES", or "sold $16k of NO
 * it had bought on Nov 18, under an hour after its first activity" when the
 * same wallet's earlier rows on this market hold the purchase of those shares.
 * The purchase is named by its date, never by a duration from it, so the line
 * cannot say a wallet bought something before it existed. A purchase that the
 * wallet's own age puts before its first activity is not named.
 */
export function didPhrase(tx: FreshTrade, market: MonthMarket): Did {
  const base = `${tx.action} ${fmtUsd(tx.usd)} of ${tx.shares}`;
  if (tx.action !== 'sold') return { text: base, boughtAt: null };
  // The wallet's first activity, from this fill's own age. Times are rounded to the hour.
  const firstActivity = ms(tx.t) - tx.walletAgeHours * 3_600_000;
  const entry = market.freshTrades
    .filter(
      (r) =>
        r.wallet === tx.wallet &&
        r.action === 'bought' &&
        r.shares === tx.shares &&
        ms(r.t) < ms(tx.t) &&
        ms(r.t) >= firstActivity - 3_600_000,
    )
    .sort((p, q) => ms(p.t) - ms(q.t))[0];
  if (entry === undefined) return { text: base, boughtAt: null };
  return {
    text: `${base} it had bought on ${dayLabel(ms(entry.t))}, ${ageLabel(entry.walletAgeHours)} after its first activity`,
    boughtAt: entry.t,
  };
}

interface Before {
  tx: FreshTrade;
  market: MonthMarket;
  hours: number;
  at: number | null;
}

/**
 * What stands out in a story, from rules over the trades inside the 72 h before
 * the news. Each rule gives at most one line and only when it fires; at most
 * MAX_NOTABLE lines in all, each linked to a wallet.
 */
export function notable(story: MonthStory, data: MonthData): Notable[] {
  const before: Before[] = [];
  for (const m of story.markets) {
    const a = m.anchor;
    if (a === null) continue;
    for (const x of m.freshTrades) {
      if (!x.beforeNews) continue;
      const hours = Math.round((ms(a.at) - ms(x.t)) / 3_600_000);
      if (hours < 0 || hours > data.rules.windowHours) continue;
      before.push({ tx: x, market: m, hours, at: seenAt(story, m) });
    }
  }
  const biggest = (list: Before[]): Before | undefined =>
    [...list].sort((p, q) => q.tx.usd - p.tx.usd || ms(p.tx.t) - ms(q.tx.t))[0];

  const out: Notable[] = [];
  const first = biggest(before);
  if (first !== undefined) {
    const { tx, market, hours, at } = first;
    const did = didPhrase(tx, market);
    out.push({
      kind: 'largest',
      text: `${hours.toString()} h before ${refOf(market)}, a ${ageAdjective(tx.walletAgeHours)} wallet ${did.text}.`,
      wallet: tx.wallet,
      at,
      ageHours: tx.walletAgeHours,
      boughtAt: did.boughtAt,
      fillAt: tx.t,
    });
  }

  const young = biggest(before.filter((b) => b.tx.walletAgeHours < YOUNG_HOURS && b !== first));
  if (young !== undefined) {
    const { tx, market, hours, at } = young;
    const did = didPhrase(tx, market);
    // With a purchase named in the line, a comma keeps the time from reading as part of it.
    const comma = did.boughtAt === null ? '' : ',';
    out.push({
      kind: 'young',
      text: `A wallet ${ageLabel(tx.walletAgeHours)} old ${did.text}${comma} ${hours.toString()} h before ${refOf(market)}.`,
      wallet: tx.wallet,
      at,
      ageHours: tx.walletAgeHours,
      boughtAt: did.boughtAt,
      fillAt: tx.t,
    });
  }

  // One wallet on several of the story's markets.
  const byWallet = new Map<string, { markets: Set<string>; yes: number; no: number }>();
  for (const m of story.markets) {
    for (const x of m.freshTrades) {
      const w = byWallet.get(x.wallet) ?? { markets: new Set<string>(), yes: 0, no: 0 };
      w.markets.add(m.id);
      if (x.side === 'YES') w.yes++;
      else w.no++;
      byWallet.set(x.wallet, w);
    }
  }
  const repeat = [...byWallet]
    .filter(([, w]) => w.markets.size >= REPEAT_MARKETS)
    .sort(
      (p, q) =>
        q[1].markets.size - p[1].markets.size ||
        q[1].yes + q[1].no - p[1].yes - p[1].no ||
        p[0].localeCompare(q[0], 'en', { numeric: true }),
    )[0];
  if (repeat !== undefined) {
    const [wallet, w] = repeat;
    const side = w.no === 0 ? 'YES' : w.yes === 0 ? 'NO' : null;
    const where = `${w.markets.size.toString()} of the ${story.markets.length.toString()} markets`;
    const times = story.markets
      .filter((m) => w.markets.has(m.id))
      .map((m) => seenAt(story, m))
      .filter((t): t is number => t !== null);
    out.push({
      kind: 'repeat',
      text:
        side === null
          ? `One new wallet’s fills moved toward both sides across ${where}.`
          : `One new wallet’s fills moved toward ${side} on ${where}.`,
      wallet,
      at: times.length === 0 ? null : Math.min(...times),
      ageHours: null,
      boughtAt: null,
      fillAt: null,
    });
  }
  return out.slice(0, MAX_NOTABLE);
}
