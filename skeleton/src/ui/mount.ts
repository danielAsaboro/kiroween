/**
 * mountBoard — the shared page shell for every Omens board.
 *
 * Builds the DOM the BoardUI expects (index, viewport, crumbs, Island, notes,
 * Out button, optional scrubber), draws one cell per laid-out node with
 * renderCell, and keeps cell text in step with the playhead.
 *
 * Both apps call this with their own seed tree and valOf. All numbers come
 * from valOf; nothing here reads board data. DOM is built with createElement
 * and textContent only.
 */
import { renderCell } from '../board/render.js';
import type { CellNode, Tier } from '../board/types.js';
import { BoardUI } from './board.js';
import { layoutTree } from './layout.js';
import { LOOK } from './look.js';
import { SETTLED } from './replay.js';
import { SHELL_CSS } from './shell-css.js';
import type { BoardNode, LayoutRect, NoteEntry } from './types.js';

export type ValOf = (
  id: string,
  playhead: number,
) => { gap: string; tells: string; market: string; lit: boolean };

export interface MountOptions {
  root: HTMLElement;
  /** Board title shown in the header. */
  title: string;
  tree: BoardNode;
  notes: NoteEntry[];
  leadId: string;
  valOf: ValOf;
  /** Show the replay scrubber (0..SETTLED). Without it the playhead stays at 0. */
  replay: boolean;
  /** Plain-text status line under the header (e.g. the ungraded notice). */
  banner?: string;
}

const TIER_BY_KIND: Record<BoardNode['kind'], Tier> = {
  page: 'tile',
  section: 'chip',
  question: 'card',
  source: 'chip',
  node: 'chip',
};

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className !== undefined) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

function injectStyles(): void {
  if (document.getElementById('omens-styles') !== null) return;
  const style = el('style');
  style.id = 'omens-styles';
  style.textContent = `${LOOK}\n${SHELL_CSS}`;
  document.head.appendChild(style);
}

function slotsFor(
  kind: BoardNode['kind'],
  v: ReturnType<ValOf>,
): { labels: [string, string, string]; values: [string, string, string] } {
  if (kind === 'question') {
    return { labels: ['Tells', 'Market', 'Gap'], values: [v.tells, v.market, v.gap] };
  }
  return { labels: ['Reading', 'Fire line', 'State'], values: [v.tells, v.market, v.gap] };
}

export function mountBoard(o: MountOptions): BoardUI {
  injectStyles();
  const { root } = o;
  while (root.firstChild) root.removeChild(root.firstChild);
  root.classList.add('omens-app');

  // ── Shell ────────────────────────────────────────────────────────────────
  const top = el('header', 'top');
  top.appendChild(el('h1', 'title', o.title));
  const islandEl = el('div', 'island');
  islandEl.setAttribute('role', 'status');
  islandEl.appendChild(el('span', 'island-in'));
  top.appendChild(islandEl);

  const nav = el('div', 'navbar');
  const outBtn = el('button', 'out', 'Out');
  outBtn.type = 'button';
  outBtn.hidden = true;
  const crumbsEl = el('nav', 'crumbs');
  crumbsEl.setAttribute('aria-label', 'Breadcrumb');
  nav.append(outBtn, crumbsEl);

  const indexEl = el('aside', 'index');
  indexEl.setAttribute('aria-label', 'Questions');
  const viewport = el('main', 'board');
  const notesEl = el('aside', 'notes');
  notesEl.setAttribute('aria-label', 'Notes');

  root.append(top);
  if (o.banner !== undefined) {
    const b = el('p', 'banner', o.banner);
    b.setAttribute('role', 'note');
    root.appendChild(b);
  }
  root.append(nav, indexEl, viewport, notesEl);

  // ── Cells ────────────────────────────────────────────────────────────────
  const layout = layoutTree(o.tree);
  const byId = new Map<string, BoardNode>();
  const namesPath = new Map<string, string[]>();
  (function index(n: BoardNode, path: string[]): void {
    byId.set(n.id, n);
    namesPath.set(n.id, path);
    for (const c of n.children ?? []) index(c, [...path, n.name]);
  })(o.tree, []);

  (function draw(rect: LayoutRect): void {
    const node = byId.get(rect.id);
    if (node !== undefined) {
      const v = o.valOf(node.id, 0);
      const s = slotsFor(node.kind, v);
      const cell: CellNode = {
        id: node.id,
        kind: node.kind,
        name: node.name,
        ancestorNames: namesPath.get(node.id) ?? [],
        weight: node.kind === 'source' || node.kind === 'node' ? 0 : 1,
        slots: {
          labelA: s.labels[0],
          valueA: s.values[0],
          labelB: s.labels[1],
          valueB: s.values[1],
          labelC: s.labels[2],
          valueC: s.values[2],
          lit: v.lit,
          sig: s.values.join('|'),
        },
        recordLine: '',
        focused: false,
      };
      const e = renderCell(cell, TIER_BY_KIND[node.kind], viewport);
      e.dataset['id'] = node.id;
    }
    for (const c of rect.children) draw(c);
  })(layout);

  function refreshCells(playhead: number): void {
    for (const cellEl of viewport.querySelectorAll<HTMLElement>('.cell[data-id]')) {
      const id = cellEl.dataset['id'];
      const node = id === undefined ? undefined : byId.get(id);
      if (id === undefined || node === undefined) continue;
      const v = o.valOf(id, playhead);
      const s = slotsFor(node.kind, v);
      cellEl.classList.toggle('cell--lit', v.lit);
      const vals = cellEl.querySelectorAll('.cell-slot-value');
      vals.forEach((n, i) => {
        n.textContent = s.values[i] ?? '';
      });
      const chip = cellEl.querySelector('.cell-chip-value');
      if (chip !== null) chip.textContent = s.values[2];
    }
  }

  // ── Scrubber ─────────────────────────────────────────────────────────────
  let scrub: HTMLInputElement | undefined;
  let scrubOut: HTMLOutputElement | undefined;
  if (o.replay) {
    const bar = el('footer', 'scrub');
    scrub = el('input');
    scrub.type = 'range';
    scrub.min = '0';
    scrub.max = String(SETTLED);
    scrub.value = '0';
    scrub.setAttribute('aria-label', 'Replay position');
    scrubOut = el('output');
    bar.append(scrub, scrubOut);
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
    maxPlayhead: o.replay ? SETTLED : 0,
    onUpdate: (p) => {
      refreshCells(p);
      if (scrub !== undefined && scrubOut !== undefined) {
        scrub.value = String(p);
        scrubOut.textContent = p >= SETTLED ? 'Settled' : `Hour ${p.toString()}`;
      }
    },
  });
  scrub?.addEventListener('input', () => {
    ui.setPlayhead(Number(scrub.value));
  });
  return ui;
}
