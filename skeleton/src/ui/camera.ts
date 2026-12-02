import { interpolateZoom } from 'd3-interpolate';
import type { CameraView, LayoutRect } from './types.js';

/** Minimum and maximum animation duration in ms. */
const DUR_MIN = 300;
const DUR_MAX = 750;
/** Factor applied to d3's raw zoom duration. */
const DUR_FACTOR = 0.55;

/**
 * Compute the camera view that frames `rect` to fill the board.
 *
 * The view centre is the rect's midpoint; `width` is 1.02× the rect width
 * (small margin; exactly 1× for the front page, which has no frame); `aspect` is the rect's height/width ratio.
 */
export function frameOf(rect: LayoutRect): CameraView {
  const w = rect.x1 - rect.x0;
  const h = rect.y1 - rect.y0;
  // The front page fills the board exactly; every other frame keeps a 2 % margin.
  const margin = rect.depth === 0 ? 1 : 1.02;
  return {
    cx: (rect.x0 + rect.x1) / 2,
    cy: (rect.y0 + rect.y1) / 2,
    width: w * margin,
    aspect: h / w,
  };
}

/**
 * Encode a CameraView as the [cx, cy, width] triple that interpolateZoom
 * expects.
 */
function toTriple(v: CameraView): [number, number, number] {
  return [v.cx, v.cy, v.width];
}

/**
 * Given current view `a`, target view `b`, and eased t ∈ [0, 1],
 * return the interpolated view.
 *
 * Uses d3-interpolate's interpolateZoom, which implements the
 * Jarke van Wijk & Wim Nuij smooth zoom with rho=sqrt(2).
 */
export function interpolateCamera(a: CameraView, b: CameraView, t: number): CameraView {
  const interp = interpolateZoom(toTriple(a), toTriple(b));
  const [cx, cy, width] = interp(t);
  // Interpolate aspect log-linearly
  const aspect = Math.exp(Math.log(a.aspect) + (Math.log(b.aspect) - Math.log(a.aspect)) * t);
  return { cx, cy, width, aspect };
}

/**
 * Compute the animation duration in ms.
 *
 * Returns 0 when reducedMotion is true (jump immediately).
 * Otherwise clamps d3's raw duration × factor to [300, 750] ms.
 */
export function animDuration(zoomInterp: { duration: number }, reducedMotion: boolean): number {
  if (reducedMotion) return 0;
  return Math.max(DUR_MIN, Math.min(DUR_MAX, zoomInterp.duration * DUR_FACTOR));
}

/**
 * Build an interpolateZoom interpolator between two camera views, ready for
 * use in an animation loop.
 */
export function buildZoomInterp(
  a: CameraView,
  b: CameraView,
): ReturnType<typeof interpolateZoom> & { duration: number } {
  return interpolateZoom(toTriple(a), toTriple(b));
}

/** A laid-out rect projected onto the board viewport. */
export interface ScreenRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  /** Header height on screen: the header strip of a parent, the whole cell of a leaf. */
  hh: number;
}

/**
 * Project `rect` through the camera onto a vw × vh viewport.
 * Pure; the board uses it to size every cell and to pick each cell's tier.
 */
export function screenRect(rect: LayoutRect, view: CameraView, vw: number, vh: number): ScreenRect {
  const kx = vw / view.width;
  const ky = vh / (view.width * view.aspect);
  const sw = (rect.x1 - rect.x0) * kx;
  const sh = (rect.y1 - rect.y0) * ky;
  return {
    sx: (rect.x0 - view.cx) * kx + vw / 2,
    sy: (rect.y0 - view.cy) * ky + vh / 2,
    sw,
    sh,
    hh: rect.children.length > 0 ? rect.paddingTop * ky : sh,
  };
}
