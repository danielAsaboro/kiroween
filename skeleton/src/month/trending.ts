/**
 * "Found by rule": the stories the refresh found this month, shown even while
 * their news times are not measured. The shape of fixtures/omens/trending.json,
 * its parser, the drawer's words and its assert. Pure functions only.
 */
import { baselineText } from './baseline.js';
import type { BaselineSummary, BaselineState } from './baseline.js';
import { clock, dayLabel, fmtP, fmtUsd, movedMoney, ms } from './lines.js';
import { MIN_UNUSUAL_USD, verdictOf } from './baseline.js';

export interface TrendFill {
  /** The hour of the fill. */
  t: string;
  /** T1, T2…: never an address, and never the same label as month.json's W1, W2… */
  wallet: string;
  side: 'YES' | 'NO';
  action: 'bought' | 'sold';
  shares: 'YES' | 'NO';
  /** Rounded to $10. */
  usd: number;
  walletAgeHours: number;
}

export interface TrendMarket {
  question: string;
  url: string;
  opened: string;
  status: 'settled' | 'open';
  outcome: 'YES' | 'NO' | null;
  volumeUsd: number;
  /** $500+ fills by anyone inside the window. */
  fills: number;
  /** $500+ fills by fresh wallets inside the window, and their dollars by side. */
  newWallet: { fills: number; towardYes: number; towardNo: number };
  /** The three largest new-wallet fills, largest first. */
  largest: TrendFill[];
  /**
   * The first hour the price had moved 30+ points from where it stood 72 h
   * earlier (toward the outcome when settled): the moment the window is
   * measured before. Null when there was none. Absent in an older file.
   */
  priceMove?: { at: string; from: number; to: number } | null;
  /** New-wallet money and prices in the 72 h before the move, as the hand-checked markets have them. */
  beforeMove?: {
    freshYes72h: number;
    freshNo72h: number;
    pAt72hBefore: number | null;
    pAt1hBefore: number | null;
    marketOpenHoursBefore: number;
  } | null;
  /** The move's window against the market's own earlier 72-hour windows. */
  baseline?: BaselineSummary | null;
}

export interface TrendStory {
  id: string;
  name: string;
  title: string;
  events: number;
  volumeUsd: number;
  markets: TrendMarket[];
}

export interface TrendingData {
  generated: string;
  /** The fills window: the days it covers and where it ends. */
  window: { days: number; from: string; to: string };
  /** Why there are no news times. */
  news: { measured: false; note: string };
  rules: {
    days: number;
    minEventUsd: number;
    maxStories: number;
    candidates: string;
    notNews: string;
    stories: string;
    markets: string;
    fills: string;
    privacy: string;
  };
  stories: TrendStory[];
}

function invalid(why: string): never {
  throw new Error(`trending.json invalid: ${why}`);
}
type Rec = Record<string, unknown>;
const rec = (v: unknown, w: string): Rec =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
    ? (v as Rec)
    : invalid(`${w} must be an object`);
const str = (v: unknown, w: string): string =>
  typeof v === 'string' ? v : invalid(`${w} must be a string`);
const num = (v: unknown, w: string): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : invalid(`${w} must be a number`);
const arr = (v: unknown, w: string): unknown[] =>
  Array.isArray(v) ? v : invalid(`${w} must be an array`);
const side = (v: unknown, w: string): 'YES' | 'NO' =>
  v === 'YES' || v === 'NO' ? v : invalid(`${w} must be YES or NO`);

/** A trending wallet is only ever a label like "T12". */
export const TREND_WALLET = /^T\d+$/;

function fill(v: unknown, w: string): TrendFill {
  const r = rec(v, w);
  const wallet = str(r['wallet'], `${w}.wallet`);
  if (!TREND_WALLET.test(wallet)) invalid(`${w}.wallet must be a label like T1, never an address`);
  const action = r['action'];
  if (action !== 'bought' && action !== 'sold') invalid(`${w}.action must be bought or sold`);
  const s = side(r['side'], `${w}.side`);
  const shares = side(r['shares'], `${w}.shares`);
  if ((action === 'bought') !== (shares === s))
    invalid(`${w}.side disagrees with action and shares`);
  return {
    t: str(r['t'], `${w}.t`),
    wallet,
    side: s,
    action,
    shares,
    usd: num(r['usd'], `${w}.usd`),
    walletAgeHours: num(r['walletAgeHours'], `${w}.walletAgeHours`),
  };
}

const STATES: readonly BaselineState[] = ['none', 'little', 'quiet', 'empty', 'compared'];
const numOrNull = (v: unknown, w: string): number | null =>
  v === null || v === undefined ? null : num(v, w);

function moveOf(m: Rec, w: string): Pick<TrendMarket, 'priceMove' | 'beforeMove' | 'baseline'> {
  if (!('priceMove' in m)) return {};
  const pm = m['priceMove'];
  const bm = m['beforeMove'];
  const bl = m['baseline'];
  const priceMove =
    pm === null || pm === undefined
      ? null
      : (() => {
          const r = rec(pm, `${w}.priceMove`);
          return {
            at: str(r['at'], `${w}.priceMove.at`),
            from: num(r['from'], `${w}.priceMove.from`),
            to: num(r['to'], `${w}.priceMove.to`),
          };
        })();
  const beforeMove =
    bm === null || bm === undefined
      ? null
      : (() => {
          const r = rec(bm, `${w}.beforeMove`);
          return {
            freshYes72h: num(r['freshYes72h'], `${w}.beforeMove.freshYes72h`),
            freshNo72h: num(r['freshNo72h'], `${w}.beforeMove.freshNo72h`),
            pAt72hBefore: numOrNull(r['pAt72hBefore'], `${w}.beforeMove.pAt72hBefore`),
            pAt1hBefore: numOrNull(r['pAt1hBefore'], `${w}.beforeMove.pAt1hBefore`),
            marketOpenHoursBefore: num(
              r['marketOpenHoursBefore'],
              `${w}.beforeMove.marketOpenHoursBefore`,
            ),
          };
        })();
  const baseline =
    bl === null || bl === undefined
      ? null
      : (() => {
          const r = rec(bl, `${w}.baseline`);
          const state = r['state'];
          if (!STATES.includes(state as BaselineState))
            invalid(`${w}.baseline.state is not a baseline state`);
          const v = r['verdict'];
          if (v !== null && v !== 'ordinary' && v !== 'unusual' && v !== 'small')
            invalid(`${w}.baseline.verdict must be ordinary, unusual, small or null`);
          const b = r['busiest'];
          return {
            state: state as BaselineState,
            total: num(r['total'], `${w}.baseline.total`),
            windows: num(r['windows'], `${w}.baseline.windows`),
            below: num(r['below'], `${w}.baseline.below`),
            median: num(r['median'], `${w}.baseline.median`),
            busiest:
              b === null || b === undefined
                ? null
                : (() => {
                    const x = rec(b, `${w}.baseline.busiest`);
                    return {
                      end: str(x['end'], `${w}.baseline.busiest.end`),
                      total: num(x['total'], `${w}.baseline.busiest.total`),
                    };
                  })(),
            share: num(r['share'], `${w}.baseline.share`),
            verdict: v as 'ordinary' | 'unusual' | 'small' | null,
          };
        })();
  if ((priceMove === null) !== (beforeMove === null))
    invalid(`${w}: a price move needs its window, and a window its move`);
  return { priceMove, beforeMove, baseline };
}

function market(v: unknown, w: string): TrendMarket {
  const m = rec(v, w);
  const status = m['status'];
  if (status !== 'settled' && status !== 'open') invalid(`${w}.status must be settled or open`);
  const o = m['outcome'];
  const nw = rec(m['newWallet'], `${w}.newWallet`);
  return {
    question: str(m['question'], `${w}.question`),
    url: str(m['url'], `${w}.url`),
    opened: str(m['opened'], `${w}.opened`),
    status,
    outcome: o === null || o === undefined ? null : side(o, `${w}.outcome`),
    volumeUsd: num(m['volumeUsd'], `${w}.volumeUsd`),
    fills: num(m['fills'], `${w}.fills`),
    newWallet: {
      fills: num(nw['fills'], `${w}.newWallet.fills`),
      towardYes: num(nw['towardYes'], `${w}.newWallet.towardYes`),
      towardNo: num(nw['towardNo'], `${w}.newWallet.towardNo`),
    },
    largest: arr(m['largest'], `${w}.largest`).map((x, i) =>
      fill(x, `${w}.largest[${i.toString()}]`),
    ),
    ...moveOf(m, w),
  };
}

/** Check the shape of a parsed trending.json. Throws `trending.json invalid: …`. */
export function parseTrending(raw: unknown): TrendingData {
  const root = rec(raw, 'root');
  const win = rec(root['window'], 'window');
  const news = rec(root['news'], 'news');
  if (news['measured'] !== false)
    invalid('news.measured must be false: this file has no news times');
  const r = rec(root['rules'], 'rules');
  const text = (k: string): string => str(r[k], `rules.${k}`);
  return {
    generated: str(root['generated'], 'generated'),
    window: {
      days: num(win['days'], 'window.days'),
      from: str(win['from'], 'window.from'),
      to: str(win['to'], 'window.to'),
    },
    news: { measured: false, note: str(news['note'], 'news.note') },
    rules: {
      days: num(r['days'], 'rules.days'),
      minEventUsd: num(r['minEventUsd'], 'rules.minEventUsd'),
      maxStories: num(r['maxStories'], 'rules.maxStories'),
      candidates: text('candidates'),
      notNews: text('notNews'),
      stories: text('stories'),
      markets: text('markets'),
      fills: text('fills'),
      privacy: text('privacy'),
    },
    stories: arr(root['stories'], 'stories').map((v, i) => {
      const w = `stories[${i.toString()}]`;
      const s = rec(v, w);
      return {
        id: str(s['id'], `${w}.id`),
        name: str(s['name'], `${w}.name`),
        title: str(s['title'], `${w}.title`),
        events: num(s['events'], `${w}.events`),
        volumeUsd: num(s['volumeUsd'], `${w}.volumeUsd`),
        markets: arr(s['markets'], `${w}.markets`).map((m, j) =>
          market(m, `${w}.markets[${j.toString()}]`),
        ),
      };
    }),
  };
}

const plural = (n: number, one: string, many: string): string =>
  `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

/** "$54.6M", "$700k": a volume, short. */
export function bigUsd(v: number): string {
  if (v >= 1e9) return `$${(v / 1e9).toFixed(1)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  return fmtUsd(v);
}

/** The rule in one line, for the rail: from the file's own numbers. */
export function trendRule(d: TrendingData): string {
  return `Polymarket events opened in the last ${d.rules.days.toString()} days with ${fmtUsd(d.rules.minEventUsd)}+ traded, grouped by shared tags.`;
}

/** Under a story's name in the rail: "10 events · $54.6M". */
export const trendMeta = (s: TrendStory): string =>
  `${plural(s.events, 'event', 'events')} · ${bigUsd(s.volumeUsd)}`;

/** Why there is no window before the news: the drawer's status line. */
export function trendStatus(d: TrendingData): string {
  const measured = d.stories.some((s) => s.markets.some((m) => 'priceMove' in m));
  return measured
    ? `News time not measured (${d.news.note} on ${dayLabel(ms(d.generated))}); measured against the first big price move instead.`
    : `News time not measured yet: ${d.news.note} on ${dayLabel(ms(d.generated))}. Without it there is no before-the-news window, so this shows where new money went, not when.`;
}

/** "Nov 13, 09:00 UTC" */
const at = (iso: string): string => `${dayLabel(ms(iso))}, ${clock(ms(iso))} UTC`;

/**
 * The window before the market's first big price move, in the hand-checked
 * markets' words: "The price moved from 12% to 61% by Nov 13, 09:00 UTC. In
 * the 72 h before, new-wallet fills moved $X toward YES and $Y toward NO."
 * Null for an older file that has no price moves.
 */
export function trendMoveLine(m: TrendMarket): string | null {
  if (!('priceMove' in m)) return null;
  const pm = m.priceMove ?? null;
  const bm = m.beforeMove ?? null;
  if (pm === null || bm === null)
    return 'The price never moved 30 points within 72 hours, so there is no moment to measure before.';
  return `The price moved from ${fmtP(pm.from)} to ${fmtP(pm.to)} by ${at(pm.at)}. In the 72 h before, ${movedMoney(bm)}.`;
}

/** The baseline sentence of the move's window, with "Ordinary / Unusual for this market". */
export function trendBaselineLine(m: TrendMarket): string | null {
  return m.baseline === undefined || m.baseline === null ? null : baselineText(m.baseline);
}

/**
 * The line at the top of the list: "Of 14 rule-found markets with a big price
 * move, 1 had new-wallet money that was unusual for the market in the 72 h
 * before it." Unusual is the hand-checked markets' UNUSUAL_SHARE. Null for an
 * older file.
 */
export function trendSummary(d: TrendingData): string | null {
  const all = d.stories.flatMap((s) => s.markets);
  if (!all.some((m) => 'priceMove' in m)) return null;
  const moved = all.filter((m) => m.priceMove !== null && m.priceMove !== undefined);
  // The word follows from the numbers, the same way as on the hand-checked markets.
  const word = (m: TrendMarket): string | null =>
    m.baseline?.state === 'compared' ? verdictOf(m.baseline.share, m.baseline.total) : null;
  const unusual = moved.filter((m) => word(m) === 'unusual').length;
  const small = moved.filter((m) => word(m) === 'small').length;
  const little = moved.filter((m) => m.baseline?.state === 'little').length;
  const under =
    small === 0
      ? ''
      : `; ${small.toString()} beat their history on under ${fmtUsd(MIN_UNUSUAL_USD)}`;
  const head = `Of ${plural(moved.length, 'rule-found market', 'rule-found markets')} with a big price move, ${unusual.toString()} had new-wallet money that was unusual for the market in the 72 h before it${under}.`;
  return little === 0 ? head : `${head} ${little.toString()} had too little history to compare.`;
}

/** A market's line of counts: "$13.3M traded · 1,015 fills of $500+ in the last 30 days · 126 from new wallets". */
export function trendCounts(m: TrendMarket, days: number): string {
  const fills =
    m.fills === 0
      ? `no fills of $500+ in the last ${days.toString()} days`
      : `${plural(m.fills, 'fill', 'fills')} of $500+ in the last ${days.toString()} days · ${m.newWallet.fills === 0 ? 'none' : m.newWallet.fills.toLocaleString('en-US')} from new wallets`;
  return `${bigUsd(m.volumeUsd)} traded · ${fills}`;
}

/** "New-wallet fills moved $25k toward YES and $26k toward NO." or "No new-wallet fills." */
export function trendMoney(m: TrendMarket, days?: number): string {
  // With a window before a move above it, this line says it covers all the days.
  const over = days === undefined ? '' : `Over the ${days.toString()} days, `;
  return m.newWallet.fills === 0
    ? `${over === '' ? 'No' : `${over}no`} new-wallet fills.`
    : `${over}${over === '' ? 'New' : 'new'}-wallet fills moved ${fmtUsd(m.newWallet.towardYes)} toward YES and ${fmtUsd(m.newWallet.towardNo)} toward NO.`;
}

/** How a market stands: a fact from Polymarket, not a verdict. */
export const trendState = (m: TrendMarket): string =>
  m.status === 'settled' && m.outcome !== null ? `Settled ${m.outcome}.` : 'Still open.';

/** "Sold NO $16k → YES" */
export const fillDid = (f: TrendFill): string =>
  `${f.action === 'bought' ? 'Bought' : 'Sold'} ${f.shares} ${fmtUsd(f.usd)} → ${f.side}`;

/** The story's own totals, added up from its markets. */
export function storyTotals(s: TrendStory): {
  fills: number;
  newFills: number;
  towardYes: number;
  towardNo: number;
} {
  return s.markets.reduce(
    (t, m) => ({
      fills: t.fills + m.fills,
      newFills: t.newFills + m.newWallet.fills,
      towardYes: t.towardYes + m.newWallet.towardYes,
      towardNo: t.towardNo + m.newWallet.towardNo,
    }),
    { fills: 0, newFills: 0, towardYes: 0, towardNo: 0 },
  );
}

/**
 * The assert "Trending fills sum to their totals": for every market, the
 * largest new-wallet fills are no more than its new-wallet totals by side
 * (within $10 a fill), there are no more of them than its new-wallet fills,
 * which are no more than all its fills; and each is in order, largest first.
 */
export function trendingOk(d: TrendingData): boolean {
  return d.stories.every((s) =>
    s.markets.every((m) => {
      const yes = m.largest.filter((f) => f.side === 'YES').reduce((n, f) => n + f.usd, 0);
      const no = m.largest.filter((f) => f.side === 'NO').reduce((n, f) => n + f.usd, 0);
      const slack = 10 * m.largest.length;
      const ordered = m.largest.every((f, i) => i === 0 || (m.largest[i - 1]?.usd ?? 0) >= f.usd);
      return (
        yes <= m.newWallet.towardYes + slack &&
        no <= m.newWallet.towardNo + slack &&
        m.largest.length <= Math.min(3, m.newWallet.fills) &&
        m.newWallet.fills <= m.fills &&
        ordered
      );
    }),
  );
}
