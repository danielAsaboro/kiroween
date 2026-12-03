/**
 * The haunt: one hand-drawn icon set as inline SVG, plus the faint wallpaper
 * built from it. Line style: 1.5 stroke, round caps and joins, currentColor,
 * drawn in a slightly wobbly hand. No emoji, no icon fonts.
 *
 * Shapes either mean something or stay in the far background:
 *   tombstone  a Killed tell (the tell is dead)
 *   ghost      an Ungraded question (it haunts the board, nothing to grade yet)
 *   candle     a Collecting tell (it waits)
 *   raven      the lead question (the omen)
 *   spider     all seven asserts pass
 * The rest (jack-o'-lantern, bat, cauldron, crescent moon, cobweb) are wallpaper.
 */

import { killDetail, labelOf } from '../landing/verdict.js';

export type HauntName =
  | 'ghost'
  | 'jack'
  | 'bat'
  | 'raven'
  | 'tombstone'
  | 'candle'
  | 'cauldron'
  | 'moon'
  | 'spider'
  | 'cobweb';

/** Every icon is drawn in a 48 x 48 box. */
export const HAUNT_BOX = 48;

const dot = (cx: number, cy: number, r = 1.3): string =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="currentColor" stroke="none"/>`;

/** Mirror a group about the vertical centre line of the box. */
const mirror = (inner: string): string => `<g transform="matrix(-1 0 0 1 48 0)">${inner}</g>`;

/** A cobweb in the top-left corner: five rays and four sagging rings. */
function cobwebBody(): string {
  const angles = [0, 21, 44, 67, 90].map((a) => (a * Math.PI) / 180);
  const rays = angles.map((a) => [46 * Math.cos(a), 46 * Math.sin(a)] as const);
  const rings = [11, 21, 31, 42];
  const wob = [0.4, -0.7, 0.9, -0.3, 0.6, -0.5, 0.2, 0.8];
  let d = rays.map(([x, y]) => `M0 0L${x.toFixed(1)} ${y.toFixed(1)}`).join('');
  rings.forEach((r, ri) => {
    for (let i = 0; i < angles.length - 1; i++) {
      const a0 = angles[i] as number;
      const a1 = angles[i + 1] as number;
      const w = wob[(ri * 4 + i) % wob.length] as number;
      const p0 = [(r + w) * Math.cos(a0), (r + w) * Math.sin(a0)];
      const p1 = [(r - w) * Math.cos(a1), (r - w) * Math.sin(a1)];
      const mid = [(p0[0] as number) + ((p1[0] as number) - (p0[0] as number)) / 2, 0];
      mid[1] = (p0[1] as number) + ((p1[1] as number) - (p0[1] as number)) / 2;
      // Pull the control point towards the corner so the thread sags.
      const c = [(mid[0] as number) * 0.8, (mid[1] as number) * 0.8];
      d += `M${(p0[0] as number).toFixed(1)} ${(p0[1] as number).toFixed(1)}Q${(c[0] as number).toFixed(1)} ${(c[1] as number).toFixed(1)} ${(p1[0] as number).toFixed(1)} ${(p1[1] as number).toFixed(1)}`;
    }
  });
  return `<path d="${d}"/>`;
}

/** Inner markup of each icon: stroke-only unless a part is marked fill. */
export const HAUNT_BODY: Record<HauntName, string> = {
  ghost:
    '<path d="M10.5 42.5C9.8 33 9.6 26 10 21.5C10.8 12.5 16.5 6.2 24.2 6C32 6.2 37.6 12.4 38 21.6C38.3 26.5 38.2 34 37.5 42.3L33.2 37.8L28.8 42.7L24.3 38L19.6 42.6L15 37.6Z"/>' +
    '<path d="M20.5 28.5C22.2 30.6 25.6 30.8 27.7 28.4"/>' +
    dot(19.2, 20.6, 1.7) +
    dot(29.1, 21, 1.5),
  jack:
    '<path d="M24.3 12.2C14.5 9 5.4 15.6 6.2 27C7 37.8 15.2 43 24 42.6C33 43 41.2 37.6 42 26.8C42.8 15.8 34 9.3 24.3 12.2Z"/>' +
    '<path d="M24.2 12.2C24.4 8.8 26.2 6.4 29.6 5"/>' +
    '<path d="M15.8 14.2C10.6 21.2 10.8 33.2 17.2 41"/>' +
    '<path d="M32.6 14C37.8 21 37.4 33.4 31 41"/>' +
    '<path d="M13.6 22.4L19.4 22.9L16.2 27.6Z"/>' +
    '<path d="M28.7 22.9L34.6 22.2L32.2 27.4Z"/>' +
    '<path d="M23.2 28.6L24.9 28.5L24 30.4Z"/>' +
    '<path d="M15 33.2L18.4 31.4L21.2 34.2L24.2 31.6L27.2 34.3L29.8 31.5L33.2 33"/>',
  bat:
    '<path d="M24 17.6C22 17.8 20.4 16.4 20.2 13.2L22.4 15L24 14.2L25.6 15L27.8 13.2C27.6 16.4 26 17.8 24 17.6Z"/>' +
    '<path d="M24 17.6V29.4"/>' +
    '<path d="M22.8 20C17.4 14.4 9.6 14.8 3.6 21.6C6.2 20.6 8.4 22 9.2 25.4C11.6 22.6 14.2 23.8 15.4 28.2C17.8 24.6 21 25.4 23.6 31"/>' +
    mirror(
      '<path d="M22.8 20C17.4 14.4 9.6 14.8 3.6 21.6C6.2 20.6 8.4 22 9.2 25.4C11.6 22.6 14.2 23.8 15.4 28.2C17.8 24.6 21 25.4 23.6 31"/>',
    ) +
    dot(22.6, 17.4, 0.6) +
    dot(25.4, 17.4, 0.6),
  raven:
    '<path d="M43.4 17.2L35.8 15.6C34.6 12.4 30.6 11.6 28 13.8C25.6 15.8 25 18.4 23.8 19.6C16 20.4 8.6 26.4 5.4 33.8L2.8 41L9.4 37.6L8 43.4L14.2 38.6C19.6 39.2 26.6 38 30.6 32.4C33.4 28.4 34.2 22.6 35.8 18.6"/>' +
    '<path d="M24.6 40.2L23.2 45.4M29.4 38.6L29.8 45.4"/>' +
    '<path d="M16 28.2C20 28.8 24.6 27.2 27 23.4"/>' +
    dot(32, 15.4, 1.1),
  tombstone:
    '<path d="M11.6 42.4L11.8 20C11.9 11.6 16.8 6.2 24 6C31.2 6.3 36.2 11.6 36.3 20.2L36.4 42.4"/>' +
    '<path d="M7.6 42.6H40.6"/>' +
    '<path d="M16.8 18.8V27M16.8 18.8H19.6C22 18.8 22 22.8 19.6 22.8H16.8M19.4 22.8L22 27"/>' +
    '<path d="M25.2 18.8V27"/>' +
    '<path d="M28.6 27V18.8H31.4C33.8 18.8 33.8 22.8 31.4 22.8H28.6"/>' +
    '<path d="M24.4 33.2L22.6 35.6L24.8 37.4L23.6 40.8"/>' +
    '<path d="M8.8 42.6L7.6 39.4M12.4 42.6L12.8 40M36.4 42.6L38 39.6M40 42.6L40.4 40.6"/>',
  candle:
    '<path d="M18 21.2C18.2 19.8 19.2 19.4 20.4 19.4H27.8C29.2 19.4 30 20 30 21.4L30.2 40.2C30.2 41.4 29.4 41.8 28.2 41.8H20C18.8 41.8 18 41.4 18.1 40Z"/>' +
    '<path d="M18.2 26.6C21.4 28.8 22.6 27.6 22.4 24.6"/>' +
    '<path d="M24.2 19.2V15.8"/>' +
    '<path d="M24.2 14.8C19.8 11.6 21.8 7.2 24.4 3.6C26.2 7.2 28.8 11.2 24.2 14.8Z"/>' +
    '<path d="M12.8 41.8H35.6M14.2 41.8C14.4 44.2 15.6 44.6 17 44.6H31.4C32.8 44.6 34 44 34.2 41.8"/>',
  cauldron:
    '<path d="M9.2 18.4C5.6 28.6 8.6 39.4 18.2 42.2L30 42.3C39.4 39.6 42.6 28.8 38.8 18.2"/>' +
    '<path d="M9 18.2C9.4 15.2 15.6 13.8 24 13.8C32.4 13.8 38.6 15.4 38.8 18.2C38.6 21 32.4 22.6 24 22.6C15.6 22.6 9.2 21 9 18.2Z"/>' +
    '<path d="M16.4 42.3L14.2 46.2M31.8 42.3L34.2 46.2"/>' +
    '<path d="M8.6 21.6C4.6 21 3.4 24.6 6.6 26"/>' +
    '<path d="M18.6 11.2C16.4 10.6 16.2 8 18.4 7.6C20.6 7.2 21.4 9.6 19.8 11"/>' +
    '<path d="M27.6 10.4C26 8.8 27 6.2 29 6.4C31 6.6 31.4 9 30 10.2"/>' +
    '<circle cx="23.4" cy="4.4" r="1.6"/>',
  moon:
    '<path d="M30.4 5.8C18.4 7 10.4 16.2 12.2 28.2C14 39.4 25 45.4 36.2 41.4C27.4 40.2 21.2 33 21.4 24.8C21.6 16.6 25 9.6 30.4 5.8Z"/>' +
    '<path d="M38.4 11.6V17.4M35.4 14.5H41.4"/>' +
    '<path d="M42 28.6V32M40.3 30.3H43.7"/>',
  spider:
    '<path d="M24.2 0V16.4"/>' +
    '<path d="M24 14.4C26.4 14.4 28 16.2 27.8 18.4C27.6 20.2 26.2 21.2 24 21.2C21.8 21.2 20.4 20.2 20.2 18.4C20 16.2 21.6 14.4 24 14.4Z"/>' +
    '<path d="M24 21.2C28 21.4 30.4 24.4 30.2 28.6C30 33 27.4 35.8 24 35.8C20.6 35.8 18 33 17.8 28.6C17.6 24.4 20 21.2 24 21.2Z"/>' +
    '<path d="M20.6 24.4C15.8 21.2 11.4 22.4 9.2 27.6M19.6 28C14.8 27.8 11.6 30.8 10.6 36M20 31.8C16.8 34.4 15.2 38.2 15.8 42.6M21 20.6C16.6 16.2 12.6 15.8 9.6 19.4"/>' +
    mirror(
      '<path d="M20.6 24.4C15.8 21.2 11.4 22.4 9.2 27.6M19.6 28C14.8 27.8 11.6 30.8 10.6 36M20 31.8C16.8 34.4 15.2 38.2 15.8 42.6M21 20.6C16.6 16.2 12.6 15.8 9.6 19.4"/>',
    ) +
    dot(22.8, 17.2, 0.7) +
    dot(25.4, 17.2, 0.7),
  cobweb: cobwebBody(),
};

export const HAUNT_NAMES = Object.keys(HAUNT_BODY) as HauntName[];

/** A whole icon as a standalone SVG string, drawn in currentColor. */
function wrap(name: HauntName): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${HAUNT_BOX.toString()} ${HAUNT_BOX.toString()}" ` +
    `fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" ` +
    `aria-hidden="true" focusable="false">${HAUNT_BODY[name]}</svg>`
  );
}

/** The icon set: name to inline SVG string. */
export const HAUNT: Record<HauntName, string> = Object.fromEntries(
  HAUNT_NAMES.map((n) => [n, wrap(n)]),
) as Record<HauntName, string>;

/** Build an icon as a DOM node (parsed from the static strings above). */
export function hauntNode(name: HauntName, className?: string): SVGSVGElement {
  const doc = new DOMParser().parseFromString(HAUNT[name], 'image/svg+xml');
  const svg = document.importNode(doc.documentElement, true) as unknown as SVGSVGElement;
  if (className !== undefined) svg.setAttribute('class', className);
  return svg;
}

// ── What each shape means ────────────────────────────────────────────────

/** The state word a cell prints and the shape that sits behind it. */
export const MEANING: Record<string, HauntName> = {
  Killed: 'tombstone',
  Ungraded: 'ghost',
  Collecting: 'candle',
};

/** The shape for a state word, if it has one. */
export function meaningOf(state: string): HauntName | undefined {
  return MEANING[state];
}

// ── Wallpaper ────────────────────────────────────────────────────────────

/** Tile size in px. */
export const TILE = 480;

interface Spot {
  name: HauntName;
  x: number;
  y: number;
  size: number;
  rot: number;
}

/** Scattered by hand: irregular spacing, small rotations, no grid. */
const SPOTS: Spot[] = [
  { name: 'ghost', x: 22, y: 30, size: 52, rot: -8 },
  { name: 'bat', x: 168, y: 12, size: 40, rot: 11 },
  { name: 'jack', x: 292, y: 52, size: 54, rot: -5 },
  { name: 'tombstone', x: 398, y: 20, size: 46, rot: 6 },
  { name: 'moon', x: 92, y: 118, size: 38, rot: 14 },
  { name: 'raven', x: 214, y: 138, size: 44, rot: -9 },
  { name: 'candle', x: 346, y: 148, size: 44, rot: 4 },
  { name: 'spider', x: 440, y: 120, size: 40, rot: -6 },
  { name: 'cauldron', x: 16, y: 226, size: 50, rot: 7 },
  { name: 'jack', x: 138, y: 262, size: 44, rot: 12 },
  { name: 'ghost', x: 262, y: 246, size: 40, rot: 9 },
  { name: 'bat', x: 372, y: 262, size: 46, rot: -12 },
  { name: 'tombstone', x: 60, y: 366, size: 42, rot: -4 },
  { name: 'raven', x: 176, y: 392, size: 40, rot: 8 },
  { name: 'jack', x: 300, y: 372, size: 50, rot: -8 },
  { name: 'moon', x: 410, y: 384, size: 36, rot: -14 },
  { name: 'candle', x: 232, y: 446, size: 30, rot: 5 },
];

export interface WallpaperOptions {
  /** Colour of every line that is not a jack-o'-lantern. */
  bone: string;
  /** Opacity 0–1 of the bone lines. */
  boneOpacity: number;
  /** Jack-o'-lanterns: pumpkin colour and opacity. Omit to draw them in bone. */
  pumpkin?: string;
  pumpkinOpacity?: number;
  /** Which shapes to draw: all, or only the jacks, or everything except the jacks. */
  layer?: 'all' | 'jacks' | 'rest';
}

/** One tile of the wallpaper as an SVG document string. */
export function wallpaperSvg(o: WallpaperOptions): string {
  const layer = o.layer ?? 'all';
  const parts: string[] = [];
  for (const s of SPOTS) {
    const isJack = s.name === 'jack';
    if (layer === 'jacks' && !isJack) continue;
    if (layer === 'rest' && isJack) continue;
    const pumpkin = isJack && o.pumpkin !== undefined;
    const color = pumpkin ? (o.pumpkin as string) : o.bone;
    const opacity = pumpkin ? (o.pumpkinOpacity ?? o.boneOpacity) : o.boneOpacity;
    const k = s.size / HAUNT_BOX;
    parts.push(
      `<g transform="translate(${s.x.toString()} ${s.y.toString()}) rotate(${s.rot.toString()} ${(s.size / 2).toString()} ${(s.size / 2).toString()}) scale(${k.toFixed(3)})" ` +
        `stroke="${color}" opacity="${opacity.toString()}" fill="none">${HAUNT_BODY[s.name].replaceAll('currentColor', color)}</g>`,
    );
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE.toString()}" height="${TILE.toString()}" viewBox="0 0 ${TILE.toString()} ${TILE.toString()}" ` +
    `stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${parts.join('')}</svg>`
  );
}

/** A CSS url() for an SVG string. */
export function svgUrl(svg: string): string {
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/** Board wallpaper opacity. The board test holds this at or below 3 %. */
export const BOARD_WALLPAPER_OPACITY = 0.025;
/** Landing wallpaper: bone lines and the pumpkins. */
export const LANDING_BONE_OPACITY = 0.04;
export const LANDING_PUMPKIN_OPACITY = 0.07;
/** Cobweb corners. */
export const COBWEB_OPACITY = 0.1;
/** Meaning shapes behind a card. */
export const MEANING_OPACITY = 0.09;

// ── Epitaphs ─────────────────────────────────────────────────────────────

/** What an epitaph needs of a tell: a score card or a board-data tell record, plus its id. */
export interface EpitaphTell {
  /** Tell id, e.g. "tankers". */
  tell: string;
  verdict: string;
  hits?: number | null;
  misses?: number | null;
  falseAlarms?: number | null;
  deltaBrier?: readonly number[] | null;
}

/**
 * The line cut into a Killed tell's tombstone, built from that tell's own
 * numbers: "Here lies Tankers. 14 hits, 47 false alarms, 84 misses." or, when
 * the tell made forecasts worse, "Here lies Fresh wallets. Made the market
 * 0.007 worse." Null for any tell that is not Killed.
 */
export function epitaph(t: EpitaphTell): string | null {
  if (t.verdict !== 'killed') return null;
  const detail = killDetail(t);
  if (detail === null) return null;
  const d = t.deltaBrier?.[0];
  const body =
    detail.kind === 'delta' && d !== undefined
      ? `Made the market ${Math.abs(d).toFixed(3)} worse.`
      : `${detail.text}.`;
  return `Here lies ${labelOf(t.tell)}. ${body}`;
}
