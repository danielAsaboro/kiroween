/**
 * mountBoard — the shared page shell for every Omens board.
 *
 * Builds the chrome (index, top bar with breadcrumb, Island and strip window,
 * notes margin, replay bar), draws one cell per laid-out node and keeps each
 * cell in the richest tier whose text fits at its on-screen size.
 *
 * Both apps call this with their own seed tree and valOf. All numbers come
 * from the callbacks; nothing here reads board data. DOM is built with
 * createElement and textContent only.
 */
import { chooseTier } from '../board/fit.js';
import type { FitContent, Measure } from '../board/fit.js';
import { shouldFlash } from '../board/flash.js';
import { renderCell } from '../board/render.js';
import { drawStrip } from '../board/strip.js';
import type { StripSeries } from '../board/strip.js';
import type { CellNode } from '../board/types.js';
import { BoardUI } from './board.js';
import type { ScreenRect } from './camera.js';
import { layoutTree } from './layout.js';
import { LOOK } from './look.js';
import { LASTH, SETTLED } from './replay.js';
import type { ReplaySpeed } from './replay.js';
import { SHELL_CSS } from './shell-css.js';
import type { BoardNode, LayoutRect, NoteEntry, NoteKind } from './types.js';
import { formatWhen } from './when.js';

export type ValOf = (
  id: string,
  playhead: number,
) => { gap: string; tells: string; market: string; lit: boolean };

export interface MountOptions {
  root: HTMLElement;
  /** Board title shown above the index. */
  title: string;
  tree: BoardNode;
  notes: NoteEntry[];
  leadId: string;
  valOf: ValOf;
  /** ISO time of replay hour 0. Present means the board has a replay bar. */
  replayStart?: string;
  /** Plain-text status line above the board (e.g. the ungraded notice). */
  banner?: string;
  /** Numeric history for a node's strip chart. Nodes without one get an empty strip. */
  seriesOf?: (id: string) => StripSeries | undefined;
  /** Record line shown on a full-tier cell. */
  recordOf?: (id: string) => string;
}

const WINDOWS: Array<[string, number]> = [
  ['12 h', 12],
  ['33 h', 33],
  ['3 d', 72],
  ['Week', 201],
];
const SPEEDS: ReplaySpeed[] = [1, 5, 20];
const FEEDS: Array<[string, NoteKind]> = [
  ['All', 'all'],
  ['Press', 'press'],
  ['Your AI', 'ai'],
];
const PLAY_PATH = 'M3 1.5v9l7-4.5z';
const PAUSE_PATH = 'M2.5 1.5h2.5v9H2.5zM7 1.5h2.5v9H7z';
const SVG_NS = 'http://www.w3.org/2000/svg';

type El<K extends keyof HTMLElementTagNameMap> = HTMLElementTagNameMap[K];

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): El<K> {
  const e = document.createElement(tag);
  if (className !== undefined) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

function icon(path: string, size = 12): { svg: SVGSVGElement; path: SVGPathElement } {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 12 12');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVG_NS, 'path');
  p.setAttribute('d', path);
  p.setAttribute('fill', 'currentColor');
  svg.appendChild(p);
  return { svg, path: p };
}

function injectStyles(): void {
  if (document.getElementById('omens-styles') !== null) return;
  const style = el('style');
  style.id = 'omens-styles';
  style.textContent = `${LOOK}\n${SHELL_CSS}`;
  document.head.appendChild(style);
}

/** Text measurer: canvas when available, a width estimate otherwise (tests). */
function makeMeasure(): Measure {
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = document.createElement('canvas').getContext('2d');
  } catch {
    ctx = null;
  }
  const cache = new Map<string, number>();
  // Pad every width by 4 % so a font-metric mismatch never clips a glyph.
  const SAFETY = 1.04;
  return (text, font) => {
    const key = `${font}|${text}`;
    let w = cache.get(key);
    if (w === undefined) {
      if (ctx !== null) {
        ctx.font = font;
        w = ctx.measureText(text).width;
      } else {
        const px = Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 12);
        w = text.length * px * 0.58;
      }
      w *= SAFETY;
      cache.set(key, w);
    }
    return w;
  };
}

/** A segmented control. Calls `onChange` with the pressed button's value. */
function segmented<T extends string | number>(
  label: string,
  items: Array<[string, T]>,
  current: T,
  onChange: (v: T) => void,
): HTMLElement {
  const wrap = el('div', 'seg');
  wrap.setAttribute('role', 'group');
  wrap.setAttribute('aria-label', label);
  const buttons = items.map(([text, value]) => {
    const b = el('button', undefined, text);
    b.type = 'button';
    b.addEventListener('click', () => {
      for (const o of buttons) o.setAttribute('aria-pressed', String(o === b));
      onChange(value);
    });
    b.setAttribute('aria-pressed', String(value === current));
    wrap.appendChild(b);
    return b;
  });
  return wrap;
}

interface CellState {
  el: HTMLElement;
  key: string;
  dirty: boolean;
  sig: string;
  sigP: number;
}

export function mountBoard(o: MountOptions): BoardUI {
  injectStyles();
  const { root } = o;
  while (root.firstChild) root.removeChild(root.firstChild);
  root.classList.add('omens-app');
  const hasReplay = o.replayStart !== undefined;

  // ── Left index ───────────────────────────────────────────────────────────
  const index = el('aside', 'index');
  index.setAttribute('aria-label', 'Topics');
  const brand = el('div', 'brand');
  const logo = document.createElementNS(SVG_NS, 'svg');
  logo.setAttribute('width', '20');
  logo.setAttribute('height', '20');
  logo.setAttribute('viewBox', '0 0 20 20');
  logo.setAttribute('aria-hidden', 'true');
  for (const [r, fill] of [
    [8.25, false],
    [3.5, true],
  ] as const) {
    const c = document.createElementNS(SVG_NS, 'circle');
    c.setAttribute('cx', '10');
    c.setAttribute('cy', '10');
    c.setAttribute('r', String(r));
    c.setAttribute('fill', fill ? '#FFB23E' : 'none');
    if (!fill) {
      c.setAttribute('stroke', '#FFB23E');
      c.setAttribute('stroke-width', '1.5');
    }
    logo.appendChild(c);
  }
  brand.append(logo, el('span', undefined, o.title));
  const indexEl = el('nav', 'tree');
  index.append(brand, indexEl);

  // ── Top bar ──────────────────────────────────────────────────────────────
  const top = el('div', 'top');
  const crumbsEl = el('nav', 'crumbs');
  crumbsEl.setAttribute('aria-label', 'Path');
  const islandEl = el('button', 'island');
  islandEl.type = 'button';
  islandEl.appendChild(el('span', 'island-in'));
  const tctl = el('div', 'tctl');
  const outBtn = el('button', 'btn', 'Out ');
  outBtn.type = 'button';
  outBtn.hidden = true;
  outBtn.appendChild(el('kbd', undefined, 'Esc'));
  let win = 33;
  const winSeg = segmented('Strip window', WINDOWS, win, (h) => {
    win = h;
    ui.setStripWindow(h);
  });
  tctl.append(winSeg, outBtn);
  top.append(crumbsEl, islandEl, tctl);

  // ── Board ────────────────────────────────────────────────────────────────
  const board = el('main', 'board');
  const viewport = el('div', 'vp');
  viewport.setAttribute('role', 'application');
  viewport.setAttribute('aria-label', 'Zoomable topic board');
  board.appendChild(viewport);

  // ── Notes margin ─────────────────────────────────────────────────────────
  const margin = el('aside', 'margin');
  margin.setAttribute('aria-label', 'Notes');
  const mbar = el('div', 'mbar');
  mbar.appendChild(segmented('Notes feed', FEEDS, 'all' as NoteKind, (k) => ui.setNoteKind(k)));
  const notesEl = el('div', 'notes');
  margin.append(mbar, notesEl);

  root.append(index, top);
  if (o.banner !== undefined) {
    const b = el('p', 'banner', o.banner);
    b.setAttribute('role', 'note');
    root.appendChild(b);
  }
  root.append(board, margin);

  // ── Cells ────────────────────────────────────────────────────────────────
  const layout = layoutTree(o.tree);
  const byId = new Map<string, BoardNode>();
  const namesPath = new Map<string, string[]>();
  (function walk(n: BoardNode, path: string[]): void {
    byId.set(n.id, n);
    namesPath.set(n.id, path);
    for (const c of n.children ?? []) walk(c, [...path, n.name]);
  })(o.tree, []);

  /** The question a section or page speaks for: the lead if it is inside, else the first. */
  function leadOf(n: BoardNode): BoardNode {
    if (n.kind !== 'section' && n.kind !== 'page') return n;
    let first: BoardNode | undefined;
    let lead: BoardNode | undefined;
    (function find(x: BoardNode): void {
      if (x.kind === 'question') {
        first ??= x;
        if (x.id === o.leadId) lead = x;
      }
      for (const c of x.children ?? []) find(c);
    })(n);
    return lead ?? first ?? n;
  }

  let playhead = 0;
  const measure = makeMeasure();
  const cells = new Map<string, CellState>();

  function contentOf(n: BoardNode): { node: CellNode; fit: FitContent } {
    const v = o.valOf(leadOf(n).id, playhead);
    const questionLike = n.kind === 'question' || n.kind === 'section' || n.kind === 'page';
    const labels: [string, string, string] = questionLike
      ? ['Tells', 'Market', 'Gap']
      : ['Reading', 'Fire line', 'State'];
    const rec = o.recordOf?.(n.id) ?? '';
    const node: CellNode = {
      id: n.id,
      kind: n.kind,
      name: n.name,
      ...(n.headline !== undefined ? { headline: n.headline } : {}),
      ancestorNames: namesPath.get(n.id) ?? [],
      weight: n.kind === 'source' || n.kind === 'node' ? 0 : 1,
      slots: {
        labelA: labels[0],
        valueA: v.tells,
        labelB: labels[1],
        valueB: v.market,
        labelC: labels[2],
        valueC: v.gap,
        lit: v.lit,
        sig: `${v.tells}|${v.market}|${v.gap}`,
      },
      recordLine: rec,
      focused: false,
    };
    return {
      node,
      fit: {
        serif: questionLike,
        headline: n.headline ?? n.name,
        name: n.name,
        primary: questionLike ? v.market : v.tells,
        a: v.tells,
        b: v.market,
        c: v.gap,
        rec,
      },
    };
  }

  const scratch = el('div');
  let curFrame = layout.id;
  const reduced =
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function seriesFor(id: string): StripSeries | undefined {
    return o.seriesOf?.(id);
  }

  function build(rect: LayoutRect, scr: ScreenRect, frameId: string): void {
    const st = cells.get(rect.id);
    const n = byId.get(rect.id);
    if (st === undefined || n === undefined || rect.depth === 0) return;
    const { node, fit } = contentOf(n);
    const leaf = rect.children.length === 0;
    const choice = chooseTier(scr.sw, scr.hh, fit, measure, leaf);
    const key = `${choice.tier}|${choice.chipMode ?? ''}|${choice.lg ? 'lg' : ''}`;
    const focused = frameId === rect.id;
    let cur = st.el;

    if (key !== st.key || st.dirty) {
      node.focused = focused;
      scratch.textContent = '';
      const fresh = renderCell(node, choice.tier, scratch, {
        screenW: scr.sw,
        screenH: scr.sh,
        headerH: scr.hh,
        ...(choice.chipMode !== undefined ? { chipMode: choice.chipMode } : {}),
        lg: choice.lg,
      });
      fresh.style.cssText = cur.style.cssText;
      fresh.hidden = cur.hidden;
      fresh.dataset['id'] = rect.id;
      fresh.dataset['depth'] = String(rect.depth);
      if (choice.tier !== 'tile' && choice.tier !== 'dot') {
        fresh.tabIndex = 0;
        fresh.setAttribute('role', 'button');
      }
      if (
        shouldFlash(st.sig, node.slots.sig) &&
        st.sigP !== playhead &&
        !reduced &&
        st.sig !== ''
      ) {
        fresh.classList.add('cell--chg');
        fresh.addEventListener('animationend', () => fresh.classList.remove('cell--chg'), {
          once: true,
        });
      }
      cur.replaceWith(fresh);
      cur = fresh;
      st.el = fresh;
      st.key = key;
      st.dirty = false;
      st.sig = node.slots.sig;
      st.sigP = playhead;
      const canvas = fresh.querySelector('canvas');
      if (canvas !== null) drawStrip(canvas, seriesFor(rect.id), playhead, win, LASTH);
    }
    cur.classList.toggle('cell--focused', focused);
    cur.classList.toggle('cell--dim', node.weight === 0 && !focused);
    const hd = cur.querySelector<HTMLElement>('.cell-hd');
    if (hd !== null) hd.style.height = `${scr.hh.toFixed(1)}px`;
  }

  (function draw(rect: LayoutRect): void {
    const n = byId.get(rect.id);
    if (n !== undefined) {
      const { node } = contentOf(n);
      const e = renderCell(node, 'tile', viewport);
      e.dataset['id'] = rect.id;
      e.dataset['depth'] = String(rect.depth);
      cells.set(rect.id, { el: e, key: 'tile||', dirty: false, sig: '', sigP: -1 });
    }
    for (const c of rect.children) draw(c);
  })(layout);

  const goto = (e: Event): void => {
    const cell = (e.target as Element).closest<HTMLElement>('.cell[data-id]');
    const id = cell?.dataset['id'];
    if (id !== undefined && id !== curFrame) ui.flyTo(id);
  };
  viewport.addEventListener('click', goto);
  viewport.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && (e.target as Element).matches('.cell')) {
      e.preventDefault();
      e.stopPropagation();
      goto(e);
    }
  });

  // ── Replay bar ───────────────────────────────────────────────────────────
  let scrub: HTMLInputElement | undefined;
  let whenEl: HTMLElement | undefined;
  let playIcon: SVGPathElement | undefined;
  let playBtn: HTMLButtonElement | undefined;
  if (o.replayStart !== undefined) {
    const bar = el('div', 'scrub');
    const play = el('button', 'play');
    play.type = 'button';
    play.setAttribute('aria-label', 'Play replay');
    const pi = icon(PLAY_PATH);
    playIcon = pi.path;
    playBtn = play;
    play.appendChild(pi.svg);
    play.addEventListener('click', () => ui.play());
    const step = el('button', 'ib');
    step.type = 'button';
    step.setAttribute('aria-label', 'Step one hour');
    step.appendChild(icon('M2 1.5v9l6-4.5zM9 1.5h1.5v9H9z').svg);
    step.addEventListener('click', () => ui.step(1));

    const track = el('div', 'track');
    const ticks = el('div', 'ticks');
    for (const n of o.notes) {
      const t = el('i');
      t.style.left = `${((n.p / SETTLED) * 100).toString()}%`;
      ticks.appendChild(t);
    }
    scrub = el('input');
    scrub.type = 'range';
    scrub.min = '0';
    scrub.max = String(SETTLED);
    scrub.step = '1';
    scrub.value = '0';
    scrub.setAttribute('aria-label', 'Replay time');
    const input = scrub;
    input.addEventListener('input', () => {
      ui.pause();
      ui.setPlayhead(Number(input.value));
    });
    track.append(ticks, input);
    whenEl = el('span', 'when');
    const speed = segmented<ReplaySpeed>(
      'Replay speed',
      SPEEDS.map((s) => [`${s.toString()}×`, s] as [string, ReplaySpeed]),
      1,
      (s) => ui.setSpeed(s),
    );
    bar.append(play, step, track, whenEl, speed);
    root.appendChild(bar);
  }

  const ui = new BoardUI({
    tree: o.tree,
    layout,
    notes: o.notes,
    leadId: o.leadId,
    valOf: o.valOf,
    viewport,
    indexEl,
    crumbsEl,
    islandEl,
    notesEl,
    outBtn,
    maxPlayhead: hasReplay ? SETTLED : 0,
    ...(o.replayStart !== undefined ? { replayStart: o.replayStart } : {}),
    onUpdate: (p) => {
      playhead = p;
      for (const st of cells.values()) st.dirty = true;
      if (scrub !== undefined && whenEl !== undefined && o.replayStart !== undefined) {
        scrub.value = String(p);
        scrub.style.setProperty('--pct', `${((p / SETTLED) * 100).toString()}%`);
        whenEl.textContent = formatWhen(p, o.replayStart);
      }
    },
    onPlace: (rect, scr, frameId) => {
      curFrame = frameId;
      build(rect, scr, frameId);
    },
    onPlayState: (playing) => {
      playIcon?.setAttribute('d', playing ? PAUSE_PATH : PLAY_PATH);
      playBtn?.setAttribute('aria-label', playing ? 'Pause replay' : 'Play replay');
    },
  });
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => ui.refresh()).observe(viewport);
  }
  return ui;
}
