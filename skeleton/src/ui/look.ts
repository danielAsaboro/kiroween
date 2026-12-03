/**
 * Design-system tokens for the Omens board. The palette is defined once, in
 * COLORS. LOOK turns it into CSS custom properties; canvas code and the
 * landing page read the same values. Nothing else may hard-code a colour.
 *
 * Rules:
 * - Kiroween palette: midnight aubergine surfaces, bone text, one pumpkin accent
 * - Ghost lilac for the quiet series: the tanker lane, press notes, killed and
 *   ungraded cards
 * - Ghost-white market line, pumpkin Omens line: the two stay easy to tell apart
 * - A faint haunted wallpaper (haunt.ts) on the rail and page backgrounds only, at 2.5 %
 * - Hairlines are white at 7 % and 13 %
 * - Spacing scale 4 / 8 / 12 / 16 / 24 / 32
 * - Easing cubic-bezier(.22, 1, .36, 1)
 * - No glows
 *
 * The type faces are system-ui on the boards (the fit check measures them) and
 * Newsreader / Geist / Geist Mono on the landing page.
 */

import { BOARD_WALLPAPER_OPACITY, svgUrl, wallpaperSvg } from './haunt.js';

/** The palette. Hex only; derive translucent tints with rgba(). */
export const COLORS = {
  // Surfaces: midnight aubergine
  rail: '#0c0912',
  page: '#120e19',
  card: '#1a1422',
  raised: '#231b2d',
  hover: '#2d2338',
  // Text: bone
  fg: '#efe7da',
  fg2: '#b3a9b8',
  fg3: '#857b8c',
  // Accent: pumpkin
  pumpkin: '#FF7518',
  pumpkin2: '#E8590C',
  pumpkinLight: '#FF9A4D',
  /** Text on a pumpkin surface (the play button). */
  onPumpkin: '#1a0d04',
  // Series
  marketLine: '#e9e3f0',
  ghost: '#b9a6d9',
  /** Violet of the landing page's low mist. */
  mist: '#2a1840',
} as const;

/** "#rrggbb" and an alpha 0–1 as an rgba() string. */
export function rgba(hex: string, alpha: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha.toString()})`;
}

/** Hairlines: white at 7 % and 13 %. */
export const HAIR = 'rgba(255, 255, 255, 0.07)';
export const HAIR2 = 'rgba(255, 255, 255, 0.13)';

/** Translucent tints used by the canvases. */
export const TINTS = {
  /** A thin bone veil for plot backgrounds and grid lines. */
  veil: (a: number): string => rgba(COLORS.fg, a),
  pumpkin: (a: number): string => rgba(COLORS.pumpkin, a),
  ghost: (a: number): string => rgba(COLORS.ghost, a),
} as const;

export const LOOK = `
:root {
  --rail: ${COLORS.rail};
  --page: ${COLORS.page};
  --card: ${COLORS.card};
  --raised: ${COLORS.raised};
  --hover: ${COLORS.hover};
  --fg: ${COLORS.fg};
  --fg2: ${COLORS.fg2};
  --fg3: ${COLORS.fg3};
  --pumpkin: ${COLORS.pumpkin};
  --pumpkin2: ${COLORS.pumpkin2};
  --pumpkin-light: ${COLORS.pumpkinLight};
  --pumpkin-dim: ${rgba(COLORS.pumpkin, 0.24)};
  --pumpkin-wash: ${rgba(COLORS.pumpkin, 0.08)};
  --on-pumpkin: ${COLORS.onPumpkin};
  --ghost: ${COLORS.ghost};
  --ghost-wash: ${rgba(COLORS.ghost, 0.04)};
  --wall-board: ${svgUrl(wallpaperSvg({ bone: COLORS.fg, boneOpacity: BOARD_WALLPAPER_OPACITY }))};
  --hair: ${HAIR};
  --hair2: ${HAIR2};
  --market-line: ${COLORS.marketLine};
  --sheen: linear-gradient(180deg, rgba(255,255,255,.045), rgba(255,255,255,0) 96px);
  --sans: system-ui, -apple-system, BlinkMacSystemFont, "SF Pro Text",
          "Segoe UI", Roboto, "Helvetica Neue", sans-serif;
  --ease: cubic-bezier(.22, 1, .36, 1);
  --sp-1: 4px;
  --sp-2: 8px;
  --sp-3: 12px;
  --sp-4: 16px;
  --sp-6: 24px;
  --sp-8: 32px;
  color-scheme: dark;
}
*, *::before, *::after { box-sizing: border-box }
html, body { height: 100%; margin: 0 }
body {
  background: var(--rail);
  color: var(--fg);
  font: 14px/1.5 var(--sans);
  font-variant-numeric: tabular-nums;
  -webkit-font-smoothing: antialiased;
  letter-spacing: -.005em;
}
:focus-visible { outline: 2px solid var(--pumpkin); outline-offset: 2px }
button { font: inherit; color: inherit }
`.trim();
