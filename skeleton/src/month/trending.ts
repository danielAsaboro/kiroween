/**
 * "Found by rule": the stories the refresh found this month, shown even while
 * their news times are not measured. The shape of fixtures/omens/trending.json,
 * its parser, the drawer's words and its assert. Pure functions only.
 */
import { dayLabel, fmtUsd, ms } from './lines.js';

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
  return `News time not measured yet: ${d.news.note} on ${dayLabel(ms(d.generated))}. Without it there is no before-the-news window, so this shows where new money went, not when.`;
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
export function trendMoney(m: TrendMarket): string {
  return m.newWallet.fills === 0
    ? 'No new-wallet fills.'
    : `New-wallet fills moved ${fmtUsd(m.newWallet.towardYes)} toward YES and ${fmtUsd(m.newWallet.towardNo)} toward NO.`;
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
