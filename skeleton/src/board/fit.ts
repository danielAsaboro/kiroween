/**
 * Text-fit check for the cell tier system.
 *
 * A tier is used only when all its text fits whole. `chooseTier` runs the
 * check against the cell's on-screen size (after the camera) and drops to a
 * smaller tier when text would be clipped. Pure: the text measurer is passed
 * in, so tests can supply a fixed-width one.
 */
import { ghostWidth } from './ghost.js';
import { tierOf } from './tier.js';
import type { Tier } from './types.js';

/** Width in px of `text` set in CSS font shorthand `font`. */
export type Measure = (text: string, font: string) => number;

export type ChipMode = 'row' | 'stack' | 'name';

/** What a cell would print. Strings only; the numbers come from the caller. */
export interface FitContent {
  /** Question-style headline (heavier, tighter) rather than a source name. */
  serif: boolean;
  /** Full/card title. */
  headline: string;
  /** Chip label. */
  name: string;
  /** Card primary value (Market for questions, Reading otherwise). */
  primary: string;
  /** The three full-tier slot values. */
  a: string;
  b: string;
  c: string;
  /** Record line (full tier). */
  rec: string;
  /** A Killed tell's epitaph. Shown only when it fits in one or two lines without costing the cell its tier. */
  epitaph?: string;
  /** `rec` is the Keeper's caption: set in the larger caption face. */
  keeperLine?: boolean;
  /** The labels over the three full-tier slots; a slot is as wide as the wider of label and value. */
  labels?: readonly [string, string, string];
  /** A source cell's one plain line. It takes the place of the strip on a card. */
  sourceLine?: string;
  /** The Keeper's answer has a link line under it. */
  keeperLink?: boolean;
  /** The cell shows a one-line chart key above its chart. */
  legend?: boolean;
  /** The counts line ("16 hits · 18 false alarms · 82 misses"), shown as buttons when it fits on one line. */
  counts?: string;
  /** Six-hour change shown beside the card's primary value, and beside slots A and B. */
  primaryDelta?: string;
  deltaA?: string;
  deltaB?: string;
}

const SYS = ' system-ui, -apple-system, BlinkMacSystemFont, sans-serif';

/** Fonts and line heights. Must match the CSS in shell-css.ts. */
export const FONTS = {
  fullQ: { font: `600 22px${SYS}`, line: 26.4 },
  fullNm: { font: `600 19px${SYS}`, line: 23.8 },
  cardQ: { font: `600 14px${SYS}`, line: 18.2 },
  cardNm: { font: `600 13.5px${SYS}`, line: 17.6 },
  small: `500 12px${SYS}`,
  rec: `12px${SYS}`,
  num: `600 20px${SYS}`,
  chip: `600 12.5px${SYS}`,
  epi: `italic 11px${SYS}`,
  keeper: `15px${SYS}`,
  src: `11.5px${SYS}`,
  cnt: `500 11.5px${SYS}`,
} as const;

/** Line height of the epitaph, and the most lines it may take. */
export const EPITAPH_LINE = 14;
/** Height of the row of counts buttons. */
export const COUNTS_LINE = 22;
export const EPITAPH_MAX_LINES = 2;

/** The record line's font, line height and the width its icon takes: the Keeper's caption is larger. */
function recFace(c: FitContent): { font: string; line: number; icon: number } {
  return c.keeperLine === true
    ? { font: FONTS.keeper, line: 21, icon: 26 }
    : { font: FONTS.rec, line: 18, icon: 0 };
}

/** Greedy word wrap. Returns 99 when a single word is wider than `width`. */
export function wrapLines(text: string, font: string, width: number, measure: Measure): number {
  let lines = 1;
  let x = 0;
  const space = measure(' ', font);
  for (const word of text.split(' ')) {
    const w = measure(word, font);
    if (w > width) return 99;
    if (x > 0 && x + space + w > width) {
      lines++;
      x = w;
    } else {
      x += (x > 0 ? space : 0) + w;
    }
  }
  return lines;
}

/** Height of the chart key, and of the link line under the Keeper's answer. */
export const LEGEND_LINE = 22;
/** The key is about 400 px wide in one piece; narrower than that it wraps to a second line. */
const LEGEND_WIDTH = 400;
function extraNeed(c: FitContent, recLines: number, iw: number): number {
  const legend = c.legend !== true ? 0 : iw >= LEGEND_WIDTH ? LEGEND_LINE : 2 * LEGEND_LINE - 4;
  return (recLines > 0 && c.keeperLink === true ? 24 : 0) + legend;
}

/** A full-tier slot is as wide as the wider of its value and its label. */
function slotW(
  value: string,
  label: string | undefined,
  delta: string | undefined,
  measure: Measure,
): number {
  // The label and the six-hour change are stacked above and below the value.
  return Math.max(
    measure(value, FONTS.num),
    label === undefined ? 0 : measure(label, FONTS.small),
    delta === undefined || delta === '' ? 0 : measure(delta, FONTS.small),
  );
}

/** How a chip lays out its name and state, or null when even the name is clipped. */
export function chipMode(c: FitContent, sw: number, hh: number, measure: Measure): ChipMode | null {
  const n = 24 + measure(c.name, FONTS.chip);
  const v = 24 + measure(c.c, FONTS.small) + ghostWidth(c.c);
  if (n + v - 16 <= sw) return 'row';
  if (hh >= 44 && n <= sw && v <= sw) return 'stack';
  if (n <= sw) return 'name';
  return null;
}

/** True when `tier`'s text fits whole in a header of sw × hh px. */
export function fitsTier(
  tier: Tier,
  c: FitContent,
  sw: number,
  hh: number,
  measure: Measure,
  withRecord = true,
): boolean {
  if (tier === 'chip') return chipMode(c, sw, hh, measure) !== null;
  if (tier !== 'full' && tier !== 'card') return true;
  const f =
    tier === 'full' ? (c.serif ? FONTS.fullQ : FONTS.fullNm) : c.serif ? FONTS.cardQ : FONTS.cardNm;
  if (tier === 'card') {
    const iw = sw - 24;
    const n = wrapLines(c.headline, f.font, iw, measure);
    // A source line stands where the strip stood (16 px at least).
    const sl = c.sourceLine === undefined ? 0 : wrapLines(c.sourceLine, FONTS.src, iw, measure);
    if (sl > 3) return false;
    const srcExtra = sl === 0 ? 0 : Math.max(0, sl * 15 - 16);
    return (
      n <= 2 &&
      hh >= 70 + n * f.line + srcExtra &&
      measure(c.primary + (c.primaryDelta ? `  ${c.primaryDelta}` : ''), FONTS.small) +
        8 +
        measure(c.c, FONTS.small) +
        ghostWidth(c.c) <=
        iw
    );
  }
  const iw = sw - 48;
  const n = wrapLines(c.headline, f.font, iw, measure);
  const rf = recFace(c);
  const rl = c.rec === '' || !withRecord ? 0 : wrapLines(c.rec, rf.font, iw - rf.icon, measure);
  return (
    n <= 2 &&
    rl < 99 &&
    hh >= 146 + n * f.line + rl * rf.line + extraNeed(c, rl, iw) &&
    slotW(c.a, c.labels?.[0], c.deltaA, measure) +
      slotW(c.b, c.labels?.[1], c.deltaB, measure) +
      slotW(c.c, c.labels?.[2], undefined, measure) +
      ghostWidth(c.c) +
      56 <=
      iw
  );
}

/**
 * Room for the epitaph: on top of what the tier already needs, one to two
 * lines of it must fit in the cell's width and height. The tier is chosen
 * without it, so an epitaph never costs a cell its chart.
 */
export function epitaphFits(
  tier: Tier,
  c: FitContent,
  sw: number,
  hh: number,
  measure: Measure,
  /** Height already taken by the counts row. */
  above = 0,
): boolean {
  if (c.epitaph === undefined || (tier !== 'card' && tier !== 'full')) return false;
  const iw = sw - (tier === 'card' ? 24 : 48);
  const lines = wrapLines(c.epitaph, FONTS.epi, iw, measure);
  if (lines > EPITAPH_MAX_LINES) return false;
  const f =
    tier === 'full' ? (c.serif ? FONTS.fullQ : FONTS.fullNm) : c.serif ? FONTS.cardQ : FONTS.cardNm;
  const n = wrapLines(c.headline, f.font, iw, measure);
  const rf = recFace(c);
  const rl = tier === 'full' && c.rec !== '' ? wrapLines(c.rec, rf.font, iw - rf.icon, measure) : 0;
  const need = (tier === 'full' ? 146 : 70) + n * f.line + rl * rf.line + extraNeed(c, rl, iw);
  return hh >= need + above + lines * EPITAPH_LINE + 8;
}

/** The base height a tier needs for its title, slots, strip and record. */
function baseNeed(tier: Tier, c: FitContent, iw: number, measure: Measure): number {
  const f =
    tier === 'full' ? (c.serif ? FONTS.fullQ : FONTS.fullNm) : c.serif ? FONTS.cardQ : FONTS.cardNm;
  const n = wrapLines(c.headline, f.font, iw, measure);
  const rf = recFace(c);
  const rl = tier === 'full' && c.rec !== '' ? wrapLines(c.rec, rf.font, iw - rf.icon, measure) : 0;
  return (tier === 'full' ? 146 : 70) + n * f.line + rl * rf.line + extraNeed(c, rl, iw);
}

/**
 * Room for the counts buttons: one line, with its own height on top of the
 * tier. Like the epitaph, it never costs a cell its tier.
 */
export function countsFit(
  tier: Tier,
  c: FitContent,
  sw: number,
  hh: number,
  measure: Measure,
): boolean {
  if (c.counts === undefined || (tier !== 'card' && tier !== 'full')) return false;
  const iw = sw - (tier === 'card' ? 24 : 48);
  if (measure(c.counts, FONTS.cnt) > iw) return false;
  return hh >= baseNeed(tier, c, iw, measure) + COUNTS_LINE + 8;
}

export interface TierChoice {
  tier: Tier;
  chipMode?: ChipMode;
  /** Large-leaf treatment. */
  lg: boolean;
  /** Full tier only: the record line fits too. Without it the trio and strip still show. */
  rec?: boolean;
  /** The epitaph fits under the strip, in at most two lines. */
  epi?: boolean;
  /** The counts buttons fit under the strip, on one line. */
  cnt?: boolean;
}

/**
 * Pick the tier for a cell from its screen size after the camera.
 *
 * @param sw  Screen width of the cell.
 * @param hh  Screen height of the header (the whole cell for a leaf).
 * @param leaf  The cell has no children.
 */
export function chooseTier(
  sw: number,
  hh: number,
  content: FitContent,
  measure: Measure,
  leaf: boolean,
): TierChoice {
  // A full cell whose record line does not fit still shows its trio and strip.
  const tier = tierOf(
    sw,
    hh,
    (t) =>
      fitsTier(t, content, sw, hh, measure) ||
      (t === 'full' && fitsTier(t, content, sw, hh, measure, false)),
  );
  if (tier === 'tile') {
    return sw >= 14 && hh >= 14 ? { tier: 'dot', lg: false } : { tier, lg: false };
  }
  if (tier === 'chip') {
    const mode = chipMode(content, sw, hh, measure);
    return mode === null ? { tier: 'dot', lg: false } : { tier, chipMode: mode, lg: false };
  }
  const cnt = countsFit(tier, content, sw, hh, measure);
  const epi = epitaphFits(tier, content, sw, hh, measure, cnt ? COUNTS_LINE : 0);
  if (tier === 'full') {
    return {
      tier,
      lg: leaf && sw >= 560 && hh >= 420,
      rec: fitsTier('full', content, sw, hh, measure),
      epi,
      cnt,
    };
  }
  return { tier, lg: false, epi, cnt };
}
