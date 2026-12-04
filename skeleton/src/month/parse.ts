import type {
  Anchor,
  FreshTrade,
  BeforeNews,
  HourRow,
  MonthData,
  MonthMarket,
  MonthStory,
  NewsItem,
} from './types.js';

function invalid(reason: string): never {
  throw new Error(`month.json invalid: ${reason}`);
}

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, where: string): string =>
  typeof v === 'string' ? v : invalid(`${where} must be a string`);
const num = (v: unknown, where: string): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : invalid(`${where} must be a number`);
const strOrNull = (v: unknown, where: string): string | null =>
  v === null || v === undefined ? null : str(v, where);
const numOrNull = (v: unknown, where: string): number | null =>
  v === null || v === undefined ? null : num(v, where);
const arr = (v: unknown, where: string): unknown[] =>
  Array.isArray(v) ? v : invalid(`${where} must be an array`);
const rec = (v: unknown, where: string): Rec =>
  isRec(v) ? v : invalid(`${where} must be an object`);

function news(v: unknown, where: string): NewsItem {
  const n = rec(v, where);
  const s = n['source'];
  return {
    id: str(n['id'], `${where}.id`),
    label: str(n['label'], `${where}.label`),
    firstSeen: strOrNull(n['firstSeen'], `${where}.firstSeen`),
    source: isRec(s)
      ? {
          domain: str(s['domain'], `${where}.source.domain`),
          title: str(s['title'], `${where}.source.title`),
          url: str(s['url'], `${where}.source.url`),
        }
      : null,
  };
}

function anchor(v: unknown, where: string): Anchor | null {
  if (v === null || v === undefined) return null;
  const a = rec(v, where);
  const kind = a['kind'];
  if (kind !== 'gdelt' && kind !== 'price') invalid(`${where}.kind must be gdelt or price`);
  return {
    at: str(a['at'], `${where}.at`),
    kind: kind as 'gdelt' | 'price',
    gdeltAt: strOrNull(a['gdeltAt'], `${where}.gdeltAt`),
    moveRule: num(a['moveRule'], `${where}.moveRule`),
  };
}

function before(v: unknown, where: string): BeforeNews | null {
  if (v === null || v === undefined) return null;
  const b = rec(v, where);
  return {
    freshYes72h: num(b['freshYes72h'], `${where}.freshYes72h`),
    freshNo72h: num(b['freshNo72h'], `${where}.freshNo72h`),
    pAt72hBefore: numOrNull(b['pAt72hBefore'], `${where}.pAt72hBefore`),
    pAt1hBefore: numOrNull(b['pAt1hBefore'], `${where}.pAt1hBefore`),
    pAt24hAfter: numOrNull(b['pAt24hAfter'], `${where}.pAt24hAfter`),
    marketOpenHoursBefore: num(b['marketOpenHoursBefore'], `${where}.marketOpenHoursBefore`),
  };
}

/** A wallet is only ever a label like "W73". Anything shaped like an address is refused. */
const WALLET = /^W\d+$/;

function trade(v: unknown, where: string): FreshTrade {
  const r = rec(v, where);
  const side = r['side'];
  if (side !== 'YES' && side !== 'NO') invalid(`${where}.side must be YES or NO`);
  const action = r['action'];
  if (action !== 'bought' && action !== 'sold') invalid(`${where}.action must be bought or sold`);
  const shares = r['shares'];
  if (shares !== 'YES' && shares !== 'NO') invalid(`${where}.shares must be YES or NO`);
  // Bought YES or sold NO is YES-side; bought NO or sold YES is NO-side.
  if ((action === 'bought') !== (shares === side))
    invalid(`${where}.side disagrees with action and shares`);
  const wallet = str(r['wallet'], `${where}.wallet`);
  if (!WALLET.test(wallet)) invalid(`${where}.wallet must be a label like W1, never an address`);
  if (typeof r['beforeNews'] !== 'boolean') invalid(`${where}.beforeNews must be true or false`);
  return {
    t: str(r['t'], `${where}.t`),
    wallet,
    side: side as 'YES' | 'NO',
    action: action as 'bought' | 'sold',
    shares: shares as 'YES' | 'NO',
    usd: num(r['usd'], `${where}.usd`),
    walletAgeHours: num(r['walletAgeHours'], `${where}.walletAgeHours`),
    beforeNews: r['beforeNews'] as boolean,
  };
}

function market(v: unknown, where: string): MonthMarket {
  const m = rec(v, where);
  const status = m['status'];
  if (status !== 'settled' && status !== 'open') invalid(`${where}.status must be settled or open`);
  const outcome = m['outcome'];
  if (outcome !== null && outcome !== undefined && outcome !== 'YES' && outcome !== 'NO') {
    invalid(`${where}.outcome must be YES, NO or null`);
  }
  const hourly: HourRow[] = arr(m['hourly'], `${where}.hourly`).map((h, i) => {
    const r = rec(h, `${where}.hourly[${i.toString()}]`);
    return {
      t: str(r['t'], `${where}.hourly[${i.toString()}].t`),
      p: numOrNull(r['p'], `${where}.hourly[${i.toString()}].p`),
      freshYes: num(r['freshYes'], `${where}.hourly[${i.toString()}].freshYes`),
      freshNo: num(r['freshNo'], `${where}.hourly[${i.toString()}].freshNo`),
    };
  });
  return {
    id: str(m['id'], `${where}.id`),
    slug: str(m['slug'], `${where}.slug`),
    question: str(m['question'], `${where}.question`),
    news: strOrNull(m['news'], `${where}.news`),
    opened: str(m['opened'], `${where}.opened`),
    status: status as 'settled' | 'open',
    outcome: (outcome ?? null) as 'YES' | 'NO' | null,
    settledAt: strOrNull(m['settledAt'], `${where}.settledAt`),
    volumeUsd: num(m['volumeUsd'], `${where}.volumeUsd`),
    fills: num(m['fills'], `${where}.fills`),
    url: str(m['url'], `${where}.url`),
    anchor: anchor(m['anchor'], `${where}.anchor`),
    beforeNews: before(m['beforeNews'], `${where}.beforeNews`),
    freshTrades:
      m['freshTrades'] === undefined
        ? []
        : arr(m['freshTrades'], `${where}.freshTrades`).map((x, i) =>
            trade(x, `${where}.freshTrades[${i.toString()}]`),
          ),
    hourly,
  };
}

/** Check the shape of a parsed month.json. Throws `month.json invalid: ...` on any problem. */
/** The rule sentences a refreshed file carries; each is kept only when it is text. */
function optionalText<K extends string>(r: Rec, keys: readonly K[]): Partial<Record<K, string>> {
  const out: Partial<Record<K, string>> = {};
  for (const k of keys) {
    const v = r[k];
    if (typeof v === 'string') out[k] = v;
  }
  return out;
}

function refreshOf(v: unknown): {
  refresh?: { days: number; minEventUsd: number; maxStories: number };
} {
  if (v === null || v === undefined) return {};
  const r = rec(v, 'rules.refresh');
  return {
    refresh: {
      days: num(r['days'], 'rules.refresh.days'),
      minEventUsd: num(r['minEventUsd'], 'rules.refresh.minEventUsd'),
      maxStories: num(r['maxStories'], 'rules.refresh.maxStories'),
    },
  };
}

export function parseMonth(raw: unknown): MonthData {
  const root = rec(raw, 'root');
  const rules = rec(root['rules'], 'rules');
  const cov = rec(root['coverage'], 'coverage');
  const stories: MonthStory[] = arr(root['stories'], 'stories').map((s, i) => {
    const w = `stories[${i.toString()}]`;
    const st = rec(s, w);
    const ns = arr(st['news'], `${w}.news`).map((n, j) => news(n, `${w}.news[${j.toString()}]`));
    const ms = arr(st['markets'], `${w}.markets`).map((m, j) =>
      market(m, `${w}.markets[${j.toString()}]`),
    );
    for (const m of ms) {
      if (m.news !== null && !ns.some((n) => n.id === m.news)) {
        invalid(`${w}: market ${m.slug} names news "${m.news}" that the story does not have`);
      }
    }
    return {
      id: str(st['id'], `${w}.id`),
      title: str(st['title'], `${w}.title`),
      ...(typeof st['name'] === 'string' && st['name'] !== '' ? { name: st['name'] } : {}),
      news: ns,
      markets: ms,
    };
  });
  return {
    generated: str(root['generated'], 'generated'),
    rules: {
      fillMinUsd: num(rules['fillMinUsd'], 'rules.fillMinUsd'),
      freshDays: num(rules['freshDays'], 'rules.freshDays'),
      windowHours: num(rules['windowHours'], 'rules.windowHours'),
      anchor: str(rules['anchor'], 'rules.anchor'),
      ...(typeof rules['freshTrades'] === 'string' ? { freshTrades: rules['freshTrades'] } : {}),
      ...optionalText(rules, ['candidates', 'notNews', 'stories', 'markets', 'news', 'privacy']),
      ...refreshOf(rules['refresh']),
    },
    stories,
    coverage: {
      missing: arr(cov['missing'], 'coverage.missing').map((x, i) =>
        str(x, `coverage.missing[${i.toString()}]`),
      ),
      why: str(cov['why'], 'coverage.why'),
    },
  };
}
