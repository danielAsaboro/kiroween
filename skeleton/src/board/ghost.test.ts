// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { renderCell } from './render.js';
import type { CellNode, Tier } from './types.js';

const node = (valueC: string): CellNode => ({
  id: 'n',
  kind: 'source',
  name: 'Tankers',
  ancestorNames: [],
  weight: 0,
  slots: {
    labelA: 'Reading',
    valueA: 'T 2.9',
    labelB: 'Fire line',
    valueB: 'T ≥ 2',
    labelC: 'State',
    valueC,
    lit: false,
    sig: '',
  },
  recordLine: '',
  focused: false,
});

const render = (valueC: string, tier: Tier): HTMLElement =>
  renderCell(node(valueC), tier, document.createElement('div'), {
    screenW: 300,
    screenH: 200,
    headerH: 200,
  });

describe('ghost cards', () => {
  it.each(['full', 'card', 'chip'] as const)(
    'a killed %s cell gets a ghost icon before the unchanged word',
    (tier) => {
      const cell = render('Killed', tier);
      expect(cell.classList.contains('cell--killed')).toBe(true);
      const state = cell.querySelector('.ghost-state') as HTMLElement;
      expect(state.textContent).toBe('Killed');
      const icon = state.firstElementChild as SVGElement;
      expect(icon.tagName.toLowerCase()).toBe('svg');
      expect(icon.getAttribute('width')).toBe('14');
      expect(icon.querySelector('path')?.getAttribute('stroke-width')).toBe('1.5');
      expect(icon.querySelector('path')?.getAttribute('stroke')).toBe('currentColor');
    },
  );

  it('an ungraded cell gets the same treatment at half strength', () => {
    const cell = render('Ungraded', 'full');
    expect(cell.classList.contains('cell--ungraded')).toBe(true);
    expect(cell.querySelector('.ghost-ico--half')).not.toBeNull();
    expect(cell.querySelector('.ghost-state')?.textContent).toBe('Ungraded');
  });

  it('other states stay plain', () => {
    const cell = render('Collecting', 'full');
    expect(cell.querySelector('.ghost-ico')).toBeNull();
    expect(cell.className).not.toMatch(/killed|ungraded/);
  });
});
