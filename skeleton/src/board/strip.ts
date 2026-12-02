/**
 * Strip chart for full and card cells.
 *
 * Market line off-white, tells line amber, a gap band between them, the
 * strip window shaded and the playhead marked. Only hours up to the playhead
 * are drawn, so the chart never shows data from after the scored moment.
 */
export interface StripSeries {
  /** One value per replay hour, 0–1. */
  tells: number[];
  market: number[];
  /** Fixed top of the y axis (0–1). Defaults to a rounded max of the series. */
  yMax?: number;
}

export interface Pt {
  x: number;
  y: number;
}

export interface StripLayout {
  market: Pt[];
  tells: Pt[];
  /** Closed polygon between the two lines. */
  band: Pt[];
  /** Shaded window, in px. */
  window: { x0: number; x1: number };
  playheadX: number;
}

/** Hours covered by the window ending at the playhead (inclusive), clipped to the replay. */
export function windowSpan(
  playhead: number,
  win: number,
  lasth: number,
): { from: number; to: number } {
  const to = Math.max(0, Math.min(playhead, lasth));
  return { from: Math.max(0, to - win + 1), to };
}

/** Top of the y axis: the series max plus 15 %, rounded up to 5 points, at least 10. */
export function yMaxOf(series: StripSeries): number {
  if (series.yMax !== undefined) return series.yMax;
  const max = Math.max(0, ...series.tells, ...series.market);
  return Math.max(0.1, Math.ceil((max * 1.15) / 0.05) * 0.05);
}

export function stripLayout(
  series: StripSeries,
  w: number,
  h: number,
  playhead: number,
  win: number,
  lasth: number,
): StripLayout {
  const top = yMaxOf(series);
  const xOf = (i: number): number => (lasth <= 0 ? 0 : (i / lasth) * w);
  const yOf = (v: number): number => h - (Math.min(v, top) / top) * h;
  const { from, to } = windowSpan(playhead, win, lasth);
  const market: Pt[] = [];
  const tells: Pt[] = [];
  for (let i = 0; i <= to; i++) {
    const m = series.market[i];
    const t = series.tells[i];
    if (m !== undefined) market.push({ x: xOf(i), y: yOf(m) });
    if (t !== undefined) tells.push({ x: xOf(i), y: yOf(t) });
  }
  return {
    market,
    tells,
    band: [...tells, ...[...market].reverse()],
    window: { x0: xOf(from), x1: xOf(to) },
    playheadX: xOf(to),
  };
}

const COLORS = {
  market: '#ededed',
  tells: '#FFB23E',
  band: 'rgba(255,178,62,.18)',
  window: 'rgba(255,255,255,.06)',
  base: 'rgba(255,255,255,.07)',
} as const;

function path(g: CanvasRenderingContext2D, pts: Pt[], close: boolean): void {
  g.beginPath();
  pts.forEach((p, i) => {
    if (i === 0) g.moveTo(p.x, p.y);
    else g.lineTo(p.x, p.y);
  });
  if (close) g.closePath();
}

/** Draw the strip into `canvas`, sized to its parent box. No-op without a 2D context. */
export function drawStrip(
  canvas: HTMLCanvasElement,
  series: StripSeries | undefined,
  playhead: number,
  win: number,
  lasth: number,
): void {
  const box = canvas.parentElement;
  if (box === null) return;
  const w = box.clientWidth;
  const h = box.clientHeight;
  if (w < 8 || h < 8) return;
  const g = canvas.getContext('2d');
  if (g === null) return;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  g.fillStyle = COLORS.base;
  g.fillRect(0, h - 1, w, 1);
  if (series === undefined) return;

  const L = stripLayout(series, w, h, playhead, win, lasth);
  g.fillStyle = COLORS.window;
  g.fillRect(L.window.x0, 0, Math.max(1, L.window.x1 - L.window.x0), h);
  if (L.band.length > 2) {
    path(g, L.band, true);
    g.fillStyle = COLORS.band;
    g.fill();
  }
  g.lineJoin = 'round';
  g.lineWidth = 1.5;
  path(g, L.market, false);
  g.strokeStyle = COLORS.market;
  g.stroke();
  path(g, L.tells, false);
  g.strokeStyle = COLORS.tells;
  g.stroke();
  g.fillStyle = COLORS.tells;
  g.fillRect(Math.round(L.playheadX) - 0.5, 0, 1, h);
}
