/**
 * pnpm month:refresh [--days 30] [--until YYYY-MM-DD]
 *
 * Finds this month's stories by rule and writes fixtures/omens/month.json.
 * Raw answers (which hold wallet addresses) are kept in .cache/month/, which is
 * not committed. Nothing is written if the output holds an address or a time
 * finer than the hour, or if it is not a valid month.json.
 */
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseMonth } from '../../skeleton/src/month/parse.js';
import { parseTrending } from '../../skeleton/src/month/trending.js';
import { buildTrending } from './trending.js';
import { type World, buildMonth } from './build.js';
import { Http } from './http.js';
import { assertClean } from './privacy.js';
import { DEFAULT_DAYS } from './rules.js';
import { Sources } from './sources.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
export const OUT = join(ROOT, 'fixtures/omens/month.json');
export const CACHE = join(ROOT, '.cache/month');
export const TRENDING = join(ROOT, 'fixtures/omens/trending.json');

export interface Args {
  days: number;
  /** --no-news: no GDELT; write trending.json instead of month.json. */
  noNews: boolean;
  /** End of the window, in milliseconds. */
  asOf: number;
}

/** --days N and --until YYYY-MM-DD. The end of the window is the end of that day, but never later than now. */
export function parseArgs(argv: readonly string[], now: number): Args {
  let days = DEFAULT_DAYS;
  let until: string | null = null;
  let noNews = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--days') {
      days = Number(argv[++i]);
      if (!Number.isInteger(days) || days < 1 || days > 90)
        throw new Error('--days must be a whole number from 1 to 90');
    } else if (a === '--until') {
      until = argv[++i] ?? '';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(until) || Number.isNaN(Date.parse(`${until}T00:00:00Z`))) {
        throw new Error('--until must be a date like 2026-12-04');
      }
    } else if (a === '--no-news') {
      noNews = true;
    } else if (a !== undefined) {
      throw new Error(`unknown argument ${a}`);
    }
  }
  const end = until === null ? now : Date.parse(`${until}T00:00:00Z`) + 86_400_000 - 1;
  return { days, noNews, asOf: Math.min(now, end) };
}

const stamp = (): string => new Date().toISOString().slice(11, 19);

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2), Date.now());
  const log = (line: string): void => console.log(`${stamp()} ${line}`);
  const http = new Http({
    fetchImpl: (url, init) => fetch(url, init),
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    now: () => Date.now(),
    cacheDir: CACHE,
    log,
  });
  const day = new Date(args.asOf).toISOString().slice(0, 10);
  const src = new Sources(http, day);
  const world: World = {
    events: (startMin) => src.events(startMin, log),
    timeline: (q, a, b) => src.timeline(q, a, b),
    articles: (q, a, b) => src.articles(q, a, b),
    fills: (c, m, s) => src.fills(c, m, s),
    firstActivity: (w) => src.firstActivity(w),
    prices: (t, a, b) => src.prices(t, a, b),
  };
  log(
    `refresh: ${args.days.toString()} days up to ${new Date(args.asOf).toISOString().slice(0, 13)}:00 UTC${args.noNews ? ', no news times (GDELT is not asked)' : ''}`,
  );
  if (args.noNews) {
    const trending = await buildTrending(
      {
        events: world.events,
        fills: world.fills,
        firstActivity: world.firstActivity,
        prices: world.prices,
      },
      { days: args.days, asOf: args.asOf, log },
    );
    assertClean(trending);
    parseTrending(JSON.parse(JSON.stringify(trending)) as unknown);
    await mkdir(dirname(TRENDING), { recursive: true });
    await writeFile(`${TRENDING}.tmp`, `${JSON.stringify(trending, null, 2)}\n`);
    await rename(`${TRENDING}.tmp`, TRENDING);
    log(`wrote ${TRENDING}: ${trending.stories.length.toString()} stories`);
    return;
  }
  const { data, report } = await buildMonth(world, { ...args, log });
  for (const r of report.examined) {
    log(
      `${r.shown ? 'shown ' : 'dropped'} ${r.name} (${r.events.toString()} events)${r.why === null ? '' : `: ${r.why}`}`,
    );
  }
  if (data.stories.length === 0) {
    const why = data.coverage.why;
    throw new Error(`no story could be built, so the old file is kept. ${why}`);
  }
  assertClean(data);
  parseMonth(JSON.parse(JSON.stringify(data)) as unknown);
  await mkdir(dirname(OUT), { recursive: true });
  const tmp = `${OUT}.tmp`;
  await writeFile(tmp, `${JSON.stringify(data, null, 2)}\n`);
  await rename(tmp, OUT);
  log(
    `wrote ${OUT}: ${data.stories.length.toString()} stories, ${report.walletFailures.toString()} wallets without an answer`,
  );
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  });
}
