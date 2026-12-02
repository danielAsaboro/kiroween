// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SETTLED } from '@kiroween/skeleton';
import { mountAppTwo, UNGRADED_BANNER } from './main.js';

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

  it('shows the ungraded banner and an Ungraded Island', () => {
    mountAppTwo(document.getElementById('app') as HTMLElement);
    expect(document.querySelector('.banner')?.textContent).toBe(UNGRADED_BANNER);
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

    it('the event chart shows the state, and Record says nothing was scored', () => {
      mountAppTwo(document.getElementById('app') as HTMLElement);
      expect(text('.chart .rd')).toContain('Ungraded');
      const rec = [...document.querySelectorAll<HTMLButtonElement>('.chart .seg button')].find(
        (b) => b.textContent === 'Record',
      );
      rec?.click();
      expect(text('.tape')).toContain('No scored markets');
    });
  });
});
