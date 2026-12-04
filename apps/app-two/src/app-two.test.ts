// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ADVICE, SETTLED } from '@kiroween/skeleton';
import { mountAppTwo, UNGRADED_NOTE } from './main.js';

const island = (): string => document.querySelector('.island')?.textContent ?? '';

describe('app-two smoke', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
  });

  it('mounts without throwing and shows the lead question in the index', () => {
    const ui = mountAppTwo(document.getElementById('app') as HTMLElement);
    expect(ui).toBeDefined();
    const labels = [...document.querySelectorAll('.index .lbl')].map((n) => n.textContent);
    expect(labels).toContain('Microsoft 2026 layoffs');
    expect(labels).toContain('Meta 2026 layoffs');
  });

  it('has no banner: the Island says Ungraded and Collecting', () => {
    mountAppTwo(document.getElementById('app') as HTMLElement);
    expect(document.querySelector('.banner')).toBeNull();
    expect(island()).toContain('Ungraded');
    expect(island()).toContain('Collecting');
  });

  it('never claims a settlement, even if the playhead is pushed to the end', async () => {
    const ui = mountAppTwo(document.getElementById('app') as HTMLElement);
    ui.setPlayhead(SETTLED);
    await new Promise((r) => setTimeout(r, 50));
    expect(island()).not.toContain('Settled');
    expect(document.querySelector('input[type=range]')).toBeNull();
    await vi.waitFor(() => {
      expect(island()).toContain('Ungraded');
    });
  });

  describe('desk (no graded data)', () => {
    const text = (sel: string): string => document.querySelector(sel)?.textContent ?? '';

    it('asserts only what it can check, all passing', () => {
      mountAppTwo(document.getElementById('app') as HTMLElement);
      const labels = [...document.querySelectorAll('.asserts .al li span')].map(
        (s) => s.textContent,
      );
      expect(labels).toEqual([
        'No note past playhead',
        'Inputs counted once',
        'Weight 0 is dimmed',
        'No trading advice',
      ]);
      expect(document.querySelectorAll('.asserts .al li.bad')).toHaveLength(0);
      expect(text('.asserts .rd')).toBe('4 / 4');
    });

    it('does not invent scores: no Brier in the ticker, no leaderboard, no prereg', () => {
      mountAppTwo(document.getElementById('app') as HTMLElement);
      expect(text('.kpis')).not.toContain('Brier');
      expect(text('.score')).not.toContain('Brier');
      expect(text('.foot')).not.toContain('Prereg');
      expect(text('.score')).toContain('WARN filings');
    });

    it('the scorecard carries one line: "12 settled · floor 30"', () => {
      mountAppTwo(document.getElementById('app') as HTMLElement);
      expect(UNGRADED_NOTE).toBe('12 settled · floor 30');
      const notes = [...document.querySelectorAll('.score .hl')].map((n) => n.textContent);
      expect(notes).toEqual(['12 settled · floor 30']);
    });

    it('has no replay, so no evidence strip, no replay bar and no replay keys', () => {
      mountAppTwo(document.getElementById('app') as HTMLElement);
      expect(document.querySelector('.chart')).toBeNull();
      expect(document.querySelector('.scrub')).toBeNull();
      expect(document.querySelector('.omens-app--noreplay')).not.toBeNull();
      const foot = text('.foot');
      expect(foot).toContain('command');
      expect(foot).toContain('out');
      for (const word of ['play', 'step', 'hour']) expect(foot).not.toContain(word);
    });

    it('the command bar offers no tab commands', () => {
      mountAppTwo(document.getElementById('app') as HTMLElement);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true }));
      const input = document.querySelector('.pal input') as HTMLInputElement;
      const codes = new Set<string>();
      for (const q of ['', 'evt', 'wire', 'rec', 'fwd']) {
        input.value = q;
        input.dispatchEvent(new Event('input'));
        for (const c of document.querySelectorAll('.pal li code')) codes.add(c.textContent ?? '');
      }
      for (const c of ['EVT', 'WIRE', 'REC', 'FWD']) expect(codes.has(c)).toBe(false);
      expect(codes.has('GO')).toBe(true);
    });
  });

  describe('honesty (.kiro/steering/honesty.md)', () => {
    it('no text on the board reads as advice, and nothing claims a score it does not have', () => {
      mountAppTwo(document.getElementById('app') as HTMLElement);
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const texts: string[] = [];
      for (let n = walker.nextNode(); n !== null; n = walker.nextNode()) {
        texts.push(n.textContent ?? '');
      }
      for (const el of document.querySelectorAll('[title], [aria-label], [placeholder]')) {
        for (const a of ['title', 'aria-label', 'placeholder']) {
          const v = el.getAttribute(a);
          if (v !== null) texts.push(v);
        }
      }
      expect(texts.length).toBeGreaterThan(20);
      expect(texts.filter((t) => ADVICE.test(t))).toEqual([]);
      const all = texts.join(' ');
      expect(all).not.toMatch(/Brier|Killed|Settled YES|Prereg/);
      expect(all).toContain('Ungraded');
    });
  });
});

describe('one word for the thing the board grades', () => {
  it('says "omen", never "tell"', () => {
    document.body.innerHTML = '<div id="app"></div>';
    mountAppTwo(document.getElementById('app') as HTMLElement);
    const all = [
      document.body.textContent ?? '',
      ...Array.from(document.querySelectorAll('[title], [aria-label]')).map(
        (e) => `${e.getAttribute('title') ?? ''} ${e.getAttribute('aria-label') ?? ''}`,
      ),
    ];
    for (const w of all) expect(/\btells?\b/i.test(w), w.slice(0, 80)).toBe(false);
  });
});
