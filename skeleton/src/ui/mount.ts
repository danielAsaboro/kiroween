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
import type { CellNode, Delta } from '../board/types.js';
import type { BoardData, TellCard } from '../grader/types.js';
import type { ForwardSource } from '../nostr/forward.js';
import { BoardUI } from './board.js';
import { createDesk } from './desk.js';
import { segmented } from './seg.js';
import type { Segmented } from './seg.js';
import type { ScreenRect } from './camera.js';
import { layoutTree } from './layout.js';
import { createEvidence } from './evidence-ui.js';
import type { EvidenceApi } from './evidence-ui.js';
import { hauntNode } from './haunt.js';
import { callLink, callPrompt, readStoredCall, storeCall } from './call.js';
import type { Call, StoredCall } from './call.js';
import { parseHash } from '../evidence/share.js';
import { keeperLine } from './keeper.js';
import { COLORS, LOOK } from './look.js';
import { DEFAULT_PLAYHEAD, LASTH, SETTLED } from './replay.js';
import type { ReplaySpeed } from './replay.js';
import { SHELL_CSS } from './shell-css.js';
import type { BoardNode, LayoutRect, NoteEntry, NoteKind } from './types.js';
import { formatWhen } from './when.js';

export type ValOf = (
  id: string,
  playhead: number,
) => { gap: string; tells: string; short?: string; market: string; lit: boolean };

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
  /** Replay position the board opens at. Defaults to the settle on a board with a replay. */
  initialPlayhead?: number;
  /** Ask the visitor to call the lead question before the replay (first visit in a session only). */
  call?: { ask: string };
  /** Plain-text status line above the board (e.g. the ungraded notice). */
  banner?: string;
  /** Numeric history for a node's strip chart. Nodes without one get an empty strip. */
  seriesOf?: (id: string) => StripSeries | undefined;
  /** Record line shown on a full-tier cell. */
  recordOf?: (id: string) => string;
  /** Parsed board-data.json. Absent on a board with no graded data; the desk then shows state only. */
  data?: BoardData;
  /** Six-hour change shown beside a cell's Tells (a) and Market (b) values. */
  deltaOf?: (id: string, playhead: number) => { a?: Delta; b?: Delta };
  /** Flash signature: changes only on a real move. Without it, a cell never flashes. */
  sigOf?: (id: string, playhead: number) => string;
  /** Node the Moving list flies to for the wallet reading. */
  walletsId?: string;
  /** Node the Moving list flies to for the tankers reading. */
  tankersId?: string;
  /** One plain line on the scorecard of a board with no scored markets. */
  ungradedNote?: string;
  /** Tell cards from fixtures/omens/cards (written by `pnpm grade`), shown on the scorecard. */
  cards?: TellCard[];
  /** What a source cell is and what is taken from it, for a node id, in one plain line. */
  sourceOf?: (id: string) => string | null;
  /** A graded tell's counts for a node id, shown as buttons when the cell has room. */
  countsOf?: (
    id: string,
  ) => { tell: string; hits: number; falseAlarms: number; misses: number } | null;
  /** One centred line for a question that has nothing to show yet: what it is waiting for. */
  waitingOf?: (id: string) => string | null;
  /** A Killed tell's epitaph for a node id, or null. Shown on the cell when it has room. */
  epitaphOf?: (id: string) => string | null;
  /** The forward test feed for the Forward tab. */
  forward?: ForwardSource;
  /** Clock in ms for the Forward tab. Defaults to Date.now. */
  now?: () => number;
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
    c.setAttribute('fill', fill ? COLORS.pumpkin : 'none');
    if (!fill) {
      c.setAttribute('stroke', COLORS.pumpkin);
      c.setAttribute('stroke-width', '1.5');
    }
    logo.appendChild(c);
  }
  brand.append(logo, el('span', undefined, o.title));
  const indexEl = el('nav', 'tree');

  // ── Top bar ──────────────────────────────────────────────────────────────
  const top = el('div', 'top');
  const crumbsEl = el('nav', 'crumbs');
  crumbsEl.setAttribute('aria-label', 'Path');
  const islandEl = el('button', 'island');
  islandEl.type = 'button';
  islandEl.appendChild(el('span', 'island-in'));
  const tctl = el('div', 'tctl');
  const goBtn = el('button', 'btn', 'Go to ');
  goBtn.type = 'button';
  goBtn.appendChild(el('kbd', undefined, '⌘K'));
  const outBtn = el('button', 'btn', 'Out ');
  outBtn.type = 'button';
  outBtn.hidden = true;
  outBtn.appendChild(el('kbd', undefined, 'Esc'));
  let win = 33;
  const winSeg = segmented('Strip window', WINDOWS, win, (h) => {
    win = h;
    ui.setStripWindow(h);
  });
  tctl.append(goBtn, winSeg.el, outBtn);
  top.append(crumbsEl, tctl);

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
  const feedSeg = segmented('Notes feed', FEEDS, 'all' as NoteKind, (k) => ui.setNoteKind(k));
  mbar.appendChild(feedSeg.el);
  const notesEl = el('div', 'notes');

  // ── Cells ────────────────────────────────────────────────────────────────
  // A narrow screen lays the board out tall, so the lead question has the width.
  const narrow = typeof matchMedia === 'function' && matchMedia('(max-width: 900px)').matches;
  const layout = layoutTree(o.tree, narrow ? { w: 1000, h: 2100 } : undefined);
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
  // The Keeper speaks in the lead cell while the replay runs, and holds its last word at the settle.
  let playing = false;
  let keeperOn = false;
  // What the visitor called, if they did. It is kept for the session only.
  let call: Call | undefined;
  let callCard: HTMLElement | undefined;
  const store = ((): Storage | undefined => {
    try {
      return typeof sessionStorage === 'undefined' ? undefined : sessionStorage;
    } catch {
      return undefined;
    }
  })();
  const keeperCaption = (): string | null =>
    o.data !== undefined && (playing || (keeperOn && playhead >= SETTLED))
      ? keeperLine({ data: o.data, playhead, ...(call !== undefined ? { call } : {}) })
      : null;
  /** The link under the Keeper's answer, once there is an answer to give. */
  const keeperLinkText = (): string | null =>
    o.data !== undefined && call !== undefined && keeperOn && playhead >= SETTLED
      ? callLink(o.data)
      : null;
  // The card asks only on a first visit that opens at the start: not from a link, a time or a repeat.
  const prompt =
    o.call !== undefined && o.data !== undefined && hasReplay && o.initialPlayhead === undefined
      ? callPrompt(o.data, o.call.ask)
      : null;
  const askCall =
    prompt !== null &&
    o.data !== undefined &&
    readStoredCall(store) === null &&
    parseHash(location.hash, o.data) === null;
  const measure = makeMeasure();
  const cells = new Map<string, CellState>();

  function contentOf(n: BoardNode): { node: CellNode; fit: FitContent } {
    const v = o.valOf(leadOf(n).id, playhead);
    const questionLike = n.kind === 'question' || n.kind === 'section' || n.kind === 'page';
    const labels: [string, string, string] = questionLike
      ? ['With the omens', 'Market', 'Difference']
      : ['Reading', 'Fire line', 'State'];
    const tips: [string, string, string] = questionLike
      ? [
          'The forecast when the omens are added to the market price.',
          'What the market says the chance is.',
          'With the omens minus the market, in percentage points.',
        ]
      : [
          `The latest reading: ${v.tells}.`,
          `The omen fires at ${v.market}.`,
          'The omen’s verdict on the settled markets.',
        ];
    // The lead question's chart has two lines and a band: say which is which.
    const hasLegend = n.id === o.leadId && o.seriesOf?.(n.id) !== undefined;
    const src = o.sourceOf?.(n.id) ?? null;
    // A source cell says what it is, instead of repeating its tell's verdict.
    const rec = src ?? o.recordOf?.(n.id) ?? '';
    const keeper = n.id === o.leadId ? keeperCaption() : null;
    const epi = o.epitaphOf?.(n.id) ?? null;
    const cnt = o.countsOf?.(n.id) ?? null;
    const wait = o.waitingOf?.(n.id) ?? null;
    const lead = leadOf(n).id;
    const d = o.deltaOf?.(lead, playhead) ?? {};
    const sig = o.sigOf !== undefined ? o.sigOf(lead, playhead) : '';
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
        ...(v.short !== undefined ? { valueAShort: v.short } : {}),
        ...(d.a !== undefined ? { deltaA: d.a } : {}),
        labelB: labels[1],
        valueB: v.market,
        ...(d.b !== undefined ? { deltaB: d.b } : {}),
        labelC: labels[2],
        valueC: v.gap,
        lit: v.lit,
        tips,
        sig,
      },
      recordLine: rec,
      ...(src !== null ? { sourceLine: src } : {}),
      ...(hasLegend ? { legend: true } : {}),
      ...(keeper !== null ? { keeper } : {}),
      ...(keeper !== null && keeperLinkText() !== null
        ? { keeperLink: keeperLinkText() as string }
        : {}),
      ...(n.id === o.leadId ? { omen: true } : {}),
      ...(epi !== null ? { epitaph: epi } : {}),
      ...(cnt !== null ? { counts: cnt } : {}),
      ...(wait !== null ? { waiting: wait } : {}),
      focused: false,
    };
    return {
      node,
      fit: {
        serif: questionLike,
        headline: n.headline ?? n.name,
        name: n.name,
        primary: questionLike ? v.market : (v.short ?? v.tells),
        primaryDelta: (questionLike ? d.b : d.a)?.display ?? '',
        deltaA: d.a?.display ?? '',
        deltaB: d.b?.display ?? '',
        a: v.tells,
        b: v.market,
        c: v.gap,
        labels,
        ...(hasLegend ? { legend: true } : {}),
        ...(src !== null ? { sourceLine: src } : {}),
        rec: keeper ?? rec,
        ...(keeper !== null ? { keeperLine: true } : {}),
        ...(keeper !== null && keeperLinkText() !== null ? { keeperLink: true } : {}),
        ...(epi !== null ? { epitaph: epi } : {}),
        ...(cnt !== null
          ? {
              counts: `${cnt.hits.toString()} hits · ${cnt.falseAlarms.toString()} false alarms · ${cnt.misses.toString()} misses`,
            }
          : {}),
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
    const key = `${choice.tier}|${choice.chipMode ?? ''}|${choice.lg ? 'lg' : ''}|${choice.rec === false ? 'norec' : ''}|${choice.epi === true ? 'epi' : ''}|${choice.cnt === true ? 'cnt' : ''}`;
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
        record: choice.rec !== false,
        epitaph: choice.epi === true,
        counts: choice.cnt === true,
      });
      fresh.style.cssText = cur.style.cssText;
      fresh.hidden = cur.hidden;
      fresh.dataset['id'] = rect.id;
      fresh.dataset['depth'] = String(rect.depth);
      if (choice.tier !== 'tile' && choice.tier !== 'dot') {
        fresh.tabIndex = 0;
        // A cell that holds buttons of its own is a group, not a button.
        fresh.setAttribute('role', fresh.querySelector('.ev-btn') === null ? 'button' : 'group');
      }
      if (
        node.slots.sig !== '' &&
        st.sig !== '' &&
        shouldFlash(st.sig, node.slots.sig) &&
        st.sigP !== playhead &&
        !reduced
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

  // ── Evidence: the drawer of cases and the case file ─────────────────────
  const evidence: EvidenceApi | undefined =
    o.data === undefined
      ? undefined
      : createEvidence({
          data: o.data,
          host: root,
          focusTell: (tell) => {
            const card = root.querySelector<HTMLElement>(`.card[data-tell="${CSS.escape(tell)}"]`);
            if (card === null) return null;
            card.tabIndex = -1;
            card.classList.add('card--focus');
            card.scrollIntoView?.({ block: 'nearest' });
            return card;
          },
        });
  // A count button on a cell opens its cases and does not zoom the cell.
  viewport.addEventListener(
    'click',
    (e) => {
      const b = (e.target as Element).closest<HTMLElement>('.ev-btn');
      const tell = b?.dataset['tell'];
      const kind = b?.dataset['kind'];
      if (b === null || tell === undefined || kind === undefined) return;
      e.stopPropagation();
      evidence?.openDrawer(tell, kind as 'hit' | 'falseAlarm' | 'miss', b);
    },
    true,
  );

  // ── Desk ─────────────────────────────────────────────────────────────────
  let speedSeg: Segmented<ReplaySpeed> | undefined;
  let ready = false;
  const desk = createDesk({
    data: o.data,
    ...(evidence !== undefined ? { evidence } : {}),
    tree: o.tree,
    leadId: o.leadId,
    notes: o.notes,
    valOf: o.valOf,
    replayStart: o.replayStart,
    walletsId: o.walletsId ?? o.leadId,
    ...(o.tankersId !== undefined ? { tankersId: o.tankersId } : {}),
    ...(o.ungradedNote !== undefined ? { ungradedNote: o.ungradedNote } : {}),
    ...(o.cards !== undefined ? { cards: o.cards } : {}),
    ...(o.forward !== undefined ? { forward: o.forward } : {}),
    ...(o.now !== undefined ? { now: o.now } : {}),
    getPlayhead: () => playhead,
    getFrame: () => curFrame,
    getWindow: () => win,
    flyTo: (id) => ui.flyTo(id),
    seek: (p) => {
      ui.pause();
      ui.setPlayhead(p);
    },
    setWindow: (h) => winSeg.select(h),
    setFeed: (k) => feedSeg.select(k),
    setSpeed: (s) => speedSeg?.select(s),
    togglePlay: () => ui.play(),
    isPlaying: () => ui.isPlaying(),
    dom: () => ({
      noteHours: [...notesEl.querySelectorAll<HTMLElement>('.note')].map((b) =>
        Number(b.dataset['noteP']),
      ),
      zeroWeightDimmed: [...viewport.querySelectorAll<HTMLElement>('.cell[data-kind="source"]')]
        .filter((c) => !c.hidden)
        .map((c) => c.classList.contains('cell--dim') || c.classList.contains('cell--focused')),
    }),
    texts: () => [
      ...(o.banner !== undefined ? [o.banner] : []),
      ...[...byId.keys()].map((id) => o.recordOf?.(id) ?? ''),
    ],
  });
  goBtn.addEventListener('click', () => desk.openPalette());

  const tickEl = el('header', 'tick');
  tickEl.append(brand, islandEl, desk.ticker);
  const web = el('div', 'cobweb');
  web.setAttribute('aria-hidden', 'true');
  web.appendChild(hauntNode('cobweb'));
  index.append(web, indexEl, desk.moving, desk.asserts);
  margin.append(mbar, notesEl, desk.score);
  root.append(tickEl, index, top);
  if (o.banner !== undefined) {
    const b = el('p', 'banner', o.banner);
    b.setAttribute('role', 'note');
    root.appendChild(b);
  }
  // The evidence strip (Event, Wire, Record, Forward) reads the replay. A board with
  // no replay has none, and its board takes the height.
  root.classList.toggle('omens-app--noreplay', !hasReplay);
  if (hasReplay) root.append(board, desk.chart, margin, desk.foot, desk.palette);
  else root.append(board, margin, desk.foot, desk.palette);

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
    speedSeg = segmented<ReplaySpeed>(
      'Replay speed',
      SPEEDS.map((s) => [`${s.toString()}×`, s] as [string, ReplaySpeed]),
      1,
      (s) => ui.setSpeed(s),
    );
    bar.append(play, step, track, whenEl, speedSeg.el);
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
    initialPlayhead: hasReplay ? (askCall ? 0 : (o.initialPlayhead ?? DEFAULT_PLAYHEAD)) : 0,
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
    onPainted: () => {
      if (ready) desk.update();
      if (callCard !== undefined) placeCall();
    },
    onPlayState: (isPlaying) => {
      playing = isPlaying;
      if (isPlaying) keeperOn = true;
      if (ready) {
        for (const st of cells.values()) st.dirty = true;
        ui.refresh();
      }
      playIcon?.setAttribute('d', isPlaying ? PAUSE_PATH : PLAY_PATH);
      playBtn?.setAttribute('aria-label', isPlaying ? 'Pause replay' : 'Play replay');
    },
  });
  ready = true;
  desk.update();
  evidence?.applyHash();

  // ── The call: asked once per session, before the replay ────────────────
  if (askCall && prompt !== null) {
    const card = el('div', 'call');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', 'Make your call');
    const ghost = el('span', 'call-ghost');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.appendChild(hauntNode('ghost'));
    const text = el('p', 'call-text', prompt);
    const actions = el('div', 'call-actions');
    const choose = (v: StoredCall): void => {
      storeCall(store, v);
      call = v === 'skip' ? undefined : v;
      card.remove();
      callCard = undefined;
      ui.play();
    };
    const yes = el('button', 'call-btn call-btn--yes', "Yes, it's coming");
    yes.type = 'button';
    yes.addEventListener('click', () => choose('yes'));
    const no = el('button', 'call-btn', "No, it's routine");
    no.type = 'button';
    no.addEventListener('click', () => choose('no'));
    const skip = el('button', 'call-skip', 'Skip');
    skip.type = 'button';
    skip.addEventListener('click', () => choose('skip'));
    actions.append(yes, no, skip);
    card.append(ghost, text, actions);
    card.addEventListener('keydown', (e) => {
      // Esc counts as Skip; the board's shortcuts stay out of the card.
      e.stopPropagation();
      if (e.key === 'Escape') {
        e.preventDefault();
        choose('skip');
      }
    });
    viewport.appendChild(card);
    callCard = card;
    placeCall();
    yes.focus();
  }

  /** Sit over the lead cell's chart; on a small screen, the whole width of the board. */
  function placeCall(): void {
    if (callCard === undefined) return;
    const lead = viewport.querySelector<HTMLElement>(`.cell[data-id="${CSS.escape(o.leadId)}"]`);
    const strip = lead?.querySelector<HTMLElement>('.cell-strip');
    const vp = viewport.getBoundingClientRect();
    const maxW = Math.max(240, Math.min(560, viewport.clientWidth - 16));
    let left = 8;
    let top = 56;
    let width = maxW;
    if (lead !== null && lead !== undefined) {
      const lr = lead.getBoundingClientRect();
      const sr = strip?.getBoundingClientRect();
      left = (sr?.width ?? 0) > 0 ? (sr as DOMRect).left - vp.left : lr.left - vp.left + 16;
      top =
        (sr?.height ?? 0) > 0
          ? (sr as DOMRect).top - vp.top - 6
          : lr.top - vp.top + lr.height * 0.28;
      width = Math.min(maxW, Math.max(240, (sr?.width ?? lr.width) || maxW));
    }
    left = Math.max(8, Math.min(left, viewport.clientWidth - width - 8));
    callCard.style.left = `${left.toFixed(0)}px`;
    callCard.style.top = `${Math.max(8, top).toFixed(0)}px`;
    callCard.style.width = `${width.toFixed(0)}px`;
  }
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => ui.refresh()).observe(viewport);
  }
  return ui;
}
