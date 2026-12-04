// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ADVICE, DEFAULT_PLAYHEAD, LASTH, SETTLED } from '@kiroween/skeleton';
import type { ForwardSource, ForwardState } from '@kiroween/skeleton';
import { layoutTree } from '@kiroween/skeleton';
import { buildAppOneTree } from './seed.js';
import { CALL_KEY, callVerdict, leadsPriceText, parseBoardData } from '@kiroween/skeleton';
import boardData from '../../../fixtures/omens/board-data.json';
import { mountAppOne as mountWithFeed } from './main.js';

const island = (): string => document.querySelector('.island')?.textContent ?? '';

/** A fixed clock for the Forward tab. */
const NOW = (): number => Date.parse('2026-12-02T06:00:00Z');

/** What the Forward tab shows in tests: two fixed heads and no sockets, ever. */
const STUB_HEADS = [
  {
    id: 'e2',
    head: 'ab'.repeat(32),
    createdAt: Date.parse('2026-12-02T05:00:00Z') / 1000,
    relays: ['a', 'b'],
  },
  {
    id: 'e1',
    head: 'cd'.repeat(32),
    createdAt: Date.parse('2026-12-02T04:00:00Z') / 1000,
    relays: ['a'],
  },
];
function quietFeed(): ForwardSource {
  const state: ForwardState = {
    heads: STUB_HEADS,
    relays: {
      'wss://relay.damus.io': 'open',
      'wss://nos.lol': 'open',
      'wss://relay.primal.net': 'open',
    },
    answered: true,
    unreachable: false,
  };
  return { start() {}, stop() {}, state: () => state, subscribe: () => () => undefined };
}

/** Mount the board with a feed that never touches the network unless the test gives its own. */
const mountAppOne = (
  root: HTMLElement,
  forward: ForwardSource = quietFeed(),
  now: () => number = NOW,
  initialPlayhead?: number,
): ReturnType<typeof mountWithFeed> => mountWithFeed(root, forward, now, initialPlayhead);

describe('app-one smoke', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    // The call card is asked once per session; these tests start with it answered.
    sessionStorage.setItem(CALL_KEY, 'skip');
  });

  it('mounts without throwing and shows the lead question in the index', () => {
    const ui = mountAppOne(document.getElementById('app') as HTMLElement);
    expect(ui).toBeDefined();
    const labels = [...document.querySelectorAll('.index .lbl')].map((n) => n.textContent);
    expect(labels).toContain('US strikes Iran');
    expect(labels).toContain('Hormuz closure');
    expect(labels).toContain('China × Taiwan');
  });

  it('opens with the playhead at the last replay position, drawn in full', () => {
    const ui = mountAppOne(document.getElementById('app') as HTMLElement);
    expect(DEFAULT_PLAYHEAD).toBe(SETTLED);
    expect(ui.getPlayhead()).toBe(SETTLED);
    expect(SETTLED).toBeGreaterThan(LASTH);
    expect((document.querySelector('.scrub input') as HTMLInputElement).value).toBe(
      String(SETTLED),
    );
    expect(document.querySelector('.scrub .when')?.textContent).toBe('Settled');
    expect(island()).toContain('Settled YES');
  });

  it('Play from the settle rewinds to Feb 20 and plays forward', () => {
    vi.useFakeTimers();
    try {
      const ui = mountAppOne(document.getElementById('app') as HTMLElement);
      ui.play();
      expect(ui.getPlayhead()).toBe(0);
      vi.advanceTimersByTime(1000);
      expect(ui.getPlayhead()).toBeGreaterThan(0);
      ui.pause();
    } finally {
      vi.useRealTimers();
    }
  });

  it('gives the lead most of the Front page and the ungraded questions a small share', () => {
    const rect = layoutTree(buildAppOneTree());
    const area = (id: string): number => {
      const r = (function find(x: typeof rect): typeof rect | undefined {
        if (x.id === id) return x;
        for (const c of x.children) {
          const hit = find(c);
          if (hit !== undefined) return hit;
        }
        return undefined;
      })(rect);
      return r === undefined ? 0 : (r.x1 - r.x0) * (r.y1 - r.y0);
    };
    const total = area('iran') + area('hormuz') + area('taiwan');
    expect(area('iran') / total).toBeGreaterThan(0.7);
    expect(area('hormuz')).toBeCloseTo(area('taiwan'), 0);
  });

  it('draws the haunt: tombstones, a candle, the raven, the spider and a cobweb', () => {
    mountAppOne(document.getElementById('app') as HTMLElement);
    const arts = (): string[] =>
      [...document.querySelectorAll<HTMLElement>('.cell-art, .card-art')].map(
        (a) => a.dataset['art'] ?? '',
      );
    expect(arts()).toContain('tombstone');
    expect(arts()).toContain('candle');
    expect(document.querySelector('.index .cobweb svg')).not.toBeNull();
    // All seven asserts pass, so the spider hangs from the Asserts panel.
    expect(document.querySelectorAll('.asserts .al li.bad')).toHaveLength(0);
    expect(document.querySelector<HTMLElement>('.asserts .spider')?.hidden).toBe(false);
    expect(document.querySelector('.asserts .spider')?.getAttribute('aria-hidden')).toBe('true');
    // The killed score card carries the tombstone.
    expect(document.querySelector('.card--killed .card-art')?.getAttribute('data-art')).toBe(
      'tombstone',
    );
  });

  describe('the Forward tab with a stubbed feed', () => {
    it('lists the stub heads, newest first, and opens no socket', () => {
      mountAppOne(document.getElementById('app') as HTMLElement);
      (
        [...document.querySelectorAll<HTMLButtonElement>('.chart .seg button')].find(
          (b) => b.textContent === 'Forward',
        ) as HTMLButtonElement
      ).click();
      const rows = [...document.querySelectorAll('.pane.fwd tbody tr')];
      expect(rows).toHaveLength(2);
      expect(rows[0]?.textContent).toContain('abababab');
      expect(rows[1]?.textContent).toContain('cdcdcdcd');
      expect(rows[0]?.textContent).toContain('2 of 3');
    });
  });

  describe('the same words everywhere', () => {
    /** Every label, tooltip and readout the board shows, tab by tab and hour by hour. */
    function visibleWords(ui: ReturnType<typeof mountAppOne>): string[] {
      const out: string[] = [];
      const collect = (): void => {
        const root = document.getElementById('app') as HTMLElement;
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n !== null; n = walker.nextNode()) {
          // The Forward tab's "Gap" rows are gaps in the publisher's log, not the difference.
          if ((n.parentElement as HTMLElement).closest('.fwd-gap') === null)
            out.push(n.textContent ?? '');
        }
        for (const e of root.querySelectorAll<HTMLElement>('[title]')) out.push(e.title);
        for (const e of root.querySelectorAll<HTMLElement>('[aria-label]'))
          out.push(e.getAttribute('aria-label') ?? '');
      };
      for (const p of [0, 40, 120, SETTLED]) {
        ui.setPlayhead(p);
        for (const tab of ['Event', 'Wire', 'Record', 'Forward']) {
          [...document.querySelectorAll<HTMLElement>('.chart .seg button')]
            .find((b) => b.textContent === tab)
            ?.click();
          collect();
        }
      }
      return out;
    }

    it('says With the omens and Difference, never the old Tells and Gap, for the two quantities', async () => {
      const ui = mountAppOne(document.getElementById('app') as HTMLElement);
      await vi.waitFor(() => {
        expect(document.querySelector('.island')?.textContent).toContain('Settled');
      });
      const texts = visibleWords(ui);
      expect(texts.length).toBeGreaterThan(50);
      // The two quantities are labelled with the new words somewhere on the board.
      expect(texts.some((t) => t.includes('With the omens'))).toBe(true);
      expect(texts.some((t) => t.includes('Difference'))).toBe(true);
      const old = texts.filter((t) => /(^|[\s·])(Tells|Gap)([\s·:]|$)/.test(t));
      expect(old, old.join(' | ')).toEqual([]);
      expect(texts.filter((t) => /max gap/i.test(t))).toEqual([]);
    });

    it('the Island and the chart readout use the new words', async () => {
      const ui = mountAppOne(
        document.getElementById('app') as HTMLElement,
        undefined,
        undefined,
        40,
      );
      await vi.waitFor(() => {
        expect(document.querySelector('.island')?.textContent).toContain('With the omens');
      });
      expect(document.querySelector('.island')?.textContent).toContain('Market');
      expect(document.querySelector('.chart .rd')?.textContent).toContain('Difference');
      ui.pause();
    });
  });

  describe('the call', () => {
    const root = (): HTMLElement => document.getElementById('app') as HTMLElement;
    const card = (): HTMLElement | null => document.querySelector('.call');
    beforeEach(() => {
      sessionStorage.clear();
      history.replaceState(null, '', '/');
    });

    it('opens at the start with a card that has a name and three ways to start the replay', () => {
      const ui = mountAppOne(root());
      expect(ui.getPlayhead()).toBe(0);
      const c = card() as HTMLElement;
      expect(c.getAttribute('role')).toBe('dialog');
      expect(c.getAttribute('aria-label')).toBe('Make your call');
      expect(c.querySelector('.call-text')?.textContent).toBe(
        'Feb 20. Tankers are surging: 14 aircraft, well above normal. The market says 26%. Will the US strike Iran by Feb 28?',
      );
      expect([...c.querySelectorAll('button')].map((b) => b.textContent)).toEqual([
        "Yes, it's coming",
        "No, it's routine",
        'Skip',
      ]);
      expect(document.activeElement?.textContent).toBe("Yes, it's coming");
      ui.pause();
    });

    it('each answer starts the replay and is kept for the session only', () => {
      for (const [index, stored] of [
        [0, 'yes'],
        [1, 'no'],
        [2, 'skip'],
      ] as const) {
        sessionStorage.clear();
        document.body.innerHTML = '<div id="app"></div>';
        const ui = mountAppOne(root());
        (card()?.querySelectorAll('button')[index] as HTMLElement).click();
        expect(card()).toBeNull();
        expect(ui.isPlaying()).toBe(true);
        expect(sessionStorage.getItem(CALL_KEY)).toBe(stored);
        ui.pause();
        expect(localStorage.getItem(CALL_KEY)).toBeNull();
      }
    });

    it('Esc is Skip, and the board’s own shortcuts stay out of the card', () => {
      const ui = mountAppOne(root());
      const stray = vi.fn();
      root().addEventListener('keydown', stray);
      (document.activeElement as Element).dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
      );
      expect(card()).toBeNull();
      expect(sessionStorage.getItem(CALL_KEY)).toBe('skip');
      expect(ui.isPlaying()).toBe(true);
      expect(stray).not.toHaveBeenCalled();
      ui.pause();
    });

    it('does not ask again after a reload in the same session, and opens at the settle', () => {
      sessionStorage.setItem(CALL_KEY, 'no');
      const ui = mountAppOne(root());
      expect(card()).toBeNull();
      expect(ui.getPlayhead()).toBe(SETTLED);
    });

    it('does not ask when opened from a link or at a chosen time', () => {
      history.replaceState(null, '', '/#tell=tankers');
      expect(mountAppOne(root()) && card()).toBeNull();
      history.replaceState(null, '', '/#market=508671');
      expect(mountAppOne(root()) && card()).toBeNull();
      history.replaceState(null, '', '/');
      const ui = mountAppOne(root(), undefined, undefined, 80);
      expect(card()).toBeNull();
      expect(ui.getPlayhead()).toBe(80);
    });

    it('the Keeper answers the call at the settle from the data', () => {
      const data = parseBoardData(boardData);
      expect(callVerdict(data, 'yes')).toContain('You said yes.');
    });
  });

  describe('evidence', () => {
    beforeEach(() => {
      history.replaceState(null, '', '/');
    });
    const card = (tell: string): HTMLElement =>
      document.querySelector(`.card[data-tell="${tell}"]`) as HTMLElement;

    it('the counts on a score card are buttons with names, and each opens exactly its rows', () => {
      mountAppOne(document.getElementById('app') as HTMLElement);
      const btns = [...card('tankers').querySelectorAll<HTMLElement>('.ev-btn[data-kind]')];
      expect(btns.map((b) => b.textContent)).toEqual(['14 hits', '47 false alarms', '84 misses']);
      expect(btns.map((b) => b.getAttribute('aria-label'))).toEqual([
        'Show the 14 hits for Tankers',
        'Show the 47 false alarms for Tankers',
        'Show the 84 misses for Tankers',
      ]);
      expect(
        [...card('fresh-wallets').querySelectorAll('.ev-btn[data-kind]')].map((b) => b.textContent),
      ).toEqual(['16 hits', '18 false alarms', '82 misses']);
      (btns[1] as HTMLElement).click();
      expect(document.querySelector('.evx-dlg h2')?.textContent).toBe('Tankers: 47 false alarms');
      expect(document.querySelectorAll('.evx-dlg tbody tr')).toHaveLength(47);
      document.querySelector<HTMLElement>('.evx-close')?.click();
      expect(document.querySelector('.evx-dlg')).toBeNull();
    });

    it('a card shows the separate weeks behind its counts', () => {
      mountAppOne(document.getElementById('app') as HTMLElement);
      expect(card('tankers').querySelector('.weeks-line')?.textContent).toBe(
        'on 6 · 14 · 40 weeks',
      );
      expect(card('fresh-wallets').querySelector('.weeks-line')?.textContent).toBe(
        'on 8 · 6 · 46 weeks',
      );
      expect(card('pizza')?.querySelector('.weeks-line') ?? null).toBeNull();
    });

    it('each card with lead-lag evidence has a Who moves first? button beside the counts', () => {
      mountAppOne(document.getElementById('app') as HTMLElement);
      for (const tell of ['fresh-wallets', 'tankers']) {
        const btn = card(tell).querySelector<HTMLElement>('.lead-btn') as HTMLElement;
        expect(btn.textContent).toBe('Who moves first?');
        expect(btn.getAttribute('aria-label')).toMatch(/^Who moves first, .+ or the price\?/);
        expect(btn.parentElement?.querySelectorAll('.ev-btn[data-kind]')).toHaveLength(3);
      }
      expect(card('pizza')?.querySelector('.lead-btn') ?? null).toBeNull();
      card('fresh-wallets').querySelector<HTMLElement>('.lead-btn')?.click();
      expect(document.querySelector('.evx-dlg--lead .evx-lead-headline')?.textContent).toContain(
        'New-wallet money comes first, by about 1 hour.',
      );
      expect(location.hash).toBe('#tell=fresh-wallets&view=lead');
    });

    it('the "Leads the price" line is the computed one, and never the stored string', () => {
      const data = parseBoardData(boardData);
      mountAppOne(document.getElementById('app') as HTMLElement);
      for (const tell of ['fresh-wallets', 'tankers']) {
        const shown = card(tell).querySelector('.lead-line')?.textContent;
        expect(shown, tell).toBe(`Leads the price: ${leadsPriceText(data, tell)}`);
      }
      expect(card('fresh-wallets').querySelector('.lead-line')?.textContent).toBe(
        'Leads the price: about 1 h (Granger p<1e-17, reverse p=0.45)',
      );
      expect(card('tankers').querySelector('.lead-line')?.textContent).toBe(
        'Leads the price: no (lagged corr -0.06 forward, -0.08 back, n=215)',
      );
      // The older run's number must not be on the board anywhere.
      expect(document.getElementById('app')?.textContent).not.toContain('0.47');
    });

    it('#tell=fresh-wallets&view=lead opens the panel on load', () => {
      history.replaceState(null, '', '/#tell=fresh-wallets&view=lead');
      mountAppOne(document.getElementById('app') as HTMLElement);
      expect(document.querySelector('.evx-dlg--lead')).not.toBeNull();
      expect(card('fresh-wallets').classList.contains('card--focus')).toBe(true);
    });

    it('a Killed card says why it died, from its own numbers', () => {
      mountAppOne(document.getElementById('app') as HTMLElement);
      expect(card('tankers').querySelector('.why')?.textContent).toBe(
        'It fired 61 times on 14 separate weeks; 47 were false alarms: when it fired, YES came 0.24 of the time, below the 0.31 base rate.',
      );
      expect(card('fresh-wallets').querySelector('.why')?.textContent).toContain(
        'The wallets move before the price',
      );
      expect(card('fresh-wallets').querySelector('.why')?.textContent).toContain(
        'worse by 0.007 (ΔBrier −0.007 vs the market with a base-rate shift)',
      );
    });

    it('a square in the Record grid opens that market’s case file', () => {
      mountAppOne(document.getElementById('app') as HTMLElement);
      const squares = document.querySelectorAll<HTMLElement>('.tape button');
      expect(squares.length).toBeGreaterThan(90);
      (squares[0] as HTMLElement).click();
      const dlg = document.querySelector('.evx-dlg--case') as HTMLElement;
      expect(dlg.querySelector('h2')?.textContent).toBe(squares[0]?.getAttribute('aria-label'));
      expect(location.hash).toMatch(/^#market=/);
    });

    it('Copy verdict copies the text and briefly says Copied', async () => {
      const writeText = vi.fn(() => Promise.resolve());
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
      mountAppOne(document.getElementById('app') as HTMLElement);
      const btn = card('tankers').querySelector<HTMLElement>('.copy') as HTMLElement;
      expect(btn.textContent).toBe('Copy verdict');
      expect(btn.getAttribute('aria-label')).toBe('Copy the verdict on Tankers');
      btn.click();
      await vi.waitFor(() => {
        expect(card('tankers').querySelector('[role="status"]')?.textContent).toBe('Copied');
      });
      const text = (writeText.mock.calls[0] as unknown as [string])[0];
      expect(text).toMatch(
        /^Tankers as a strike omen: 14 hits, 47 false alarms \(on 14 separate weeks\), 84 misses on 96 settled Polymarket markets\. Adding it didn't beat the market\. .+#tell=tankers$/,
      );
      expect(card('pizza')?.querySelector('.copy') ?? null).toBeNull();
    });

    it('#tell=tankers opens the board with that card in focus and its drawer open', () => {
      history.replaceState(null, '', '/#tell=tankers');
      mountAppOne(document.getElementById('app') as HTMLElement);
      expect(card('tankers').classList.contains('card--focus')).toBe(true);
      expect(document.querySelector('.evx-dlg h2')?.textContent).toBe('Tankers: 14 hits');
      keydownEsc();
      expect(document.querySelector('.evx-dlg')).toBeNull();
      expect(document.activeElement).toBe(card('tankers'));
    });

    function keydownEsc(): void {
      (document.activeElement as Element).dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
      );
    }

    it('keeps the replay and the 7 asserts working while a dialog is open', () => {
      const ui = mountAppOne(document.getElementById('app') as HTMLElement);
      card('tankers').querySelector<HTMLElement>('.ev-btn')?.click();
      expect(ui.getPlayhead()).toBeGreaterThan(0);
      expect(document.querySelectorAll('.asserts .al li')).toHaveLength(7);
      expect(document.querySelectorAll('.asserts .al li.bad')).toHaveLength(0);
    });
  });

  it('shows Settled YES in the Island at SETTLED', async () => {
    const ui = mountAppOne(document.getElementById('app') as HTMLElement);
    ui.setPlayhead(SETTLED);
    await vi.waitFor(() => {
      expect(island()).toContain('Settled YES');
    });
  });

  describe('desk', () => {
    const text = (sel: string): string => document.querySelector(sel)?.textContent ?? '';
    // These read the replay from the first hour; the board itself opens at the settle.
    const mount = (): ReturnType<typeof mountAppOne> =>
      mountAppOne(document.getElementById('app') as HTMLElement, undefined, undefined, 0);

    it('ticker shows the wallet reading, fires, max gap, notes and both Brier scores', () => {
      mount();
      const t = text('.kpis');
      for (const label of [
        'Wallets 72 h',
        'Omen firings',
        'Hours over $100k',
        'Biggest disagreement',
        'Notes',
        'Brier, market',
        'Brier, ours',
      ]) {
        expect(t).toContain(label);
      }
      expect(t).not.toContain('Connection fired');
      expect(t).not.toContain('Max gap');
      // Each label carries a one-sentence tooltip.
      const tips = [...document.querySelectorAll<HTMLElement>('.kpis dt[title]')].map(
        (d) => d.title,
      );
      expect(tips).toHaveLength(3);
      expect(tips[0]).toContain('over its $10k line');
      expect(tips[1]).toContain('$100k or more on YES in 72 hours');
      expect(tips[2]).toContain('widest difference');
      expect(t).toContain('$224k');
      expect(t).toContain('0.1975');
      // Ours is M2, the model in use.
      expect(t).toContain('0.2258');
      expect(t).not.toContain('0.2261');
    });

    it('asserts panel computes every check, all passing, and follows the playhead', async () => {
      const ui = mount();
      expect(document.querySelectorAll('.asserts .al li')).toHaveLength(7);
      expect(document.querySelectorAll('.asserts .al li.bad')).toHaveLength(0);
      expect(text('.asserts .rd')).toBe('7 / 7');
      expect(text('.asserts .al li')).toContain('Fit before each hour');
      const counts = (): string[] =>
        [...document.querySelectorAll('.asserts .al li b')].map((b) => b.textContent ?? '');
      expect(counts()[0]).toBe('1');
      ui.setPlayhead(100);
      await vi.waitFor(() => {
        expect(counts()[0]).toBe('101');
      });
      expect(document.querySelectorAll('.asserts .al li.bad')).toHaveLength(0);
    });

    it('scorecard has the five-model leaderboard, the headline skill and the fresh-wallet card', () => {
      mount();
      const s = text('.score');
      const rows = [...document.querySelectorAll('.score .lbr')].map((r) => r.textContent);
      expect(rows).toEqual([
        'Market0.1975',
        '+ base-rate shift0.2196',
        '+ tankers0.2194',
        '+ fresh wallets0.2261',
        '+ both omensIn use0.2258',
      ]);
      expect(s).toContain('Brier skill vs market −0.143 [−0.233, −0.068]');
      for (const v of ['16 hits', '18 false alarms', '82 misses', '0.43', '+0.13', '−0.007']) {
        expect(s).toContain(v);
      }
      expect(s).toContain('318 rows · 96 markets');
      expect(s).not.toContain('n = 116');
    });

    it("scorecard shows tankers as killed, with the study's numbers", () => {
      mount();
      const t = document.querySelector('.score .card[data-tell="tankers"]')?.textContent ?? '';
      for (const v of [
        'Killed',
        '318 rows · 96 markets',
        'Weight 0 (killed)',
        'Fired on 61 of 318 rows',
        '14 hits',
        '47 false alarms',
        '84 misses',
        '0.24',
        'Base rate 0.31',
        '−0.07',
        '[−0.15, +0.02]',
        'ΔBrier',
        'vs the market with a base-rate shift',
        '+0.000',
        '[−0.005, +0.005]',
        'Leads the price: no (lagged corr -0.06 forward, -0.08 back, n=215)',
      ]) {
        expect(t).toContain(v);
      }
      expect(t).not.toContain('Pending');
      expect(t).not.toContain('n = 145');
    });

    it('scorecard shows a card per tell from fixtures/omens/cards; pizza is ungraded at weight 0 with low n', () => {
      mount();
      const cards = [...document.querySelectorAll<HTMLElement>('.score .card[data-tell]')];
      expect(cards.map((c) => c.dataset['tell']).sort()).toEqual([
        'fresh-wallets',
        'pizza',
        'tankers',
      ]);
      const by = (t: string): string =>
        cards.find((c) => c.dataset['tell'] === t)?.textContent ?? '';
      expect(by('fresh-wallets')).toContain('Weight 0 (killed)');
      expect(by('tankers')).toContain('Weight 0 (killed)');
      expect(by('pizza')).toContain('Ungraded');
      expect(by('pizza')).toContain('n = 0');
      expect(by('pizza')).not.toContain('rows');
      expect(by('pizza')).toContain('low n');
      expect(by('pizza')).toContain('Weight 0 (ungraded)');
      expect(by('pizza')).toContain('Collecting');
    });

    it('footer carries the prereg, input hash, model fit and rows', () => {
      mount();
      const f = text('.foot');
      expect(f).toContain('94fa87ee1f17');
      expect(f).toContain('1b99a574633d');
      expect(f).toContain('M2');
      expect(f).not.toContain('M2W');
      expect(f).toContain('318 rows · 96 markets');
      expect(f).toContain('Esc');
    });

    it('tabs: Wire lists rows newest first, Record shows the 96-market tape', async () => {
      const ui = mount();
      ui.setPlayhead(60);
      await vi.waitFor(() => {
        expect(text('.when')).toContain('Feb 22');
      });
      const tabButton = (name: string): HTMLButtonElement =>
        [...document.querySelectorAll<HTMLButtonElement>('.chart .seg button')].find(
          (b) => b.textContent === name,
        ) as HTMLButtonElement;
      tabButton('Wire').click();
      const hs = [...document.querySelectorAll<HTMLElement>('.wire tbody tr[data-h]')].map((r) =>
        Number(r.dataset['h']),
      );
      expect(hs.length).toBeGreaterThan(48);
      expect(hs).toEqual([...hs].sort((a, b) => b - a));
      expect(Math.max(...hs)).toBe(60);
      tabButton('Record').click();
      expect(document.querySelectorAll('.tape button')).toHaveLength(96);
      expect(text('.chart .rd')).toContain('318 rows');
    });

    /** A feed that never touches the network. */
    function fakeFeed(
      initial: ForwardState,
    ): ForwardSource & { push: (s: ForwardState) => void; started: number } {
      let st = initial;
      const subs = new Set<(s: ForwardState) => void>();
      return {
        started: 0,
        start() {
          this.started++;
        },
        stop() {},
        state: () => st,
        subscribe(fn) {
          subs.add(fn);
          return () => subs.delete(fn);
        },
        push(next) {
          st = next;
          for (const fn of subs) fn(st);
        },
      };
    }
    const relays = {
      'wss://relay.damus.io': 'open',
      'wss://nos.lol': 'open',
      'wss://relay.primal.net': 'connecting',
    } as const;
    const forwardTab = (): HTMLButtonElement =>
      [...document.querySelectorAll<HTMLButtonElement>('.chart .seg button')].find(
        (b) => b.textContent === 'Forward',
      ) as HTMLButtonElement;

    it('Forward tab: starts the feed on first open, shows the status line, lists heads live', () => {
      const feed = fakeFeed({
        heads: [],
        relays: { ...relays },
        answered: false,
        unreachable: false,
      });
      mountAppOne(document.getElementById('app') as HTMLElement, feed, NOW);
      expect(feed.started).toBe(0);
      forwardTab().click();
      forwardTab().click();
      expect(feed.started).toBe(1);
      expect(text('.fwd-status')).toBe(
        'Forward test: logging since Nov 24 · gaps shown · 0 settled · scored on Jan 1',
      );
      expect(text('.pane.fwd')).toContain('Connecting');

      const head = 'ab'.repeat(32);
      feed.push({
        heads: [
          {
            id: 'e2',
            head,
            createdAt: Date.parse('2026-12-02T05:00:00Z') / 1000,
            relays: ['a', 'b'],
          },
          {
            id: 'e1',
            head: 'cd'.repeat(32),
            createdAt: Date.parse('2026-12-02T04:00:00Z') / 1000,
            relays: ['a'],
          },
        ],
        relays: { ...relays },
        answered: true,
        unreachable: false,
      });
      const rows = [...document.querySelectorAll('.pane.fwd tbody tr')].map((r) =>
        [...r.querySelectorAll('td')].map((c) => c.textContent),
      );
      expect(rows).toEqual([
        ['Dec 2, 05:00 UTC', 'abababab…abababab', '2 of 3'],
        ['Dec 2, 04:00 UTC', 'cdcdcdcd…cdcdcdcd', '1 of 3'],
      ]);
      expect(document.querySelector('.pane.fwd td.n')?.getAttribute('title')).toBe(head);
    });

    it('Forward tab: a stalled publisher shows a top gap row up to now, whichever relays answered', () => {
      const newest = Date.parse('2026-11-27T04:11:18Z') / 1000;
      const feed = fakeFeed({
        heads: [
          { id: 'e1', head: 'ab'.repeat(32), createdAt: newest, relays: ['a'] },
          { id: 'e0', head: 'cd'.repeat(32), createdAt: newest - 3600, relays: ['a'] },
        ],
        relays: { ...relays },
        answered: true,
        unreachable: false,
      });
      mountAppOne(document.getElementById('app') as HTMLElement, feed, NOW);
      forwardTab().click();
      const rows = [...document.querySelectorAll('.pane.fwd tbody tr')];
      expect(rows[0]?.className).toBe('fwd-gap');
      expect(rows[0]?.textContent).toBe('Gap · Nov 27, 04:11 UTC → now · no head published');
      expect(rows[1]?.textContent).toContain('Nov 27, 04:11 UTC');
      expect(rows.filter((r) => r.className === 'fwd-gap')).toHaveLength(1);
    });

    it('Forward tab: Relays unreachable, and the replay keeps working', async () => {
      const feed = fakeFeed({
        heads: [],
        relays: { ...relays },
        answered: false,
        unreachable: false,
      });
      const ui = mountAppOne(document.getElementById('app') as HTMLElement, feed, NOW);
      forwardTab().click();
      feed.push({ heads: [], relays: { ...relays }, answered: false, unreachable: true });
      expect(text('.fwd-unreachable')).toBe('The relays are quiet. Even ghosts sleep.');
      // With a reconnect scheduled, the message counts down to it.
      feed.push({
        heads: [],
        relays: { ...relays },
        answered: false,
        unreachable: true,
        nextRetryAt: NOW() + 4000,
      });
      expect(text('.fwd-unreachable')).toBe(
        'The relays are quiet. Even ghosts sleep. Trying again in 4 s.',
      );
      expect(text('.fwd-status')).toContain('Forward test: logging since Nov 24 · gaps shown');
      ui.setPlayhead(80);
      await vi.waitFor(() => {
        expect(text('.when')).toContain('Feb 23');
      });
      expect(document.querySelectorAll('.asserts .al li.bad')).toHaveLength(0);
    });

    it('command bar opens on Ctrl-K, filters, and Esc closes it without flying out', () => {
      const ui = mount();
      ui.flyTo('iran');
      const pal = document.querySelector<HTMLElement>('.pal') as HTMLElement;
      expect(pal.hidden).toBe(true);
      document.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }),
      );
      expect(pal.hidden).toBe(false);
      const input = pal.querySelector('input') as HTMLInputElement;
      input.value = 'max';
      input.dispatchEvent(new Event('input'));
      expect(pal.querySelector('li code')?.textContent).toBe('MAX');
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(pal.hidden).toBe(true);
      expect(ui.getFrameId()).toBe('iran');
    });

    it('/ opens the command bar and every code is offered', () => {
      mount();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true }));
      const pal = document.querySelector<HTMLElement>('.pal') as HTMLElement;
      expect(pal.hidden).toBe(false);
      const codes = new Set<string>();
      for (const q of [
        'go',
        'evt',
        'wire',
        'rec',
        'win',
        'note',
        'spd',
        'max',
        'set',
        't0',
        'play',
      ]) {
        const input = pal.querySelector('input') as HTMLInputElement;
        input.value = q;
        input.dispatchEvent(new Event('input'));
        for (const c of pal.querySelectorAll('li code')) codes.add(c.textContent ?? '');
      }
      for (const c of [
        'GO',
        'EVT',
        'WIRE',
        'REC',
        'WIN',
        'NOTE',
        'SPD',
        'MAX',
        'SET',
        'T0',
        'PLAY',
      ]) {
        expect(codes).toContain(c);
      }
    });
  });

  describe('honesty (.kiro/steering/honesty.md)', () => {
    const mount = (): ReturnType<typeof mountAppOne> =>
      mountAppOne(document.getElementById('app') as HTMLElement, undefined, undefined, 0);
    const textsOf = (): string[] => {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const out: string[] = [];
      for (let n = walker.nextNode(); n !== null; n = walker.nextNode())
        out.push(n.textContent ?? '');
      for (const el of document.querySelectorAll('[title], [aria-label], [placeholder]')) {
        for (const a of ['title', 'aria-label', 'placeholder']) {
          const v = el.getAttribute(a);
          if (v !== null) out.push(v);
        }
      }
      return out;
    };

    it('no text in any tab, at any playhead, reads as advice', async () => {
      const ui = mountAppOne(document.getElementById('app') as HTMLElement, {
        start() {},
        stop() {},
        state: () => ({ heads: [], relays: {}, answered: true, unreachable: false }),
        subscribe: () => () => undefined,
      });
      const bad: string[] = [];
      for (const p of [0, 60, 130, 200]) {
        ui.setPlayhead(p);
        await vi.waitFor(() => {
          expect(document.querySelector('.when')?.textContent).toBeTruthy();
        });
        for (const tab of ['Event', 'Wire', 'Record', 'Forward']) {
          [...document.querySelectorAll<HTMLButtonElement>('.chart .seg button')]
            .find((b) => b.textContent === tab)
            ?.click();
          bad.push(...textsOf().filter((t) => ADVICE.test(t)));
        }
      }
      expect(bad).toEqual([]);
    });

    it('every score card shows n, low n under 5, and a killed tell shows killed at weight 0', () => {
      mount();
      for (const card of document.querySelectorAll<HTMLElement>('.score .card[data-tell]')) {
        const t = card.textContent ?? '';
        expect(t).toMatch(/n = \d+|\d+ rows · \d+ markets/);
        const small = /n = 0/.test(t);
        expect(t.includes('low n')).toBe(small);
        if (t.includes('Killed')) expect(t).toContain('Weight 0 (killed)');
        if (small) expect(t).toContain('Weight 0 (ungraded)');
      }
    });

    it('the lead question is never shown as lit and Settled YES appears only at the settle', async () => {
      const ui = mount();
      expect(document.querySelector('.island')?.textContent).not.toContain('Settled');
      ui.setPlayhead(SETTLED);
      await vi.waitFor(() => {
        expect(document.querySelector('.island')?.textContent).toContain('Settled YES');
      });
    });
  });
});

describe('one word for the thing the board grades', () => {
  /** Every word the page shows: its text, and the tips and names that sit in attributes. */
  const words = (): string[] => [
    document.body.textContent ?? '',
    ...Array.from(document.querySelectorAll('[title], [aria-label]')).flatMap((e) => [
      e.getAttribute('title') ?? '',
      e.getAttribute('aria-label') ?? '',
    ]),
  ];

  it('says "omen", never "tell", at the start and at the settle', () => {
    document.body.innerHTML = '<div id="app"></div>';
    const ui = mountAppOne(document.getElementById('app') as HTMLElement);
    for (const w of words()) expect(/\btells?\b/i.test(w), w.slice(0, 80)).toBe(false);
    expect(document.body.textContent).toContain('With the omens');
    expect(document.body.textContent).toContain('+ both omens');
    ui.setPlayhead(SETTLED);
    for (const w of words()) expect(/\btells?\b/i.test(w), w.slice(0, 80)).toBe(false);
  });
});
