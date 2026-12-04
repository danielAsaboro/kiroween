/**
 * The trades behind the totals, in words. Pure functions over month.json.
 * Wallets are labels (W1, W2…) and nothing here ever holds an address. These are
 * patterns in the data, not claims about who a wallet is or what it knew.
 */
import { fmtUsd, ms, seenAt } from './lines.js';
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

/** "under an hour", "3 hours", "4 days": a wallet's age for a table. */
export function ageLabel(hours: number): string {
  if (hours < 1) return 'under an hour';
  if (hours < 2) return '1 hour';
  if (hours < 48) return `${Math.floor(hours).toString()} hours`;
  return `${Math.floor(hours / 24).toString()} days`;
}

/** "4-day-old", "3-hour-old", "under-an-hour-old": a wallet's age before a noun. */
export function ageAdjective(hours: number): string {
  if (hours < 1) return 'under-an-hour-old';
  if (hours < 48) return `${Math.floor(hours).toString()}-hour-old`;
  return `${Math.floor(hours / 24).toString()}-day-old`;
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
 * A plain header for a wallet, built from its trades:
 * "W73: 4 trades on 3 markets in 1 story, all NO. First seen 70 h before its first one here."
 */
export function walletHeader(data: MonthData, wallet: string): string | null {
  const trades = walletTrades(data, wallet);
  const first = trades[0];
  if (first === undefined) return null;
  const markets = new Set(trades.map((x) => x.marketId)).size;
  const stories = new Set(trades.map((x) => x.storyId)).size;
  const yes = trades.filter((x) => x.side === 'YES').length;
  const no = trades.length - yes;
  const sides =
    no === 0
      ? 'all toward YES'
      : yes === 0
        ? 'all toward NO'
        : `${yes.toString()} toward YES, ${no.toString()} toward NO`;
  const age =
    first.walletAgeHours < 1 ? 'under an hour' : `${Math.round(first.walletAgeHours).toString()} h`;
  // The bare noun is one of the advice words the board never prints, so a single one is a "fill".
  const count = trades.length === 1 ? '1 fill' : `${trades.length.toString()} trades`;
  const when = trades.length === 1 ? 'before it' : 'before its first one here';
  return `${wallet}: ${count} on ${plural(markets, 'market', 'markets')} in ${plural(stories, 'story', 'stories')}, ${sides}. First seen ${age} ${when}.`;
}

/** One line under the before-the-news lines, and the wallet it belongs to. */
export interface Notable {
  kind: 'largest' | 'young' | 'repeat';
  text: string;
  wallet: string;
  /** The earliest time the line can be shown: when the news it mentions is first seen. Null when there is no such time. */
  at: number | null;
}

const plural2 = (n: number, one: string): string => `${n.toString()} ${one}${n === 1 ? '' : 's'}`;

/** A span of hours in the words a line uses: "3 h" up to two days, then whole days. */
function spanWords(hours: number): string {
  return hours < 48 ? `${Math.round(hours).toString()} h` : plural2(Math.round(hours / 24), 'day');
}

/** How long after its first activity a wallet was: "6 minutes", "3 h", "4 days". */
function afterFirst(ageHours: number): string {
  if (ageHours < 0.05) return 'at its first activity';
  if (ageHours < 1)
    return `${plural2(Math.round(ageHours * 60), 'minute')} after its first activity`;
  return `${spanWords(ageHours)} after its first activity`;
}

/**
 * What a fill did, from its own words: "bought $5k of YES", or "sold $16k of NO
 * it bought 5 days earlier, 6 minutes after its first activity" when the same
 * wallet's earlier rows on this market hold the purchase of those shares.
 */
export function didPhrase(tx: FreshTrade, market: MonthMarket): string {
  const base = `${tx.action} ${fmtUsd(tx.usd)} of ${tx.shares}`;
  if (tx.action !== 'sold') return base;
  const entry = market.freshTrades
    .filter(
      (r) =>
        r.wallet === tx.wallet &&
        r.action === 'bought' &&
        r.shares === tx.shares &&
        ms(r.t) < ms(tx.t),
    )
    .sort((p, q) => ms(p.t) - ms(q.t))[0];
  if (entry === undefined) return base;
  const gap = spanWords((ms(tx.t) - ms(entry.t)) / 3_600_000);
  return `${base} it bought ${gap} earlier, ${afterFirst(entry.walletAgeHours)}`;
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
    out.push({
      kind: 'largest',
      text: `${hours.toString()} h before ${refOf(market)}, a ${ageAdjective(tx.walletAgeHours)} wallet ${didPhrase(tx, market)}.`,
      wallet: tx.wallet,
      at,
    });
  }

  const young = biggest(before.filter((b) => b.tx.walletAgeHours < YOUNG_HOURS && b !== first));
  if (young !== undefined) {
    const { tx, market, hours, at } = young;
    const age =
      tx.walletAgeHours < 1
        ? 'under an hour old'
        : `${Math.floor(tx.walletAgeHours).toString()} hours old`;
    out.push({
      kind: 'young',
      text: `A wallet ${age} ${didPhrase(tx, market)}${didPhrase(tx, market).includes(' earlier, ') ? ',' : ''} ${hours.toString()} h before ${refOf(market)}.`,
      wallet: tx.wallet,
      at,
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
    });
  }
  return out.slice(0, MAX_NOTABLE);
}
