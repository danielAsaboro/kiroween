// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { chooseTier, countsFit, epitaphFits, fitsTier } from './fit.js';
import { renderCell } from './render.js';
import { SHELL_CSS } from '../ui/shell-css.js';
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

describe('plain words on the cells', () => {
  const lead: CellNode = {
    id: 'iran',
    kind: 'question',
    name: 'US strikes Iran',
    ancestorNames: [],
    weight: 1,
    slots: {
      labelA: 'With the omens',
      valueA: '11.7%',
      labelB: 'Market',
      valueB: '13.5%',
      labelC: 'Difference',
      valueC: '−1.8 pts',
      lit: false,
      tips: [
        'The forecast when the omens are added to the market price.',
        'What the market says the chance is.',
        'With the omens minus the market, in percentage points.',
      ],
      sig: '',
    },
    recordLine:
      'On 96 settled markets the market alone was closer (Brier 0.198 vs 0.226, lower is better).',
    focused: false,
  };
  const box = (): HTMLElement => document.createElement('div');

  it('the lead cell names its three numbers in words, each with a one-sentence tooltip', () => {
    const cell = renderCell(lead, 'full', box(), { screenW: 700, screenH: 400, headerH: 400 });
    const slots = [...cell.querySelectorAll<HTMLElement>('.cell-slot')];
    expect(slots.map((s) => s.querySelector('.cell-slot-label')?.textContent)).toEqual([
      'With the omens',
      'Market',
      'Difference',
    ]);
    expect(slots.map((s) => s.title)).toEqual(lead.slots.tips);
    expect(cell.querySelector('.cell-record')?.textContent).toBe(lead.recordLine);
  });

  const node: CellNode = {
    id: 'iran.tankers.adsb',
    kind: 'node',
    name: 'adsb.lol',
    ancestorNames: [],
    weight: 0,
    slots: {
      labelA: 'Reading',
      valueA: '2.9 sd above normal',
      labelB: 'Fire line',
      valueB: '2 sd',
      labelC: 'State',
      valueC: '',
      lit: false,
      tips: ['The latest reading: 2.9 sd above normal.', 'The omen fires at 2 sd.', 'x'],
      sig: '',
    },
    recordLine: 'adsb.lol daily ADS-B archive: KC-135 and KC-46 in a Europe and Middle East box.',
    sourceLine: 'adsb.lol daily ADS-B archive: KC-135 and KC-46 in a Europe and Middle East box.',
    focused: false,
  };

  it('a source cell says what it is where the chart would go, with no verdict chip or tombstone', () => {
    const cell = renderCell(node, 'card', box(), { screenW: 213, screenH: 130, headerH: 130 });
    expect(cell.querySelector('.cell-source')?.textContent).toBe(node.sourceLine);
    expect(cell.querySelector('.cell-strip')).toBeNull();
    expect(cell.querySelector('.ghost-ico')).toBeNull();
    expect(cell.querySelector('.cell-art')).toBeNull();
    expect(cell.className).not.toMatch(/killed|ungraded/);
    expect(cell.title).toBe(node.sourceLine);
    const primary = cell.querySelector<HTMLElement>('.cell-slot-primary');
    expect(primary?.title).toBe('2.9 sd above normal. The omen fires at 2 sd.');
  });

  it('shows the short reading on a narrow card and the full one when there is room', () => {
    const wallets: CellNode = {
      ...node,
      slots: {
        ...node.slots,
        valueA: '$485k from new wallets, 72 h',
        valueAShort: '$485k new wallets',
        valueB: '$10k',
      },
    };
    const card = renderCell(wallets, 'card', box(), { screenW: 213, screenH: 130, headerH: 130 });
    expect(card.querySelector('.cell-slot-primary .cell-slot-value')?.textContent).toBe(
      '$485k new wallets',
    );
    const full = renderCell(wallets, 'full', box(), { screenW: 700, screenH: 400, headerH: 400 });
    expect(full.querySelector('.cell-slot-value')?.textContent).toBe(
      '$485k from new wallets, 72 h',
    );
  });

  it('the fit check keeps a source cell on a card, and gives a long reading room', () => {
    const measure = (text: string): number => text.length * 6;
    const content = {
      serif: false,
      headline: 'adsb.lol',
      name: 'adsb.lol',
      primary: '2.9 sd above normal',
      a: '2.9 sd above normal',
      b: '2 sd',
      c: '',
      rec: '',
      sourceLine: node.sourceLine as string,
    };
    expect(chooseTier(213, 130, content, measure, true).tier).toBe('card');
    // Too short for the line: it falls back to a chip rather than clipping it.
    expect(chooseTier(213, 80, content, measure, true).tier).not.toBe('card');
    // Labels count towards a full slot's width.
    const wide = {
      ...content,
      serif: true,
      headline: 'US strikes Iran',
      a: '11.7%',
      b: '13.5%',
      c: '−1.8 pts',
      labels: ['With the omens', 'Market', 'Difference'] as const,
    };
    expect(fitsTier('full', { ...wide, rec: '' }, 250, 400, measure)).toBe(false);
    expect(fitsTier('full', { ...wide, rec: '' }, 600, 400, measure)).toBe(true);
  });
});

describe('the chart key', () => {
  const lead: CellNode = {
    id: 'iran',
    kind: 'question',
    name: 'US strikes Iran',
    ancestorNames: [],
    weight: 1,
    slots: {
      labelA: 'With the omens',
      valueA: '11.7%',
      labelB: 'Market',
      valueB: '13.5%',
      labelC: 'Difference',
      valueC: '−1.8 pts',
      lit: false,
      sig: '',
    },
    recordLine: 'On 96 settled markets…',
    legend: true,
    focused: false,
  };

  it('names both lines and the shading, above the chart', () => {
    const cell = renderCell(lead, 'full', document.createElement('div'), {
      screenW: 700,
      screenH: 400,
      headerH: 400,
    });
    const key = cell.querySelector('.cell-legend') as HTMLElement;
    expect([...key.querySelectorAll('.lg')].map((x) => x.textContent)).toEqual([
      'Market',
      'With the omens',
      'shaded: the difference',
    ]);
    const kids = [...(cell.querySelector('.cell-hd') as HTMLElement).children];
    expect(kids.indexOf(key)).toBeLessThan(
      kids.indexOf(cell.querySelector('.cell-strip') as HTMLElement),
    );
    const none = renderCell(
      { ...lead, legend: undefined as unknown as boolean },
      'full',
      document.createElement('div'),
      { screenW: 700, screenH: 400, headerH: 400 },
    );
    expect(none.querySelector('.cell-legend')).toBeNull();
  });

  it('is 12 px or more, and the fit check makes room for it', () => {
    expect(SHELL_CSS).toMatch(/\.cell-legend \{[^}]*font: 400 12px/);
    const measure = (text: string): number => text.length * 6;
    const base = {
      serif: true,
      headline: 'US strikes Iran by February 28, 2026?',
      name: 'US strikes Iran',
      primary: '13.5%',
      a: '11.7%',
      b: '13.5%',
      c: '−1.8 pts',
      rec: 'On 96 settled markets the market alone was closer (Brier 0.198 vs 0.226, lower is better).',
    };
    // A height that fits without the key but not with it.
    const tight = [...Array(400).keys()].find(
      (h) =>
        fitsTier('full', base, 700, h, measure) &&
        !fitsTier('full', { ...base, legend: true }, 700, h, measure),
    );
    expect(tight).toBeDefined();
    expect(fitsTier('full', { ...base, legend: true }, 700, 400, measure)).toBe(true);
  });
});
