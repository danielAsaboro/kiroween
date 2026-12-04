/**
 * The tour of the This month board, and its three examples. Every sentence is
 * built from the data or read from the page as it is when the step is shown.
 */
import type { Example } from '../onboarding/examples.js';
import { firstSentence, textOf } from '../onboarding/text.js';
import type { TourStep } from '../onboarding/tour.js';
import { baseline } from './baseline.js';
import { fmtUsd, leanOf, movedFirstLine, storyName } from './lines.js';
import { walletHeader, walletTrades, walletsOf } from './trades.js';
import type { MonthBoard } from './ui.js';
import type { MonthData, MonthMarket, MonthStory } from './types.js';

export interface MonthDeps {
  root: HTMLElement;
  data: MonthData;
  board: Pick<MonthBoard, 'select' | 'story' | 'openWallet'>;
}

/** "That was more than in 82 of its 137 earlier 72-hour windows (median …). Ordinary for this market." → the figure and the word. */
export function shortBaseline(line: string): string {
  const m = /^(.*?) \(.*?\)\. (.*)$/.exec(line);
  return m === null ? line : `${m[1] ?? ''}. ${m[2] ?? ''}`;
}

/** The question the board answers, before anything else is said. */
export const QUESTION =
  'For each story people are betting on this month: did new wallets move before the news broke?';

export function monthSteps({ root, data, board }: MonthDeps): TourStep[] {
  const refresh = data.rules.refresh;
  // The card with a "Was that unusual?" line, when there is one.
  const withBaseline = root.querySelector('.month-baseline') !== null;
  return [
    {
      id: 'rail',
      target: '.index .tree',
      title: 'The stories',
      text: () =>
        `${QUESTION} ${
          refresh === undefined
            ? `${data.stories.length.toString()} stories. Pick one.`
            : `${data.stories.length.toString()} stories, found by rule, not picked by hand: events opened in the last ${refresh.days.toString()} days with ${fmtUsd(refresh.minEventUsd)}+ of volume, grouped by shared tags. Pick one.`
        }${
          // The stories the refresh found by rule are listed under the hand-checked ones.
          root.querySelector('.month-trend:not([hidden])') !== null
            ? ' Below them, stories found by rule this month.'
            : ''
        }`,
      side: 'right',
    },
    {
      id: 'chart',
      target: '.month-figure',
      title: 'The chart',
      text: () => {
        const total = textOf(root, '.kpis > div:last-child dd');
        return `Lines are each market’s price. Bars are new-wallet fills: above the axis toward YES, below toward NO${total === '' ? '' : `; before the news this story has ${total}`}.`;
      },
    },
    {
      id: 'news',
      target: '.month-news',
      title: 'A news marker',
      text: () => {
        const label = root.querySelector('.month-news')?.getAttribute('aria-label') ?? '';
        const what = label.replace(/^News: /, '').replace(/\. Show the source\.$/, '');
        return `${what === '' ? 'A marked line shows when GDELT first saw a news item' : `GDELT first saw “${what.replace(', first seen', '” at')}`}. Nothing about it shows before then; press it for the source.`;
      },
    },
    {
      id: 'before',
      target: withBaseline ? '.month-market:has(.month-baseline) .month-before' : '.month-before',
      title: 'The before-the-news line',
      text: () => {
        const line = textOf(root, '.month-before');
        const base = textOf(root, '.month-baseline');
        return base === ''
          ? firstSentence(line)
          : `${firstSentence(line)} Was that unusual? ${shortBaseline(base)}`;
      },
    },
    {
      id: 'notable',
      target: '.month-notable',
      title: 'What stands out',
      text: () => {
        const line = textOf(root, '.month-notable li span');
        const wallet = textOf(root, '.month-notable .month-wallet');
        return `${line} Press the wallet label${wallet === '' ? '' : ` (${wallet})`} to open every fill it made.`;
      },
    },
    {
      id: 'record',
      target: '.month-record',
      title: 'The record',
      text: () => {
        const lines = Array.from(root.querySelectorAll('.month-record p')).map((p) =>
          (p.textContent ?? '').replace(/\s+/g, ' ').trim(),
        );
        const few = lines.find((l) => /too few to grade/i.test(l));
        // It is about the story on the page; the line at the top counts every story.
        const story = data.stories.find((s) => s.id === board.story());
        const first = lines[0] ?? '';
        const lead = `For ${story === undefined ? 'this story' : storyName(story)} alone, not the whole month: ${first.charAt(0).toLowerCase()}${first.slice(1)}`;
        return [lead, few].filter((x): x is string => x !== undefined && x !== '').join(' ');
      },
      side: 'top',
    },
  ];
}

const LEAN_WORD = {
  YES: 'Leaned YES',
  NO: 'Leaned NO',
  split: 'Split',
  none: 'No new-wallet fills',
} as const;

/** The first market with a before-the-news reading and a comparison with its own history, and its story. */
export function firstCompared(
  data: MonthData,
): { story: MonthStory; market: MonthMarket; index: number } | null {
  for (const story of data.stories) {
    const index = story.markets.findIndex((m) => baseline(m).state === 'compared');
    const market = story.markets[index];
    if (market !== undefined) return { story, market, index };
  }
  return null;
}

/**
 * The wallet that traded on the most markets of one story (ties go to the most
 * fills, then the label), and that story: a wallet followed across the markets
 * of one story reads as one thing.
 */
export function widestWallet(data: MonthData): { wallet: string; story: MonthStory } | null {
  let best: { wallet: string; storyId: string; markets: number; fills: number } | null = null;
  for (const w of walletsOf(data)) {
    const t = walletTrades(data, w);
    const byStory = new Map<string, Set<string>>();
    for (const x of t)
      byStory.set(x.storyId, (byStory.get(x.storyId) ?? new Set<string>()).add(x.marketId));
    for (const [storyId, markets] of byStory) {
      const fills = t.length;
      if (
        best === null ||
        markets.size > best.markets ||
        (markets.size === best.markets && fills > best.fills)
      ) {
        best = { wallet: w, storyId, markets: markets.size, fills };
      }
    }
  }
  if (best === null || best.markets < 2) return null;
  const storyId = best.storyId;
  const story = data.stories.find((s) => s.id === storyId);
  return story === undefined ? null : { wallet: best.wallet, story };
}

/** The first market whose price jumped before GDELT saw the news, and its story. */
export function firstMovedFirst(
  data: MonthData,
): { story: MonthStory; market: MonthMarket } | null {
  for (const story of data.stories) {
    for (const market of story.markets) {
      if (movedFirstLine(market) !== null) return { story, market };
    }
  }
  return null;
}

export function monthExamples({ data, board }: MonthDeps): Example[] {
  const out: Example[] = [];
  const cmp = firstCompared(data);
  if (cmp !== null && cmp.market.beforeNews !== null) {
    const b = cmp.market.beforeNews;
    const v = baseline(cmp.market).verdict ?? 'ordinary';
    const verdict = v === 'small' ? 'too small to call unusual' : v;
    out.push({
      id: 'before',
      question: `Did new wallets move before the news on ${storyName(cmp.story)}?`,
      answer: `${LEAN_WORD[leanOf(b)]} (${fmtUsd(b.freshYes72h)} toward YES, ${fmtUsd(b.freshNo72h)} toward NO), and ${verdict} for this market.`,
      run: () => board.select(cmp.story.id),
      highlight: `.month-markets > :nth-child(${(cmp.index + 1).toString()}) .month-before`,
    });
  }
  const wide = widestWallet(data);
  if (wide !== null) {
    const header = walletHeader(data, wide.wallet) ?? '';
    out.push({
      id: 'wallet',
      question: 'Follow one wallet across markets',
      answer: firstSentence(header),
      run: () => {
        board.select(wide.story.id);
        board.openWallet(wide.wallet);
      },
      highlight: '.month-wallet-header',
    });
  }
  const moved = firstMovedFirst(data);
  if (moved !== null) {
    out.push({
      id: 'moved-first',
      question: 'Which market moved before the press?',
      answer: `${moved.market.question} ${movedFirstLine(moved.market) ?? ''}`.trim(),
      run: () => board.select(moved.story.id),
      highlight: `.month-anchor[data-market="${moved.market.id}"]`,
    });
  }
  return out;
}
