// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  ADVICE,
  BANNED,
  baseline,
  baselineLine,
  fmtUsd,
  leanOf,
  liveSteps,
  monthExamples,
  monthSteps,
  movedFirstLine,
  parseMonth,
  walletHeader,
} from '@kiroween/skeleton';
import monthRaw from '../../../fixtures/omens/month.hand-picked.json';
import { mountAppThree } from './main.js';
import trendingRaw from '../../../fixtures/omens/trending.json';

const data = parseMonth(monthRaw);
const root = (): HTMLElement => document.getElementById('app') as HTMLElement;
const yes = (): boolean => true;
const frames = async (): Promise<void> => {
  for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(() => r(undefined)));
};
const mount = (d = data, raw: unknown = monthRaw) => {
  document.body.innerHTML = '<div id="app"></div>';
  const board = mountAppThree(root(), raw);
  return { board, deps: { root: root(), data: d, board } };
};

beforeEach(() => {
  history.replaceState(null, '', '/');
});

describe('the This month tour', () => {
  it('has six steps, in the order the page is read, each pointing at something on the page', () => {
    const { deps } = mount();
    const steps = monthSteps(deps);
    expect(steps.map((s) => s.id)).toEqual([
      'rail',
      'chart',
      'news',
      'before',
      'notable',
      'record',
    ]);
    expect(liveSteps(steps, document, yes).map((s) => s.id)).toEqual(steps.map((s) => s.id));
  });

  it('says the stories are found by rule only when the file says so', () => {
    const { deps } = mount();
    expect(monthSteps(deps)[0]?.text()).toBe(
      'For each story people are betting on this month: did new wallets move before the news broke? 3 stories. Pick one.',
    );
    const refreshed = structuredClone(monthRaw) as typeof monthRaw & {
      rules: Record<string, unknown>;
    };
    refreshed.rules['refresh'] = { days: 30, minEventUsd: 250_000, maxStories: 6 };
    const d = parseMonth(refreshed);
    const m = mount(d, refreshed);
    expect(monthSteps(m.deps)[0]?.text()).toBe(
      'For each story people are betting on this month: did new wallets move before the news broke? 3 stories, found by rule, not picked by hand: events opened in the last 30 days with $250k+ of volume, grouped by shared tags. Pick one.',
    );
  });

  it('says the stories found by rule are below the hand-checked ones, when they are on the page', () => {
    document.body.innerHTML = '<div id="app"></div>';
    const board = mountAppThree(root(), monthRaw, trendingRaw);
    expect(monthSteps({ root: root(), data, board })[0]?.text()).toBe(
      'For each story people are betting on this month: did new wallets move before the news broke? 3 stories. Pick one. Below them, stories found by rule this month.',
    );
  });

  it('explains the bars with the story’s own totals', () => {
    const { deps } = mount();
    const text = monthSteps(deps)[1]?.text();
    expect(text).toContain('above the axis toward YES, below toward NO');
    expect(text).toContain('$25k toward YES · $26k toward NO');
  });

  it('names the first news item and when GDELT saw it, from the data', () => {
    const { deps } = mount();
    const text = monthSteps(deps)[2]?.text() ?? '';
    const first = data.stories[0]?.news[0];
    expect(text).toContain(`“${first?.label ?? 'missing'}”`);
    expect(text).toContain('Nov 6, 04:00 UTC');
  });

  it('puts "Was that unusual?" under the before-the-news line, with the figure and the word from the data', () => {
    const { deps } = mount();
    const steps = monthSteps(deps);
    const text = steps[3]?.text() ?? '';
    const m = data.stories[0]?.markets[0];
    expect(m && baseline(m).state).toBe('compared');
    expect(text).toContain('new-wallet fills moved $25k toward YES and $26k toward NO');
    expect(text).toContain(
      'Was that unusual? That was more than in 82 of its 137 earlier 72-hour windows. Ordinary for this market.',
    );
    expect(baselineLine(m as never)).toContain('82 of its 137');
    // The target is the card that has the comparison.
    expect(steps[3]?.target).toBe('.month-market:has(.month-baseline) .month-before');
  });

  it('shows what stands out and the wallet to press', () => {
    const { deps } = mount();
    const text = monthSteps(deps)[4]?.text();
    expect(text).toContain('a 4-day-old wallet sold $16k of NO it had bought on Nov 18');
    expect(text).toContain('Press the wallet label (W36) to open every fill it made.');
  });

  it('says why the record is too few to grade', () => {
    const { deps } = mount();
    expect(monthSteps(deps)[5]?.text()).toBe(
      "For Nvidia's CEO alone, not the whole month: no settled market has a lean to score. Too few to grade. An omen needs 30 settled markets before it gets a weight.",
    );
    // The line at the top counts every story, so the two do not contradict each other.
    expect(document.querySelector('.month-summary')?.textContent).toContain(
      '4 of 4 settled markets',
    );
  });

  it('follows the story on the page: the FAA story has its own lines, and the record names it', () => {
    const { board, deps } = mount();
    board.select('faa');
    expect(monthSteps(deps)[3]?.text()).toContain('Too little history');
    expect(monthSteps(deps)[5]?.text()).toMatch(/^For FAA outage alone, not the whole month: /);
  });

  it('says "omen", never "tell"', () => {
    const { board, deps } = mount();
    for (const id of ['nvidia', 'faa', 'rsa']) {
      board.select(id);
      for (const s of monthSteps(deps))
        expect(/\btells?\b/i.test(`${s.title} ${s.text()}`), `${id} ${s.id}`).toBe(false);
    }
    for (const e of monthExamples(deps))
      expect(/\btells?\b/i.test(`${e.question} ${e.answer}`), e.id).toBe(false);
  });

  it('holds no advice word and no banned word', () => {
    const { board, deps } = mount();
    for (const id of ['nvidia', 'faa', 'rsa']) {
      board.select(id);
      for (const s of monthSteps(deps)) {
        expect(ADVICE.test(`${s.title} ${s.text()}`), `${id} ${s.id}`).toBe(false);
        expect(BANNED.test(`${s.title} ${s.text()}`), `${id} ${s.id}`).toBe(false);
      }
    }
  });
});

describe('the This month examples', () => {
  it('are three, each a question with a line from the data', () => {
    const { deps } = mount();
    expect(monthExamples(deps).map((e) => e.question)).toEqual([
      "Did new wallets move before the news on Nvidia's CEO?",
      'Follow one wallet across markets',
      'Which market moved before the press?',
    ]);
  });

  it('answer from the data: split and ordinary; W73 on three markets; the price that jumped first', () => {
    const { deps } = mount();
    const [before, wallet, moved] = monthExamples(deps);
    const nv = data.stories[0]?.markets[0];
    const b = nv?.beforeNews;
    expect(b && leanOf(b)).toBe('split');
    expect(before?.answer).toBe(
      `Split (${fmtUsd(b?.freshYes72h ?? 0)} toward YES, ${fmtUsd(b?.freshNo72h ?? 0)} toward NO), and ordinary for this market.`,
    );
    expect(before?.answer).toBe(
      'Split ($25k toward YES, $26k toward NO), and ordinary for this market.',
    );
    expect(wallet?.answer).toBe(walletHeader(data, 'W73')?.split('. ')[0] + '.');
    expect(wallet?.answer).toBe('W73: 4 fills on 3 markets, all toward NO.');
    expect(moved?.answer).toBe(`${nv?.question ?? ''} ${movedFirstLine(nv as never) ?? ''}`);
    expect(moved?.answer).toContain(
      'the price jumped at 14:00 UTC, GDELT first saw the news at 21:30.',
    );
  });

  it('do what they promise, and leave their answer on the page', async () => {
    const { board, deps } = mount();
    const [before, wallet, moved] = monthExamples(deps);
    board.select('faa');
    before?.run();
    expect(board.story()).toBe('nvidia');
    expect(document.querySelector(before?.highlight ?? '')?.textContent).toContain(
      'new-wallet fills moved $25k toward YES',
    );
    wallet?.run();
    await frames();
    expect(board.story()).toBe('faa');
    expect(document.querySelector('.evx-dlg')).not.toBeNull();
    expect(document.querySelector(wallet?.highlight ?? '')?.textContent).toContain(
      'W73: 4 fills on 3 markets',
    );
    (document.querySelector('.evx-close') as HTMLElement).click();
    moved?.run();
    expect(board.story()).toBe('nvidia');
    expect(document.querySelector(moved?.highlight ?? '')).not.toBeNull();
    expect(document.querySelector(moved?.highlight ?? '')?.getAttribute('data-market')).toBe(
      data.stories[0]?.markets[0]?.id,
    );
  });

  it('leave out an example the data cannot answer', () => {
    const none = structuredClone(monthRaw) as {
      stories: Array<{
        markets: Array<{ freshTrades: unknown[]; anchor: unknown; hourly: unknown[] }>;
      }>;
    };
    for (const s of none.stories)
      for (const m of s.markets) {
        m.freshTrades = [];
        m.anchor = null;
      }
    const d = parseMonth(none);
    const m = mount(d, none);
    expect(monthExamples(m.deps)).toEqual([]);
  });

  it('hold no advice word and no banned word', () => {
    const { deps } = mount();
    for (const e of monthExamples(deps)) {
      expect(ADVICE.test(`${e.question} ${e.answer}`), e.id).toBe(false);
      expect(BANNED.test(`${e.question} ${e.answer}`), e.id).toBe(false);
    }
  });
});
