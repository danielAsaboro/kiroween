// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { chooseTier, countsFit, epitaphFits } from './fit.js';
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

describe('epitaph on a cell', () => {
  const killed = (): CellNode => ({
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
      valueC: 'Killed',
      lit: false,
      sig: '',
    },
    recordLine: '',
    epitaph: 'Here lies Tankers. 14 hits, 47 false alarms, 84 misses.',
    focused: false,
  });
  const measure = (text: string): number => text.length * 6;
  const content = {
    serif: false,
    headline: 'Tankers',
    name: 'Tankers',
    primary: 'T 2.9',
    a: 'T 2.9',
    b: 'T ≥ 2',
    c: 'Killed',
    rec: '',
    epitaph: 'Here lies Tankers. 14 hits, 47 false alarms, 84 misses.',
  };

  it('is drawn when the fit check found room, and not otherwise', () => {
    const box = document.createElement('div');
    const withIt = renderCell(killed(), 'full', box, {
      screenW: 500,
      screenH: 300,
      headerH: 300,
      epitaph: true,
    });
    expect(withIt.querySelector('.cell-epitaph')?.textContent).toBe(
      'Here lies Tankers. 14 hits, 47 false alarms, 84 misses.',
    );
    const without = renderCell(killed(), 'full', box, { screenW: 500, screenH: 300, headerH: 300 });
    expect(without.querySelector('.cell-epitaph')).toBeNull();
  });

  it('fits only a large cell, and never changes which tier a cell gets', () => {
    expect(epitaphFits('full', content, 600, 400, measure)).toBe(true);
    expect(epitaphFits('card', content, 213, 110, measure)).toBe(false);
    expect(epitaphFits('chip', content, 600, 400, measure)).toBe(false);
    const plain = { ...content };
    delete (plain as { epitaph?: string }).epitaph;
    for (const [w, h] of [
      [213, 110],
      [500, 300],
      [600, 460],
    ] as const) {
      const a = chooseTier(w, h, content, measure, true);
      const b = chooseTier(w, h, plain, measure, true);
      expect(a.tier).toBe(b.tier);
    }
  });
});

describe('counts on a cell', () => {
  const node = (): CellNode => ({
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
      valueC: 'Killed',
      lit: false,
      sig: '',
    },
    recordLine: '',
    counts: { tell: 'tankers', hits: 14, falseAlarms: 47, misses: 84 },
    focused: false,
  });
  const measure = (text: string): number => text.length * 6;
  const content = {
    serif: false,
    headline: 'Tankers',
    name: 'Tankers',
    primary: 'T 2.9',
    a: 'T 2.9',
    b: 'T ≥ 2',
    c: 'Killed',
    rec: '',
    counts: '14 hits · 47 false alarms · 84 misses',
  };

  it('are three named buttons, drawn when the fit check found a line for them', () => {
    const box = document.createElement('div');
    const cell = renderCell(node(), 'full', box, {
      screenW: 500,
      screenH: 300,
      headerH: 300,
      counts: true,
    });
    const btns = [...cell.querySelectorAll<HTMLElement>('.ev-btn')];
    expect(btns.map((b) => b.textContent)).toEqual(['14 hits', '47 false alarms', '84 misses']);
    expect(btns.map((b) => b.dataset['kind'])).toEqual(['hit', 'falseAlarm', 'miss']);
    expect(btns.every((b) => b.dataset['tell'] === 'tankers' && b.getAttribute('aria-label'))).toBe(
      true,
    );
    const none = renderCell(node(), 'full', box, { screenW: 500, screenH: 300, headerH: 300 });
    expect(none.querySelector('.ev-btn')).toBeNull();
  });

  it('fit only a cell with room for one more line, and never change its tier', () => {
    expect(countsFit('full', content, 600, 400, measure)).toBe(true);
    expect(countsFit('card', content, 120, 110, measure)).toBe(false);
    expect(countsFit('chip', content, 600, 400, measure)).toBe(false);
    const plain = { ...content };
    delete (plain as { counts?: string }).counts;
    for (const [w, h] of [
      [213, 110],
      [500, 300],
      [600, 460],
    ] as const) {
      expect(chooseTier(w, h, content, measure, true).tier).toBe(
        chooseTier(w, h, plain, measure, true).tier,
      );
    }
  });
});

describe('the Keeper’s link', () => {
  it('sits under the answer and opens the false alarms', () => {
    const base: CellNode = {
      id: 'iran',
      kind: 'question',
      name: 'US strikes Iran',
      ancestorNames: [],
      weight: 1,
      slots: {
        labelA: 'Tells',
        valueA: '11.7%',
        labelB: 'Market',
        valueB: '13.5%',
        labelC: 'Gap',
        valueC: '−1.8 pts',
        lit: false,
        sig: '',
      },
      recordLine: 'Brier 0.226 board',
      keeper: 'You said yes. This time the tankers were right.',
      keeperLink: "See the 47 times it wasn't",
      focused: false,
    };
    const cell = renderCell(base, 'full', document.createElement('div'), {
      screenW: 700,
      screenH: 400,
      headerH: 400,
    });
    expect(cell.querySelector('.cell-record')).toBeNull();
    expect(cell.querySelector('.cell-keeper')?.textContent).toBe(
      'You said yes. This time the tankers were right.',
    );
    const link = cell.querySelector<HTMLElement>('.cell-keeper-link');
    expect(link?.textContent).toBe("See the 47 times it wasn't");
    expect([link?.dataset['tell'], link?.dataset['kind']]).toEqual(['tankers', 'falseAlarm']);
    const none = renderCell(
      { ...base, keeperLink: undefined as unknown as string },
      'full',
      document.createElement('div'),
      { screenW: 700, screenH: 400, headerH: 400 },
    );
    expect(none.querySelector('.cell-keeper-link') ?? null).toBeNull();
  });
});
