// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { renderCell } from '../board/render.js';
import type { CellNode, Tier } from '../board/types.js';
import {
  BOARD_WALLPAPER_OPACITY,
  COBWEB_OPACITY,
  HAUNT,
  HAUNT_NAMES,
  LANDING_BONE_OPACITY,
  LANDING_PUMPKIN_OPACITY,
  MEANING,
  MEANING_OPACITY,
  meaningOf,
  svgUrl,
  wallpaperSvg,
} from './haunt.js';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { epitaph } from './haunt.js';
import { LOOK } from './look.js';
import { SHELL_CSS } from './shell-css.js';

describe('icon set', () => {
  it('has the ten shapes, each in the line style', () => {
    expect([...HAUNT_NAMES].sort()).toEqual(
      [
        'bat',
        'candle',
        'cauldron',
        'cobweb',
        'ghost',
        'jack',
        'moon',
        'raven',
        'spider',
        'tombstone',
      ].sort(),
    );
    for (const name of HAUNT_NAMES) {
      const svg = HAUNT[name];
      expect(svg, name).toContain('stroke-width="1.5"');
      expect(svg, name).toContain('stroke-linecap="round"');
      expect(svg, name).toContain('stroke="currentColor"');
      expect(svg, name).toContain('aria-hidden="true"');
      expect(svg, name).not.toMatch(/#[0-9a-fA-F]{3,6}\b/);
    }
  });

  it('draws the tombstone with a small RIP', () => {
    // R, I and P are drawn as paths, not text, so no font is needed.
    expect(HAUNT.tombstone).not.toContain('<text');
    expect(HAUNT.tombstone.match(/<path/g)?.length).toBeGreaterThanOrEqual(5);
  });
});

describe('meaning', () => {
  it('maps Killed to a tombstone, Ungraded to a ghost and Collecting to a candle', () => {
    expect(meaningOf('Killed')).toBe('tombstone');
    expect(meaningOf('Ungraded')).toBe('ghost');
    expect(meaningOf('Collecting')).toBe('candle');
    expect(meaningOf('−1.8 pts')).toBeUndefined();
    expect(Object.keys(MEANING).sort()).toEqual(['Collecting', 'Killed', 'Ungraded']);
  });

  const node = (valueC: string, omen = false): CellNode => ({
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
    ...(omen ? { omen: true } : {}),
    focused: false,
  });
  const cell = (valueC: string, tier: Tier = 'card', omen = false): HTMLElement =>
    renderCell(node(valueC, omen), tier, document.createElement('div'), {
      screenW: 300,
      screenH: 200,
      headerH: 200,
    });

  it.each([
    ['Killed', 'tombstone'],
    ['Ungraded', 'ghost'],
    ['Collecting', 'candle'],
  ] as const)('a %s cell has a %s behind its state word', (state, shape) => {
    for (const tier of ['full', 'card', 'chip'] as const) {
      const art = cell(state, tier).querySelector<HTMLElement>('.cell-art');
      expect(art?.dataset['art'], `${state} ${tier}`).toBe(shape);
      expect(art?.querySelector('svg')).not.toBeNull();
    }
  });

  it('puts no shape behind any other state, and none behind a tile or a dot', () => {
    expect(cell('+4.2 pts').querySelector('.cell-art')).toBeNull();
    expect(cell('Killed', 'tile').querySelector('.cell-art')).toBeNull();
    expect(cell('Killed', 'dot').querySelector('.cell-art')).toBeNull();
  });

  it('perches a raven on the lead question only', () => {
    expect(cell('+4.2 pts', 'full', true).querySelector('.cell-omen svg')).not.toBeNull();
    expect(cell('+4.2 pts', 'full', false).querySelector('.cell-omen')).toBeNull();
  });

  it('draws the shapes at 8 to 10 % and the raven at 35 %', () => {
    expect(MEANING_OPACITY).toBeGreaterThanOrEqual(0.08);
    expect(MEANING_OPACITY).toBeLessThanOrEqual(0.1);
    expect(SHELL_CSS).toContain(`opacity: ${MEANING_OPACITY.toString()}`);
    expect(SHELL_CSS).toMatch(/\.cell-omen \{[^}]*opacity: \.35/);
    expect(COBWEB_OPACITY).toBe(0.1);
  });
});

describe('wallpaper', () => {
  it('stays at or below 3 % on the board', () => {
    expect(BOARD_WALLPAPER_OPACITY).toBeLessThanOrEqual(0.03);
    const m = /--wall-board: url\("data:image\/svg\+xml,([^"]+)"\)/.exec(LOOK);
    expect(m).not.toBeNull();
    const svg = decodeURIComponent((m as RegExpExecArray)[1] as string);
    const opacities = [...svg.matchAll(/ opacity="([\d.]+)"/g)].map((x) => Number(x[1]));
    expect(opacities.length).toBeGreaterThan(10);
    expect(Math.max(...opacities)).toBeLessThanOrEqual(0.03);
  });

  it('sits on the rail and page backgrounds only, never on a card', () => {
    expect(SHELL_CSS).toMatch(
      /\.omens-app > \.board, \.tree, \.notes \{ background-image: var\(--wall-board\)/,
    );
    // The rows and notes that hold numbers keep a solid surface.
    expect(SHELL_CSS).toContain('.tree button { background-color: var(--rail); }');
    expect(SHELL_CSS).toContain('.note { background-color: var(--rail); }');
    expect(SHELL_CSS).not.toMatch(/\.cell[^{]*\{[^}]*--wall-board/);
    expect(SHELL_CSS).not.toMatch(/\.cv[^{]*\{[^}]*--wall-board/);
  });

  it('is a 480px tile with irregular spacing', () => {
    const svg = wallpaperSvg({ bone: '#ffffff', boneOpacity: 0.04 });
    expect(svg).toContain('width="480"');
    const xs = [...svg.matchAll(/translate\(([\d.]+) ([\d.]+)\)/g)].map((m) => Number(m[1]));
    const gaps = xs
      .slice()
      .sort((a, b) => a - b)
      .map((x, i, a) => x - (a[i - 1] ?? 0));
    expect(new Set(gaps).size).toBeGreaterThan(6);
    expect(svg).toMatch(/rotate\(-?\d+/);
  });

  it('keeps the landing at 4 % bone and 7 % pumpkin', () => {
    expect(LANDING_BONE_OPACITY).toBe(0.04);
    expect(LANDING_PUMPKIN_OPACITY).toBe(0.07);
    const jacks = wallpaperSvg({
      bone: '#fff',
      boneOpacity: LANDING_BONE_OPACITY,
      pumpkin: '#ff7518',
      pumpkinOpacity: LANDING_PUMPKIN_OPACITY,
      layer: 'jacks',
    });
    expect(jacks).toContain('opacity="0.07"');
    expect(jacks).not.toContain('opacity="0.04"');
    expect(svgUrl(jacks).startsWith('url("data:image/svg+xml,')).toBe(true);
  });
});

describe('epitaph', () => {
  const board = JSON.parse(
    readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), '../../../fixtures/omens/board-data.json'),
      'utf8',
    ),
  ) as {
    tells: Record<
      string,
      {
        verdict: string;
        hits?: number;
        misses?: number;
        falseAlarms?: number;
        deltaBrier?: number[];
      }
    >;
  };
  const of = (tell: string): string | null => {
    const t = board.tells[tell];
    return t === undefined ? null : epitaph({ tell, ...t });
  };

  it("uses the tell's own numbers from board-data.json", () => {
    const wallets = board.tells['fresh-wallets'];
    const tankers = board.tells['tankers'];
    expect(of('tankers')).toBe(
      `Here lies Tankers. ${tankers?.hits?.toString()} hits, ${tankers?.falseAlarms?.toString()} false alarms, ${tankers?.misses?.toString()} misses.`,
    );
    expect(of('fresh-wallets')).toBe(
      `Here lies Fresh wallets. Made the market ${Math.abs(wallets?.deltaBrier?.[0] ?? 0).toFixed(3)} worse.`,
    );
    expect(of('fresh-wallets')).toBe('Here lies Fresh wallets. Made the market 0.007 worse.');
    expect(of('tankers')).toBe('Here lies Tankers. 14 hits, 47 false alarms, 84 misses.');
  });

  it('follows the data: other numbers, other epitaph', () => {
    expect(
      epitaph({
        tell: 'tankers',
        verdict: 'killed',
        hits: 1,
        falseAlarms: 1,
        misses: 2,
        deltaBrier: [0],
      }),
    ).toBe('Here lies Tankers. 1 hit, 1 false alarm, 2 misses.');
    expect(epitaph({ tell: 'tankers', verdict: 'killed', deltaBrier: [-0.012] })).toBe(
      'Here lies Tankers. Made the market 0.012 worse.',
    );
  });

  it('is null for a tell that is not Killed', () => {
    for (const verdict of ['collecting', 'ungraded', 'pending', 'graded']) {
      expect(
        epitaph({ tell: 'pizza', verdict, hits: 1, misses: 1, falseAlarms: 1 }),
        verdict,
      ).toBeNull();
    }
    expect(of('pizza')).toBeNull();
  });
});
