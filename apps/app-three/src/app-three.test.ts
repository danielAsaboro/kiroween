// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ADVICE,
  BANNED,
  SETTLED,
  monthSummary,
  mountMonth,
  parseMonth,
  storySpan,
} from '@kiroween/skeleton';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import monthData from '../../../fixtures/omens/month.hand-picked.json';
import { mountAppThree } from './main.js';

const data = parseMonth(monthData);
const text = (sel: string): string => document.querySelector(sel)?.textContent ?? '';
const all = (sel: string): string[] =>
  [...document.querySelectorAll(sel)].map((e) => e.textContent ?? '');
const root = (): HTMLElement => document.getElementById('app') as HTMLElement;

/** The playhead position at which time `t` is just reached, for a story. */
function posAt(id: string, t: number): number {
  const s = storySpan(data.stories.find((x) => x.id === id) as (typeof data.stories)[number]);
  return Math.ceil(((t - s.start) / (s.end - s.start)) * SETTLED);
}

describe('app-three, the month board', () => {
  beforeEach(() => {
    history.replaceState(null, '', '/');
    document.body.innerHTML = '<div id="app"></div>';
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('lists the three stories in the rail and the coverage under them', () => {
    mountAppThree(root(), monthData);
    expect(all('.tree button .lbl')).toEqual(["Nvidia's CEO", 'FAA outage', 'RSA-2048']);
    expect(all('.tree button .g')).toEqual(['1 of 3 settled', '4 of 4 settled', '0 of 2 settled']);
    expect(text('.month-cov-missing')).toBe('Not covered: CIA, North Korea.');
    expect(text('.month-cov-why')).toBe(data.coverage.why);
    expect(document.querySelector('.tree button[aria-current]')?.textContent).toContain('Nvidia');
  });

  /** The hand-picked file dressed as a refreshed one. */
  const refreshed = (
    names: string[],
    count = names.length,
  ): ReturnType<typeof structuredClone<typeof monthData>> => {
    const d = structuredClone(monthData);
    Object.assign(d, { generated: '2026-12-04T06:00:00+00:00' });
    Object.assign(d.rules, {
      candidates: 'Candidates are Polymarket events opened in the last 30 days.',
      notNews: 'Scheduled or price-ladder markets are dropped.',
      stories: 'Two events are one story when they share a rare tag.',
      markets: 'Each story shows up to 4 Yes/No markets.',
      news: 'News times come from GDELT coverage spikes.',
      privacy: 'Wallets are labelled W1, W2…; no address is stored.',
      refresh: { days: 30, minEventUsd: 250_000, maxStories: 6 },
    });
    const base = d.stories.slice(0, 3);
    d.stories = Array.from({ length: count }, (_, i) => {
      const st = structuredClone(base[i % 3] as (typeof base)[number]);
      return Object.assign(st, {
        id: `s${i.toString()}`,
        name: names[i] ?? `Story ${(i + 1).toString()}`,
      });
    });
    return d;
  };

  it('says how the stories were found, with a ? that shows the rules', () => {
    mountAppThree(root(), refreshed(['Jensen Huang', 'Ground Stop', 'Rubio']));
    expect(text('.month-found-line')).toContain(
      'Stories found by rule on Dec 4: events opened in the last 30 days, $250k+, grouped by shared tags',
    );
    const help = document.querySelector('.month-found .month-help') as HTMLButtonElement;
    const rules = document.getElementById('month-rules') as HTMLElement;
    expect(help.getAttribute('aria-label')).toBe('How were these stories found?');
    expect(help.getAttribute('aria-controls')).toBe('month-rules');
    expect(help.getAttribute('aria-expanded')).toBe('false');
    expect(rules.hidden).toBe(true);
    help.click();
    expect(rules.hidden).toBe(false);
    expect(help.getAttribute('aria-expanded')).toBe('true');
    expect(all('#month-rules p')).toHaveLength(7);
    expect(text('#month-rules')).toContain('Scheduled or price-ladder markets are dropped.');
    help.click();
    expect(rules.hidden).toBe(true);
  });

  it('says nothing of the sort for a file that was picked by hand', () => {
    mountAppThree(root(), monthData);
    expect(document.querySelector('.month-found-line')).toBeNull();
  });

  it('names the stories in the rail from the data, in the Keeper’s line and in the drawer', () => {
    const board = mountAppThree(root(), refreshed(['Jensen Huang', 'Ground Stop', 'Rubio']));
    expect(all('.tree button .lbl')).toEqual(['Jensen Huang', 'Ground Stop', 'Rubio']);
    board.select('s1');
    board.play();
    expect(text('.month-keeper')).toContain('Ground Stop: who moved money before the news?');
    board.pause();
    (document.querySelector('.month-wallet') as HTMLButtonElement | null)?.click();
    expect(document.querySelector('.month-found-line')).not.toBeNull();
  });

  it('shows one story, and six, and passes its asserts in both', () => {
    const one = mountAppThree(root(), refreshed(['Only one'], 1));
    expect(all('.tree button .lbl')).toEqual(['Only one']);
    expect(text('.asserts .rd')).toBe('7 / 7');
    expect(one.story()).toBe('s0');
    document.body.innerHTML = '<div id="app"></div>';
    const six = mountAppThree(root(), refreshed(['One', 'Two', 'Three', 'Four', 'Five', 'Six']));
    expect(all('.tree button .lbl')).toEqual(['One', 'Two', 'Three', 'Four', 'Five', 'Six']);
    for (const id of ['s0', 's1', 's2', 's3', 's4', 's5']) {
      six.select(id);
      expect(six.story()).toBe(id);
      expect(text('.asserts .rd')).toBe('7 / 7');
      expect(document.querySelectorAll('.asserts .al li.bad')).toHaveLength(0);
    }
  });

  it('leaves a news item outside the story’s hours off the replay bar, so the page does not grow sideways', () => {
    const d = refreshed(['A', 'B', 'C']);
    const st = d.stories[0] as (typeof d.stories)[number];
    const inside = st.news.filter((n) => n.firstSeen !== null).length;
    const src = { domain: 'x.example', title: 't', url: 'https://x.example/t' };
    st.news.push(
      { id: 'late', label: 'Much later', firstSeen: '2026-12-30T00:00:00+00:00', source: src },
      { id: 'early', label: 'Much earlier', firstSeen: '2026-01-02T00:00:00+00:00', source: src },
    );
    mountAppThree(root(), d);
    const lefts = [...document.querySelectorAll<HTMLElement>('.ticks i')].map((i) =>
      parseFloat(i.style.left),
    );
    expect(lefts).toHaveLength(inside);
    expect(lefts.every((x) => x >= 0 && x <= 100)).toBe(true);
  });

  it('opens a story named in the hash, by id, in a refreshed file', () => {
    history.replaceState(null, '', '/#story=s2');
    const board = mountAppThree(root(), refreshed(['A', 'B', 'C', 'D']));
    expect(board.story()).toBe('s2');
  });

  it('opens the story at its end: every market’s price, the bars and the news marks', () => {
    mountAppThree(root(), monthData);
    expect(text('.month-title')).toBe("Nvidia's CEO and the alleged spy");
    const svg = document.querySelector('svg.month-chart') as SVGElement;
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.querySelectorAll('polyline.month-line').length).toBeGreaterThanOrEqual(3);
    expect(svg.querySelectorAll('rect.month-bar--yes').length).toBeGreaterThan(0);
    expect(svg.querySelectorAll('rect.month-bar--no').length).toBeGreaterThan(0);
    expect(all('.month-news text')).toEqual([
      'Huang admits relationship with alleged Chinese spy',
      'Huang steps down as CEO',
      'Board reinstates Huang',
    ]);
    const legend = text('.month-legend');
    expect(legend).toContain('New-wallet fills toward YES (above the axis)');
    expect(legend).toContain('toward NO (below)');
    expect(legend).toContain('Nvidia’s market cap below $4T'.replace('’', "'"));
    expect(document.querySelectorAll('.month-market')).toHaveLength(3);
  });

  it('says a market moved before the press, with both times, once the press has seen it', () => {
    mountAppThree(root(), monthData);
    expect(text('.month-finding')).toContain(
      'The market moved before the press: the price jumped at 14:00 UTC, GDELT first saw the news at 21:30.',
    );
    expect(document.querySelector('.month-anchor text')?.textContent).toBe('price jumped');
  });

  it('gives each market its before-the-news line and a plain verdict', () => {
    mountAppThree(root(), monthData);
    const lines = all('.month-before');
    expect(lines).toContain(
      'In the 72 h before the price jump, new-wallet fills moved $25k toward YES and $26k toward NO. The price went from 10% to 18%.',
    );
    expect(lines).toContain(
      'In the 72 h before the first report, new-wallet fills moved $0 toward YES and $0 toward NO. The price went from 9% to 19%.',
    );
    expect(all('.month-verdict')).toEqual([
      'New-wallet fills were split ($25k toward YES, $26k toward NO). It settled YES.',
      'Still open.',
      'Still open.',
    ]);
  });

  it('scores the story honestly: no lean to count, too few to grade, Collecting with the candle', () => {
    mountAppThree(root(), monthData);
    expect(all('.month-record-line')).toEqual([
      'No settled market has a lean to score.',
      'Not counted: 1 split.',
      'Too few to grade. An omen needs 30 settled markets before it gets a weight.',
    ]);
    expect(text('.month-state')).toBe('Collecting');
    expect(document.querySelector('.month-candle')).not.toBeNull();
    expect(document.body.textContent).not.toMatch(/Killed|Survives/);
  });

  it('the FAA story: opened 21 h before the first report, all four leaned NO and settled NO, one test', () => {
    const board = mountAppThree(root(), monthData);
    board.select('faa');
    expect(location.hash).toBe('#story=faa');
    expect(all('.month-before')).toContain(
      'This market opened 21 h before the first report. In those hours new-wallet fills moved $0 toward YES and $4.3k toward NO.',
    );
    expect(all('.month-verdict')).toEqual(
      Array(4).fill('New-wallet fills leaned NO. It settled NO.'),
    );
    expect(all('.month-record-line')).toEqual([
      'New-wallet fills leaned the right way on 4 of 4 settled markets this month.',
      'They share 1 news item, so this is 1 test, not 4.',
      'Too few to grade. An omen needs 30 settled markets before it gets a weight.',
    ]);
    expect(document.querySelector('.month-finding')).toBeNull();
  });

  it('the RSA story: one news mark, opened 18 h before the report, and nothing has settled', () => {
    const board = mountAppThree(root(), monthData);
    board.select('rsa');
    const rsaNews = data.stories.find((x) => x.id === 'rsa')?.news[0];
    expect(all('.month-news text')).toEqual([rsaNews?.label]);
    expect(document.querySelector('.month-note')).toBeNull();
    expect(all('.month-before')).toEqual([
      'This market opened 18 h before the first report. In those hours new-wallet fills moved $0 toward YES and $0 toward NO.',
      'In the 72 h before the first report, new-wallet fills moved $0 toward YES and $0 toward NO. The price went from 2.1% to 2.2%.',
    ]);
    expect(all('.month-verdict')).toEqual(['Still open.', 'Still open.']);
    expect(all('.month-record-line')[0]).toBe('No market in this story has settled.');
    const mark = document.querySelector('.month-news') as SVGElement;
    mark.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(text('.month-source')).toContain(rsaNews?.source?.domain ?? 'missing');
  });

  it('a story whose news has no first-seen time still draws no mark and says only that', () => {
    const edited = structuredClone(monthData) as typeof monthData;
    const rsa = edited.stories.find((x) => x.id === 'rsa');
    for (const n of rsa?.news ?? []) (n as { firstSeen: string | null }).firstSeen = null;
    for (const m of rsa?.markets ?? []) {
      (m as { anchor: unknown }).anchor = null;
      (m as { beforeNews: unknown }).beforeNews = null;
    }
    const board = mountMonth(root(), parseMonth(edited));
    board.select('rsa');
    expect(document.querySelectorAll('.month-news')).toHaveLength(0);
    expect(text('.month-note')).toBe(
      "GDELT has no first-seen time for this story's news, so the chart can't mark it.",
    );
    expect(document.body.textContent).not.toContain('Anthropic');
    expect(all('.month-before')).toEqual(
      Array(2).fill(
        'GDELT has no first-seen time for this news, so there is no before-the-news line.',
      ),
    );
  });

  it('puts one line above the story title that sums up the month', () => {
    mountAppThree(root(), monthData);
    const summary = text('.month-summary');
    expect(summary).toBe(monthSummary(data));
    expect(summary).toContain(
      'new-wallet fills leaned the right way on 4 of 4 settled markets, all from one story.',
    );
    expect(summary).toContain('1 market moved before the press.');
    expect(summary).toContain('3 markets had no new-wallet fills before the news.');
    const page = document.querySelector('.month-story') as HTMLElement;
    expect(page.firstElementChild?.classList.contains('month-summary')).toBe(true);
  });

  it('draws the FAA chart over its data only, and says at the right edge that the markets settled later', () => {
    const board = mountAppThree(root(), monthData);
    board.select('faa');
    const axis = all('.month-axis');
    expect(axis).toContain('Nov 13');
    expect(axis).toContain('Nov 17');
    expect(axis).not.toContain('Dec 1');
    expect(all('.month-settled-note')).toEqual(['Settled Dec 1 → (4 markets)']);
    // Before the end of the replay nobody has settled, so the note is not there.
    board.setPlayhead(150);
    expect(document.querySelector('.month-settled-note')).toBeNull();
    // The data runs across the whole width: the last price points are near the right edge.
    board.setPlayhead(SETTLED);
    const xs = [...document.querySelectorAll('polyline.month-line')].flatMap((l) =>
      (l.getAttribute('points') ?? '').split(' ').map((p) => Number(p.split(',')[0])),
    );
    expect(Math.max(...xs)).toBeGreaterThan(850);
  });

  it('the chart’s text is at least 11 px, and the legend wraps', () => {
    mountAppThree(root(), monthData);
    const css = document.getElementById('omens-styles')?.textContent ?? '';
    for (const sel of [
      '\\.month-axis',
      '\\.month-news text',
      '\\.month-settled-note',
      '\\.month-anchor text',
      '\\.month-legend',
    ]) {
      const m = new RegExp(`${sel} \\{[^}]*font: (?:\\d+ )?(\\d+)px`).exec(css);
      expect(Number(m?.[1]), sel).toBeGreaterThanOrEqual(11);
    }
    expect(css).toMatch(/\.month-legend \{[^}]*flex-wrap: wrap/);
  });

  it('opens a story named in the hash', () => {
    history.replaceState(null, '', '/#story=faa');
    const board = mountAppThree(root(), monthData);
    expect(board.story()).toBe('faa');
    expect(text('.month-title')).toContain('FAA');
  });

  it('shows a news item’s source when its mark is pressed, by click or by key, and hides it again', () => {
    mountAppThree(root(), monthData);
    const mark = document.querySelector('.month-news[data-news="resigns"]') as SVGElement;
    expect(mark.getAttribute('role')).toBe('button');
    expect(mark.getAttribute('tabindex')).toBe('0');
    expect(mark.getAttribute('aria-label')).toContain('Huang steps down as CEO');
    mark.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const card = document.querySelector('.month-source') as HTMLElement;
    expect(card.textContent).toContain('Who could replace the departed Jensen Huang as Nvidia CEO');
    const link = card.querySelector('a') as HTMLAnchorElement;
    expect(link.href).toBe(
      'https://www.aol.co.uk/articles/could-replace-departed-jensen-huang-000357000.html',
    );
    expect(link.textContent).toBe('Open the source: aol.co.uk');
    expect(link.rel).toContain('noopener');
    card.querySelector<HTMLElement>('.month-source-close')?.click();
    expect(document.querySelector('.month-source')).toBeNull();
    const again = document.querySelector('.month-news[data-news="affair"]') as SVGElement;
    again.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(text('.month-source')).toContain('zerohedge.com');
  });

  describe('the trades behind the totals', () => {
    const keydown = (target: Element, key: string, init: KeyboardEventInit = {}): KeyboardEvent => {
      const ev = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
      target.dispatchEvent(ev);
      return ev;
    };
    const market = (slug: string): HTMLElement =>
      [...document.querySelectorAll<HTMLElement>('.month-market')].find((m) =>
        m.textContent?.includes(slug),
      ) as HTMLElement;

    it('puts a collapsed "Show the n trades" toggle under each market that has trades', () => {
      mountAppThree(root(), monthData);
      const toggles = [...document.querySelectorAll<HTMLButtonElement>('.month-trades-toggle')];
      expect(toggles.map((b) => b.textContent)).toEqual([
        'Show the 126 new-wallet fills',
        'Show the 8 new-wallet fills',
      ]);
      for (const b of toggles) {
        expect(b.getAttribute('aria-expanded')).toBe('false');
        expect(
          (document.getElementById(b.getAttribute('aria-controls') ?? '') as HTMLElement).hidden,
        ).toBe(true);
      }
      // The market with no trades has no toggle.
      expect(market('market cap below').querySelector('.month-trades-toggle')).toBeNull();
    });

    it('lists the trades oldest first, with a before-the-news heading and a quiet marker', () => {
      mountAppThree(root(), monthData);
      const toggle = document.querySelector('.month-trades-toggle') as HTMLButtonElement;
      toggle.click();
      const open = document.querySelector('.month-trades-toggle') as HTMLButtonElement;
      expect(open.textContent).toBe('Hide the 126 new-wallet fills');
      expect(open.getAttribute('aria-expanded')).toBe('true');
      // Focus stays on the toggle after the page is rebuilt.
      expect(document.activeElement).toBe(open);
      const rows = [...document.querySelectorAll('.month-trades tbody tr.month-trade')];
      expect(rows).toHaveLength(126);
      const times = rows.map((r) => r.querySelector('.w-time')?.textContent ?? '');
      expect(times[0]).toBe('Nov 12, 06:00 UTC');
      expect(all('.month-trade-group')).toEqual(['Earlier', 'Before the news', 'After']);
      expect(document.querySelectorAll('.month-trade--before')).toHaveLength(15);
      expect(document.querySelector('.month-trade--before .month-trade-mark')?.textContent).toBe(
        'Before the news',
      );
      const first = rows[0] as HTMLElement;
      expect([...first.querySelectorAll('td')].map((c) => c.textContent)).toEqual([
        'Bought YES',
        '$1k',
        '→ YES',
        'Nov 12, 06:00 UTC',
        'W1',
        '6 hours',
        '',
      ]);
      // The cells are in the order a screen reader should say them.
      expect([...first.querySelectorAll('td')].map((c) => c.className.split(' ').pop())).toEqual([
        'w-did',
        'w-usd',
        'w-toward',
        'w-time',
        'w-wallet',
        'w-age',
        'w-before--no',
      ]);
      open.click();
      expect(document.querySelector('.month-trades tbody')).toBeNull();
    });

    it('opens a wallet’s drawer with every fill it made on the board, and a plain header', () => {
      mountAppThree(root(), monthData);
      const board = document.querySelector('.month-board') as HTMLElement;
      expect(board).not.toBeNull();
      const b = mountAppThree;
      void b;
      // W73 is in the FAA story.
      document.querySelectorAll<HTMLElement>('.tree button')[1]?.click();
      const link = document.querySelector(
        '.month-notable .month-wallet[data-wallet="W73"]',
      ) as HTMLButtonElement;
      expect(link.getAttribute('aria-label')).toBe('Show all fills by wallet W73');
      link.click();
      const dlg = document.querySelector('.evx-dlg') as HTMLElement;
      expect(dlg.getAttribute('role')).toBe('dialog');
      expect(dlg.getAttribute('aria-modal')).toBe('true');
      expect(document.getElementById(dlg.getAttribute('aria-labelledby') ?? '')?.textContent).toBe(
        'Wallet W73',
      );
      expect(text('.month-wallet-header')).toBe(
        'W73: 4 fills on 3 markets, all toward NO. Its first Polymarket activity was 2 days before its first fill here.',
      );
      expect(dlg.querySelectorAll('tbody tr')).toHaveLength(4);
      expect(location.hash).toBe('#wallet=W73');
      expect(dlg.querySelector('.evx-close')?.getAttribute('aria-label')).toBe(
        'Close the fills of wallet W73',
      );
      // Esc closes it, the hash goes back to the story and focus returns to the label.
      keydown(document.activeElement as Element, 'Escape');
      expect(document.querySelector('.evx-dlg')).toBeNull();
      expect(location.hash).toBe('#story=faa');
      expect((document.activeElement as HTMLElement).dataset['wallet']).toBe('W73');
      expect(root().querySelector('[inert]')).toBeNull();
    });

    it('traps focus in the drawer and keeps the board behind it still', () => {
      const board = mountAppThree(root(), monthData);
      board.select('faa');
      (document.querySelector('.month-wallet[data-wallet="W73"]') as HTMLButtonElement).click();
      const dlg = document.querySelector('.evx-dlg') as HTMLElement;
      expect(root().querySelector('.tick')?.hasAttribute('inert')).toBe(true);
      const items = [...dlg.querySelectorAll<HTMLElement>('button, [tabindex="0"]')];
      (items[items.length - 1] as HTMLElement).focus();
      const tab = keydown(document.activeElement as Element, 'Tab');
      expect(tab.defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(items[0]);
      const stray = vi.fn();
      root().addEventListener('keydown', stray);
      keydown(document.activeElement as Element, 'x');
      expect(stray).not.toHaveBeenCalled();
      (dlg.querySelector('.evx-close') as HTMLElement).click();
      expect(document.querySelector('.evx-dlg')).toBeNull();
    });

    it('opens the drawer named in #wallet=W73, on the story that wallet traded in', () => {
      history.replaceState(null, '', '/#wallet=W73');
      const board = mountAppThree(root(), monthData);
      expect(board.story()).toBe('faa');
      expect(text('.evx-dlg h2')).toBe('Wallet W73');
      history.replaceState(null, '', '/#wallet=W99999');
      document.body.innerHTML = '<div id="app"></div>';
      mountAppThree(root(), monthData);
      expect(document.querySelector('.evx-dlg')).toBeNull();
    });

    it('says what stands out under the markets, each line linked to a wallet', () => {
      const board = mountAppThree(root(), monthData);
      expect(all('.month-notable li > span')).toEqual([
        '3 h before the price jump, a 4-day-old wallet sold $16k of NO it had bought on Nov 18, under an hour after its first activity.',
        'A wallet under an hour old bought $5k of YES 8 h before the price jump.',
      ]);
      expect(
        [...document.querySelectorAll('.month-notable .month-wallet')].map((b) => b.textContent),
      ).toEqual(['W36', 'W41']);
      board.select('faa');
      expect(all('.month-notable li > span')).toContain(
        'One new wallet’s fills moved toward NO on 3 of the 4 markets.',
      );
      // The page order: the markets, then what stands out, then the record.
      const order = [...(document.querySelector('.month-story')?.children ?? [])].map(
        (c) => c.className,
      );
      expect(order.indexOf('month-markets')).toBeLessThan(order.indexOf('month-notable'));
      expect(order.indexOf('month-notable')).toBeLessThan(order.indexOf('month-record'));
    });

    it('shows nothing about the news in these lines before it is first seen', () => {
      const board = mountAppThree(root(), monthData);
      board.setPlayhead(0);
      expect(document.querySelector('.month-notable')).toBeNull();
      expect(document.querySelectorAll('.month-trade-group')).toHaveLength(0);
      expect(document.querySelectorAll('.month-trade--before')).toHaveLength(0);
    });

    it('says what was done on each row, with the side as a quiet second cue', () => {
      mountAppThree(root(), monthData);
      (document.querySelector('.month-trades-toggle') as HTMLButtonElement).click();
      const rows = [...document.querySelectorAll('.month-trades tbody tr.month-trade')];
      const cells = rows.map((r) => [...r.querySelectorAll('td')].map((c) => c.textContent));
      const did = (c: Array<string | null>): string | null => c[0] ?? null;
      const toward = (c: Array<string | null>): string | null => c[2] ?? null;
      // A sale of NO shares is a fill toward YES, and says so.
      expect(cells.some((c) => did(c) === 'Sold NO' && toward(c) === '→ YES')).toBe(true);
      expect(cells.some((c) => did(c) === 'Sold YES' && toward(c) === '→ NO')).toBe(true);
      expect(cells.every((c) => /^(Bought|Sold) (YES|NO)$/.test(did(c) ?? ''))).toBe(true);
      expect(document.querySelector('.month-trades tbody .month-quiet')).not.toBeNull();
    });

    it('shows W36’s sale of NO in its drawer and in the notable line', () => {
      mountAppThree(root(), monthData);
      (
        document.querySelector(
          '.month-notable .month-wallet[data-wallet="W36"]',
        ) as HTMLButtonElement
      ).click();
      const rows = [...document.querySelectorAll('.evx-dlg tbody tr')].map((r) =>
        [...r.querySelectorAll('td')].map((c) => c.textContent),
      );
      expect(rows.map((c) => [c[0], c[1], c[2]])).toEqual([
        ['Bought NO', '$18k', '→ NO'],
        ['Sold NO', '$16k', '→ YES'],
      ]);
      expect(
        [...document.querySelectorAll('.evx-dlg thead th')].map((h) => h.textContent),
      ).toContain('What was done');
    });

    it('explains “toward YES” from a ? by the totals, and in the footer', () => {
      mountAppThree(root(), monthData);
      const line = 'Buying YES or selling NO both move money toward YES.';
      const note = document.getElementById('month-explain') as HTMLElement;
      expect(note.hidden).toBe(true);
      expect(text('.foot')).toContain(line);
      const helps = [...document.querySelectorAll<HTMLButtonElement>('.month-help')];
      expect(helps).toHaveLength(2);
      expect(text('.kpis, .kp')).toContain('toward YES');
      for (const h of helps) {
        expect(h.getAttribute('aria-controls')).toBe('month-explain');
        expect(h.getAttribute('aria-expanded')).toBe('false');
      }
      (document.querySelector('[data-help="kpi"]') as HTMLButtonElement).click();
      expect((document.getElementById('month-explain') as HTMLElement).hidden).toBe(false);
      expect(text('#month-explain')).toBe(line);
      expect(document.activeElement?.getAttribute('data-help')).toBe('kpi');
      expect(document.querySelector('.month-help')?.getAttribute('aria-expanded')).toBe('true');
    });

    it('says what a card’s fill count covers, and how many came from new wallets', () => {
      mountAppThree(root(), monthData);
      const meta = all('.month-market .meta, .month-market .month-meta');
      expect(meta.join('\n')).toContain(
        '1,015 fills of $500+ in these weeks · 126 from new wallets',
      );
      expect(meta.join('\n')).toContain('No fills of $500+ in these weeks');
      expect(meta.join('\n')).toContain('200 fills of $500+ in these weeks · 8 from new wallets');
      expect(document.body.textContent).not.toMatch(/\d fills\b(?! of)/);
    });

    it('lays each drawer row out as cells a phone can stack, with the story named in one style', () => {
      const board = mountAppThree(root(), monthData);
      board.select('faa');
      (document.querySelector('.month-wallet[data-wallet="W73"]') as HTMLButtonElement).click();
      const rows = [...document.querySelectorAll('.month-wallet-table tbody tr')];
      expect(rows).toHaveLength(4);
      const first = rows[0] as HTMLElement;
      const cell = (c: string): string => first.querySelector(`.${c}`)?.textContent ?? '';
      // Reading order: what was done, dollars, side, time, story, market, age, then the news.
      expect([...first.querySelectorAll('td')].map((c) => c.className.split(' ').pop())).toEqual([
        'w-did',
        'w-usd',
        'w-toward',
        'w-time',
        'w-story',
        'w-market',
        'w-age',
        'w-before',
      ]);
      expect(cell('w-did')).toBe('Bought NO');
      expect(cell('w-usd')).toBe('$2.4k');
      expect(cell('w-toward')).toBe('→ NO');
      expect(cell('w-time')).toBe('Nov 14, 15:00 UTC');
      expect(cell('w-market')).toBe('FAA outage attributed to a foreign actor?');
      expect(cell('w-age')).toBe('2 days');
      expect(cell('w-story')).toBe('FAA outage');
      expect(cell('w-before')).toBe('Before the news');
      expect((rows[3] as HTMLElement).querySelector('.w-before')?.className).toContain(
        'w-before--no',
      );
      (document.querySelector('.evx-close') as HTMLElement).click();
    });

    it('puts the baseline under the before-the-news line, once the news is seen', () => {
      const board = mountAppThree(root(), monthData);
      const lines = all('.month-market .month-baseline');
      expect(lines).toEqual([
        'That was more than in 82 of its 137 earlier 72-hour windows (median $43k; the busiest, $79k, ended Nov 18). Ordinary for this market.',
        'No new-wallet fills in any of its 193 earlier 72-hour windows either.',
      ]);
      expect(text('.month-summary')).toContain(
        '1 market had enough history to compare, and it was ordinary.',
      );
      board.select('faa');
      expect(all('.month-market .month-baseline')).toEqual(
        Array(4).fill('Too little history before the window to say whether that was unusual.'),
      );
      board.select('nvidia');
      board.setPlayhead(0);
      expect(document.querySelectorAll('.month-baseline')).toHaveLength(0);
    });

    it('says "omen", never "tell", on every story', () => {
      const board = mountAppThree(root(), monthData);
      for (const id of ['nvidia', 'faa', 'rsa']) {
        board.select(id);
        const all = [
          document.body.textContent ?? '',
          ...Array.from(document.querySelectorAll('[title], [aria-label]')).map(
            (e) => `${e.getAttribute('title') ?? ''} ${e.getAttribute('aria-label') ?? ''}`,
          ),
        ];
        for (const w of all) expect(/\btells?\b/i.test(w), `${id}: ${w.slice(0, 80)}`).toBe(false);
      }
      expect(document.body.textContent).toContain(
        'An omen needs 30 settled markets before it gets a weight.',
      );
    });

    it('says in the footer that no address is stored', () => {
      mountAppThree(root(), monthData);
      expect(text('.foot')).toContain(
        'Wallets are labelled W1, W2…; no address is stored. Times are rounded to the hour and dollars to $10.',
      );
    });

    it('never uses a word that says what a wallet is or knew, on any story, with trades open', () => {
      const board = mountAppThree(root(), monthData);
      for (const id of ['nvidia', 'faa', 'rsa']) {
        board.select(id);
        for (const b of document.querySelectorAll<HTMLButtonElement>('.month-trades-toggle'))
          b.click();
        for (const p of [0, 120, SETTLED]) {
          board.setPlayhead(p);
          const body = document.querySelector('.month-board')?.textContent ?? '';
          expect(BANNED.test(body), `${id} at ${p.toString()}`).toBe(false);
          expect(ADVICE.test(body)).toBe(false);
        }
      }
    });
  });

  describe('replay', () => {
    it('shows nothing of a news item before it is first seen, and nothing of an outcome before it settles', () => {
      const board = mountAppThree(root(), monthData);
      board.setPlayhead(0);
      expect(document.querySelectorAll('.month-news')).toHaveLength(0);
      expect(document.querySelector('.month-finding')).toBeNull();
      expect(document.querySelector('.month-anchor')).toBeNull();
      expect(all('.month-verdict')).toEqual(Array(3).fill('Still open.'));
      // Nothing about the news in the market lines either.
      expect(all('.month-before')).toEqual(["This market isn't measured against a news item."]);
      const t = Date.parse('2026-11-13T00:45:00Z');
      board.setPlayhead(posAt('nvidia', t));
      expect(all('.month-news text')).toEqual([
        'Huang admits relationship with alleged Chinese spy',
        'Huang steps down as CEO',
      ]);
      expect(text('.month-board')).not.toContain('Board reinstates Huang');
    });

    it('does not reveal the press time of a price jump before GDELT has seen it', () => {
      const board = mountAppThree(root(), monthData);
      // After the jump (14:00) and before GDELT (21:30).
      board.setPlayhead(posAt('nvidia', Date.parse('2026-11-23T15:00:00Z')));
      expect(document.querySelector('.month-anchor')).not.toBeNull();
      expect(document.querySelector('.month-finding')).toBeNull();
      expect(document.body.textContent).not.toContain('21:30');
    });

    it('the asserts pass at every position', () => {
      const board = mountAppThree(root(), monthData);
      for (const id of ['nvidia', 'faa', 'rsa']) {
        board.select(id);
        for (const p of [0, 40, 100, 160, SETTLED]) {
          board.setPlayhead(p);
          expect(document.querySelectorAll('.asserts .al li')).toHaveLength(7);
          expect(
            document.querySelectorAll('.asserts .al li.bad'),
            `${id} at ${p.toString()}`,
          ).toHaveLength(0);
          expect(text('.asserts .rd')).toBe('7 / 7');
        }
      }
    });

    it('plays from the start, narrates with the Keeper, and ends on its closing line', () => {
      vi.useFakeTimers();
      const board = mountAppThree(root(), monthData);
      board.select('faa');
      expect(document.querySelector('.month-keeper')).toBeNull();
      board.play();
      expect(board.isPlaying()).toBe(true);
      expect(board.playhead()).toBe(0);
      expect(text('.month-keeper')).toContain('FAA outage: who moved money before the news?');
      vi.advanceTimersByTime(130 * (SETTLED + 5));
      expect(board.isPlaying()).toBe(false);
      expect(board.playhead()).toBe(SETTLED);
      expect(text('.month-keeper')).toBe(
        'Hack? Iran? Foreign actor? AI? Every one of those markets settled NO.',
      );
      board.setPlayhead(100);
      expect(document.querySelector('.month-keeper')).toBeNull();
      expect(text('.month-record')).toContain('Collecting');
    });
  });

  it('reads no advice anywhere on the page, for any story or position', () => {
    const board = mountAppThree(root(), monthData);
    for (const id of ['nvidia', 'faa', 'rsa']) {
      board.select(id);
      for (const p of [0, 100, SETTLED]) {
        board.setPlayhead(p);
        const words = [...document.querySelectorAll('.month-story, .index, .tick, .foot')].map(
          (e) => e.textContent ?? '',
        );
        for (const w of words) expect(ADVICE.test(w), w).toBe(false);
      }
    }
  });

  it('has a replay bar with a name on every control', () => {
    mountAppThree(root(), monthData);
    expect(document.querySelector('.play')?.getAttribute('aria-label')).toBe('Play replay');
    expect(document.querySelector('.scrub input')?.getAttribute('aria-label')).toBe('Replay time');
    expect(all('.scrub .seg button')).toEqual(['1×', '5×', '20×']);
    expect(text('.when')).toMatch(/UTC$/);
  });
});

describe('found by rule', () => {
  const trending = JSON.parse(
    readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), '../../../fixtures/omens/trending.json'),
      'utf8',
    ),
  ) as unknown;
  const root = (): HTMLElement => document.getElementById('app') as HTMLElement;
  const text = (q: string): string => document.querySelector(q)?.textContent ?? '';
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    history.replaceState(null, '', '/');
  });

  it('lists the stories under the hand-checked ones, with the rule in one line', () => {
    mountAppThree(root(), monthData, trending);
    const order = Array.from(document.querySelectorAll('.index > *')).map((e) => e.className);
    expect(order.indexOf('tree')).toBeLessThan(order.indexOf('month-trend'));
    expect(text('.month-trend h2')).toBe('Found by rule');
    expect(text('.month-trend-rule')).toBe(
      'Polymarket events opened in the last 30 days with $250k+ traded, grouped by shared tags.',
    );
    expect(
      Array.from(document.querySelectorAll('.month-trend-btn .lbl')).map((e) => e.textContent),
    ).toEqual([
      'Jensen Huang',
      'Iran Ceasefire',
      'Ground Stop',
      'Anthropic IPO',
      'Rubio',
      'Russia x Ukraine energy ceasefire',
    ]);
    expect(text('.month-trend-btn .g')).toBe('10 events · $54.8M');
    expect(text('.month-trend-summary')).toMatch(
      /^Of \d+ rule-found markets with a big price move, \d+ had new-wallet money that was unusual for the market in the 72 h before it(; \d+ beat their history on under \$10k)?\./,
    );
  });

  it('opens a drawer with the story’s markets, where new money went and why there is no window', () => {
    mountAppThree(root(), monthData, trending);
    (
      document.querySelector('.month-trend-btn[data-trend="jensen-huang"]') as HTMLButtonElement
    ).click();
    const dlg = document.querySelector('.evx-dlg') as HTMLElement;
    expect(dlg.getAttribute('role')).toBe('dialog');
    expect(text('.evx-dlg h2')).toBe('Jensen Huang');
    expect(location.hash).toBe('#trend=jensen-huang');
    expect(text('.trend-status')).toBe(
      "News time not measured (GDELT didn't answer on Dec 4); measured against the first big price move instead.",
    );
    // Each market says when the price moved and what new wallets did before, or that it never moved.
    const moves = Array.from(dlg.querySelectorAll('.trend-move')).map((e) => e.textContent ?? '');
    expect(moves).toHaveLength(4);
    for (const l of moves)
      expect(l).toMatch(
        /^(The price moved from \d+(\.\d)?% to \d+(\.\d)?% by \w+ \d+, \d\d:00 UTC\. In the 72 h before, new-wallet fills moved \$[\d.]+k? toward YES and \$[\d.]+k? toward NO\.|The price never moved 30 points within 72 hours, so there is no moment to measure before\.)$/,
      );
    expect(dlg.querySelectorAll('.trend-baseline').length).toBeGreaterThan(0);
    expect(text('.trend-baseline')).toMatch(
      /(Ordinary|Unusual) for this market\.$|too small to call unusual\.$|^Too little history|either\.$/,
    );
    expect(dlg.querySelectorAll('.trend-market')).toHaveLength(4);
    expect(text('.trend-market .trend-counts')).toMatch(
      /^Opened \w+ \d+ · \$[\d.]+M traded · [\d,]+ fills of \$500\+ in the last 30 days/,
    );
    expect(text('.trend-market .trend-money')).toMatch(
      /^Over the 30 days, (new-wallet fills moved \$[\d.]+k? toward YES and \$[\d.]+k? toward NO|no new-wallet fills)\.$/,
    );
    expect(dlg.querySelectorAll('.trend-largest li').length).toBeGreaterThan(0);
    expect(text('.trend-largest li')).toMatch(
      /^(Bought|Sold) (YES|NO) \$[\d.]+k? → (YES|NO) · T\d+ · /,
    );
    // No verdict, lean or record in it.
    expect(dlg.textContent).not.toMatch(
      /\b(leaned|lean|verdict|right way|Killed|too few to grade)\b/i,
    );
    // Esc closes it and the story is back in the hash.
    dlg.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(document.querySelector('.evx-dlg')).toBeNull();
    expect(location.hash).toBe('#story=nvidia');
    expect((document.activeElement as HTMLElement).dataset['trend']).toBe('jensen-huang');
  });

  it('opens the drawer named in #trend=…', () => {
    history.replaceState(null, '', '/#trend=ground-stop');
    mountAppThree(root(), monthData, trending);
    expect(text('.evx-dlg h2')).toBe('Ground Stop');
  });

  it('adds the assert, and it passes', () => {
    mountAppThree(root(), monthData, trending);
    const labels = Array.from(document.querySelectorAll('.asserts .al li')).map(
      (l) => l.textContent ?? '',
    );
    expect(labels.some((l) => l.includes('Trending fills sum to their totals'))).toBe(true);
    expect(text('.asserts .rd')).toBe('8 / 8');
    expect(document.querySelectorAll('.asserts .al li.bad')).toHaveLength(0);
  });

  it('is not there without the file', () => {
    mountAppThree(root(), monthData);
    expect((document.querySelector('.month-trend') as HTMLElement).hidden).toBe(true);
  });
});
