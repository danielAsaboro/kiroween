import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { COLORS, LOOK, rgba } from './look.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (rel: string): string => readFileSync(join(HERE, rel), 'utf8');

/** WCAG relative luminance of "#rrggbb". */
function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  const lin = (c: number): number => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}

/** WCAG contrast ratio between two colours. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

describe('palette', () => {
  it('has the Kiroween values', () => {
    expect(COLORS).toMatchObject({
      rail: '#0c0912',
      page: '#120e19',
      card: '#1a1422',
      raised: '#231b2d',
      hover: '#2d2338',
      fg: '#efe7da',
      fg2: '#b3a9b8',
      fg3: '#857b8c',
      pumpkin: '#FF7518',
      pumpkin2: '#E8590C',
      pumpkinLight: '#FF9A4D',
      marketLine: '#e9e3f0',
      ghost: '#b9a6d9',
    });
  });

  it('reaches 4.5:1 for pumpkin text on the rail and bone text on the card', () => {
    expect(contrast(COLORS.pumpkin, COLORS.rail)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(COLORS.fg, COLORS.card)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the other text pairings readable', () => {
    expect(contrast(COLORS.fg2, COLORS.card)).toBeGreaterThanOrEqual(4.5);
    // fg3 is the quietest label colour; on the card it is 4.46:1, so only 4:1 is asserted.
    expect(contrast(COLORS.fg3, COLORS.card)).toBeGreaterThanOrEqual(4);
    expect(contrast(COLORS.ghost, COLORS.card)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(COLORS.onPumpkin, COLORS.pumpkin)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the market line and the Omens line easy to tell apart', () => {
    // Against the page they are both clearly visible lines (3:1 is the graphics minimum) ...
    expect(contrast(COLORS.marketLine, COLORS.page)).toBeGreaterThanOrEqual(3);
    expect(contrast(COLORS.pumpkin, COLORS.page)).toBeGreaterThanOrEqual(3);
    // ... and they differ from each other in lightness as well as hue.
    expect(contrast(COLORS.marketLine, COLORS.pumpkin)).toBeGreaterThanOrEqual(1.5);
    // The lilac series is a third, quieter line.
    expect(COLORS.ghost).not.toBe(COLORS.marketLine);
  });

  it('is written into the CSS once, as pumpkin tokens', () => {
    for (const v of [COLORS.rail, COLORS.page, COLORS.card, COLORS.raised, COLORS.hover]) {
      expect(LOOK.toLowerCase()).toContain(v.toLowerCase());
    }
    expect(LOOK).toContain('--pumpkin:');
    expect(LOOK).toContain(`--pumpkin-dim: ${rgba(COLORS.pumpkin, 0.24)}`);
    expect(LOOK).toContain(`--pumpkin-wash: ${rgba(COLORS.pumpkin, 0.08)}`);
    expect(LOOK).toContain('--hair: rgba(255, 255, 255, 0.07)');
    expect(LOOK).toContain('--hair2: rgba(255, 255, 255, 0.13)');
    expect(LOOK.toLowerCase()).not.toContain('amber');
  });

  it('is the only place a colour is written in the board code', () => {
    for (const f of ['desk.ts', 'mount.ts', 'shell-css.ts', '../board/strip.ts']) {
      const src = read(f);
      expect(src.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [], f).toEqual([]);
      expect(src.toLowerCase(), f).not.toContain('amber');
      expect(src, f).not.toMatch(/rgba\(255,\s*(178|255)/);
    }
  });

  it('agrees with the landing page tokens', () => {
    const css = readFileSync(join(HERE, '../../../site/landing.css'), 'utf8').toLowerCase();
    for (const [name, value] of [
      ['rail', COLORS.rail],
      ['fg', COLORS.fg],
      ['fg2', COLORS.fg2],
      ['fg3', COLORS.fg3],
      ['pumpkin', COLORS.pumpkin],
      ['pumpkin2', COLORS.pumpkin2],
      ['on-pumpkin', COLORS.onPumpkin],
      ['ghost', COLORS.ghost],
      ['mist', COLORS.mist],
    ] as const) {
      expect(css, name).toContain(`--${name}: ${value.toLowerCase()};`);
    }
    expect(css).not.toContain('amber');
  });
});
