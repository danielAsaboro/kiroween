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

  // TODO(desk spec): once the desk and its asserts panel exist, check the
  // asserts panel here too.
});
