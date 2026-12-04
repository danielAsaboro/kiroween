/** The shape of fixtures/omens/month.json. */

export interface MonthRules {
  /** A fill counts at this many dollars or more. */
  fillMinUsd: number;
  /** A wallet is fresh when its first Polymarket activity was within this many days before the fill. */
  freshDays: number;
  /** The window before the news, in hours. */
  windowHours: number;
  /** In words: how the anchor time is chosen. */
  anchor: string;
  /** In words: what one row of `freshTrades` is. Absent in older files. */
  freshTrades?: string;
  /** The rules the refresh applied, each as a plain sentence. Absent in files that were picked by hand. */
  candidates?: string;
  notNews?: string;
  stories?: string;
  markets?: string;
  news?: string;
  privacy?: string;
  /** The numbers of the refresh, for the line above the stories. */
  refresh?: { days: number; minEventUsd: number; maxStories: number };
}

export interface NewsSource {
  domain: string;
  title: string;
  url: string;
}

export interface NewsItem {
  id: string;
  label: string;
  /** GDELT's first-seen time. Null when GDELT has none. */
  firstSeen: string | null;
  source: NewsSource | null;
}

export interface Anchor {
  at: string;
  /** What set the anchor: GDELT's first-seen time, or the price jumping first. */
  kind: 'gdelt' | 'price';
  gdeltAt: string | null;
  /** The move that counts as a jump, as a fraction (0.3 is 30 points). */
  moveRule: number;
}

export interface BeforeNews {
  freshYes72h: number;
  freshNo72h: number;
  pAt72hBefore: number | null;
  pAt1hBefore: number | null;
  pAt24hAfter: number | null;
  marketOpenHoursBefore: number;
}

export interface HourRow {
  t: string;
  p: number | null;
  freshYes: number;
  freshNo: number;
}

/**
 * One $500-or-more fill by a fresh wallet. The wallet is an arbitrary label
 * (W1, W2…), stable across the whole board. Times are rounded to the hour and
 * dollars to $10. There is never an address.
 */
export interface FreshTrade {
  t: string;
  wallet: string;
  /** The direction of exposure: bought YES or sold NO is YES; bought NO or sold YES is NO. */
  side: 'YES' | 'NO';
  /** What was done, and to which shares. */
  action: 'bought' | 'sold';
  shares: 'YES' | 'NO';
  usd: number;
  walletAgeHours: number;
  /** True when the fill is inside the 72 h before the market's anchor. */
  beforeNews: boolean;
}

export interface MonthMarket {
  id: string;
  slug: string;
  question: string;
  /** The news item this market is measured against. */
  news: string | null;
  opened: string;
  status: 'settled' | 'open';
  outcome: 'YES' | 'NO' | null;
  settledAt: string | null;
  volumeUsd: number;
  fills: number;
  url: string;
  anchor: Anchor | null;
  beforeNews: BeforeNews | null;
  /** The fresh-wallet trades behind the totals. Empty when there are none. */
  freshTrades: FreshTrade[];
  hourly: HourRow[];
}

export interface MonthStory {
  id: string;
  title: string;
  /** The story's short name, from its most common rare tag. Absent in older files. */
  name?: string;
  news: NewsItem[];
  markets: MonthMarket[];
}

export interface MonthData {
  generated: string;
  rules: MonthRules;
  stories: MonthStory[];
  coverage: { missing: string[]; why: string };
}
