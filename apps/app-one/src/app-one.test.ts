// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SETTLED } from '@kiroween/skeleton';
import { mountAppOne } from './main.js';

const island = (): string => document.querySelector('.island')?.textContent ?? '';

describe('app-one smoke', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
  });

  it('mounts without throwing and shows the lead question in the index', () => {
    const ui = mountAppOne(document.getElementById('app') as HTMLElement);
    expect(ui).toBeDefined();
    const labels = [...document.querySelectorAll('.index .lbl')].map((n) => n.textContent);
    expect(labels).toContain('US strikes Iran');
    expect(labels).toContain('Hormuz closure');
    expect(labels).toContain('China × Taiwan');
  });

  it('shows the lead reading in the Island before settlement', () => {
    mountAppOne(document.getElementById('app') as HTMLElement);
    expect(island()).toContain('Tells');
    expect(island()).toContain('Market');
    expect(island()).not.toContain('Settled YES');
  });

  it('shows Settled YES in the Island at SETTLED', async () => {
    const ui = mountAppOne(document.getElementById('app') as HTMLElement);
    ui.setPlayhead(SETTLED);
    await vi.waitFor(() => {
      expect(island()).toContain('Settled YES');
    });
  });

  // TODO(desk spec): once the desk and its asserts panel exist, check the
  // asserts panel here too.
});
