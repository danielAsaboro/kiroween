// Types for board-data.json and grader public API

export interface WalkForwardRow {
  t: string;
  market: string;
  pMarket: number;
  m1: number;
  m2w: number;
  /** Market + tankers + fresh wallets (the model in use). */
  m2: number;
  /** Market + tankers. */
  m2t: number;
  y: 0 | 1;
  /** Tanker z-score that week; null when the count was missing. */
  T?: number | null;
  /** Fresh-wallet YES dollars in the trailing 72 h. */
  wUsd?: number;
}

/** Where a tell fires: a walk-forward field and the value it must reach. */
export interface FireLine {
  field: 'T' | 'wUsd';
  atLeast: number;
}

export interface MarketEntry {
  id: string;
  question: string;
  outcome: 0 | 1;
}

export interface TellRecord {
  rule?: string;
  verdict: 'killed' | 'pending' | 'collecting' | 'graded';
  hits?: number;
  misses?: number;
  falseAlarms?: number;
  pYesGivenFired?: number;
  baseRate?: number;
  /** [point, lo90, hi90] */
  shrunkWeight?: [number, number, number];
  /** [point, lo90, hi90] */
  deltaBrier?: [number, number, number];
  why?: string;
  leadsPrice?: string;
}

/** One hour of the lead-question replay, as written by the grader pipeline. */
export interface ReplayHour {
  hour: string;
  market: number;
  fused: number;
  gap: number;
  fresh_wallet_usd_72h: number;
  wallet_fired: boolean;
  /** Tanker count for the day before this hour; null when not extracted. */
  tankers_day: number | null;
  /** Tanker count against its 8-week median, in scaled units; null when missing. */
  tanker_T: number | null;
  /** When the model behind this hour was fit (must be at or before the hour). */
  fit_at: string;
  model: string;
}

export interface ReplayData {
  question: string;
  settled: { outcome: 'YES' | 'NO'; at: string };
  hours: ReplayHour[];
}

export interface BoardNote {
  at: string;
  node: string;
  kind: string;
  source: string;
  text: string;
}

export interface ModelEntry {
  name: string;
  key: 'M0' | 'M1' | 'M2T' | 'M2W' | 'M2';
  brier: number;
  inUse?: boolean;
}

export interface Provenance {
  preregSha256: string;
  inputHash: string;
  nRowsScored: number;
  nMarketsScored: number;
}

/** Wallet money against the price change, by lag (hours). A positive lag is wallets first. */
export interface LeadLagWallets {
  markets: number;
  hours: number;
  /** One correlation per lag, in lag order (−24 … +24). */
  xcorr: Array<{ lag: number; r: number }>;
  peakLag: number;
  peakCorr: number;
  grangerWalletToPrice: number;
  grangerPriceToWallet: number;
}

/** Tanker counts against the price: the lagged correlations, forward and back. */
export interface LeadLagTankers {
  n: number;
  forward: number;
  backward: number;
}

export interface BoardData {
  walkForward: {
    markets: MarketEntry[];
    rows: WalkForwardRow[];
    /** Per tell id ("fresh-wallets", "tankers"). Absent in older files. */
    fireLines?: Record<string, FireLine>;
  };
  scoreTable: {
    scores: {
      M0: { brier: number };
      M1: { brier: number };
      M2W: { brier: number };
      M2?: { brier: number };
      M2T?: { brier: number };
    };
  };
  /** Headline Brier skill of the model in use against the market, with its 95 % interval. */
  headline?: { value: number; ci95: [number, number] };
  tells: Record<string, TellRecord>;
  /** Lead-lag evidence per tell, from the study. */
  leadLag?: { 'fresh-wallets'?: LeadLagWallets; tankers?: LeadLagTankers };
  replay?: ReplayData;
  notes?: BoardNote[];
  models?: ModelEntry[];
  provenance?: Provenance;
}

export interface ScoreCard {
  tell: string;
  hits: number;
  misses: number;
  falseAlarms: number;
  pYesGivenFired: number;
  baseRate: number;
  /** [point, lo90, hi90] */
  shrunkWeight: [number, number, number];
  /** [point, lo90, hi90] */
  deltaBrier: [number, number, number];
  verdict: 'killed' | 'pending' | 'collecting' | 'graded';
  /** Settled markets scored; 0 when the tell has no settled history. */
  n: number;
  /** true when n < 5 */
  lowN: boolean;
}

/** Minimal Reading shape used by the fusion engine. */
export interface Reading {
  /** Tell identifier, e.g. "fresh-wallet" */
  tell: string;
  /** Polymarket or Kalshi market slug */
  market: string;
  /** ISO-8601 UTC */
  createdAt: string;
  /** Normalised 0–1 current value */
  value: number;
  /** Pre-signal baseline (0–1) used when not fired */
  baseline: number;
  /** Fire-line threshold (0–1) */
  line: number;
  /** value >= line */
  fired: boolean;
  /** Short description of the measurement method */
  method: string;
  /** URL or identifier of raw data source; domain used as operator key */
  src: string;
  /** Optional weight; defaults to 1 */
  weight?: number;
}

/** The grader's verdict for one tell, written to fixtures/omens/cards/<tell>.json. */
export interface TellCard {
  tell: string;
  /** What the adapter reports: Live, Pending or Collecting. */
  state: string;
  /** ungraded = no settled history. killed = preregistered kill rule. */
  verdict: 'ungraded' | 'killed' | 'graded';
  /** 0 unless graded. Killed and ungraded tells are forced to 0. */
  weight: number;
  /** Settled markets scored (0 for a tell with no settled history). */
  n: number;
  /** n < 5 */
  lowN: boolean;
  hits: number;
  misses: number;
  falseAlarms: number;
  pYesGivenFired: number | null;
  baseRate: number | null;
  /** [point, lo90, hi90] */
  shrunkWeight: [number, number, number] | null;
  /** [point, lo90, hi90] */
  deltaBrier: [number, number, number] | null;
  /** Readings the adapter emitted for the lead market, and how many fired. */
  readings: number;
  fired: number;
  /** Rows of the walk-forward on which the tell fired (hits + false alarms). */
  firedRows: number;
  /** Rows in the walk-forward that were scored; null for a tell with no settled history. */
  rows: number | null;
  /** The pipeline's note on whether the tell leads the price. */
  leadsPrice: string | null;
}
