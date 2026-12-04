/**
 * Plain words for the jargon. One module holds every definition, so the dotted
 * underline on a board, the tooltip and the text of the tour all say the same
 * thing. A definition is one sentence and holds no figure: figures come from
 * the data, where the tour quotes them.
 */

import { MIN_UNUSUAL_USD, UNUSUAL_SHARE } from '../month/baseline.js';
import { fmtUsd } from '../month/lines.js';

export type TermId =
  | 'fresh-wallet'
  | 'fill'
  | 'toward'
  | 'anchor'
  | 'base-rate'
  | 'brier'
  | 'killed'
  | 'survives'
  | 'collecting'
  | 'ungraded'
  | 'unusual'
  | 'sd';

export interface Term {
  id: TermId;
  /** How the term is named in a list or a heading. */
  label: string;
  /** Finds the term in text (no `g` flag: the first match is what counts). */
  pattern: RegExp;
  /** One sentence. */
  definition: string;
}

export const TERMS: readonly Term[] = [
  {
    id: 'fresh-wallet',
    label: 'Fresh wallet',
    pattern: /\b(?:fresh|new)[- ]wallets?\b/i,
    definition: 'A wallet that had only just started using Polymarket when it made the fill.',
  },
  {
    id: 'fill',
    label: 'Fill',
    pattern: /\bfills?\b/i,
    definition: 'One matched order: shares bought or sold at a price.',
  },
  {
    id: 'toward',
    label: 'Toward YES or NO',
    pattern: /\btoward (?:YES|NO)\b/,
    definition:
      'Buying YES or selling NO both move money toward YES; buying NO or selling YES moves it toward NO.',
  },
  {
    id: 'anchor',
    label: 'Anchor',
    pattern: /\banchor\b/i,
    definition:
      'The moment the news is measured from: when GDELT first saw it, or an earlier jump in the price.',
  },
  {
    id: 'base-rate',
    label: 'Base rate',
    pattern: /\bbase[- ]rate\b/i,
    definition: 'How often the question ends YES when no omen has fired.',
  },
  {
    id: 'brier',
    label: 'Brier',
    pattern: /\bBrier\b/,
    definition: 'A score for forecasts: the average squared miss, so lower is better.',
  },
  {
    id: 'killed',
    label: 'Killed',
    pattern: /\bKilled\b/,
    definition:
      'Killed means it added nothing the market didn’t already know: it failed the kill rule fixed before grading, so it carries no weight.',
  },
  {
    id: 'survives',
    label: 'Survives',
    pattern: /\bSurvives\b/,
    definition: 'An omen that passed the kill rule and keeps a weight in the fused line.',
  },
  {
    id: 'collecting',
    label: 'Collecting',
    pattern: /\bCollecting\b/,
    definition: 'Still gathering readings or settled markets, so there is no grade yet.',
  },
  {
    id: 'sd',
    label: 'Standard deviation',
    pattern: /\bsd\b|\bstandard deviations?\b/i,
    definition: 'How far a reading sits from normal, counted in the usual size of a swing.',
  },
  {
    id: 'unusual',
    label: 'Unusual for this market',
    pattern: /\bUnusual for this market\b|\btoo small to call unusual\b/i,
    // Both conditions, from the constants the verdict uses.
    definition: `Unusual for this market means new-wallet money in the 72 hours before beat at least ${(UNUSUAL_SHARE * 100).toString()}% of the market's earlier 72-hour windows and came to at least ${fmtUsd(MIN_UNUSUAL_USD)}.`,
  },
  {
    id: 'ungraded',
    label: 'Ungraded',
    pattern: /\bUngraded\b/,
    definition: 'No score yet: there are too few settled markets to grade it.',
  },
];

const BY_ID = new Map(TERMS.map((t) => [t.id, t]));

/** The definition of a term, for a tooltip or a line of the tour. */
export function define(id: TermId): string {
  const t = BY_ID.get(id);
  if (t === undefined) throw new Error(`no glossary term "${id}"`);
  return t.definition;
}

export interface Hit {
  id: TermId;
  index: number;
  length: number;
}

/** The earliest term in `text` that is not in `skip`, or null. */
export function findTerm(text: string, skip: ReadonlySet<string> = new Set()): Hit | null {
  let best: Hit | null = null;
  for (const t of TERMS) {
    if (skip.has(t.id)) continue;
    const m = t.pattern.exec(text);
    if (m !== null && (best === null || m.index < best.index)) {
      best = { id: t.id, index: m.index, length: m[0].length };
    }
  }
  return best;
}

/** The scopes in which a term is underlined the first time it appears. */
export const DEFAULT_SCOPES =
  '.cell, .card, .sc, .kpis, .evx-dlg, .month-market, .month-notable, .month-record, .month-summary, .month-explain-row, .cell-record';

/** Where a term is never wrapped: a button's label, a form control, a diagram, our own pieces. */
const SKIP_PARENT =
  'button, a, input, textarea, select, svg, script, style, .gl, .gl-pop, [data-no-gl]';

/**
 * Underline the first appearance of each term inside `scope`: a term that is
 * already underlined in the scope is not underlined again. Returns how many
 * terms were wrapped.
 */
export function annotate(scope: Element): number {
  const doc = scope.ownerDocument;
  const seen = new Set<string>();
  for (const g of Array.from(scope.querySelectorAll('.gl'))) {
    const id = g.getAttribute('data-term');
    if (id !== null) seen.add(id);
  }
  if (seen.size === TERMS.length) return 0;
  const nodes: Text[] = [];
  const walker = doc.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n !== null; n = walker.nextNode()) {
    const parent = n.parentElement;
    if (parent === null || parent.closest(SKIP_PARENT) !== null) continue;
    nodes.push(n as Text);
  }
  let wrapped = 0;
  for (const first of nodes) {
    let node: Text | null = first;
    while (node !== null) {
      const hit = findTerm(node.data, seen);
      if (hit === null) break;
      const word = node.splitText(hit.index);
      const rest = word.splitText(hit.length);
      const span = doc.createElement('span');
      span.className = 'gl';
      span.tabIndex = 0;
      span.setAttribute('data-term', hit.id);
      word.parentNode?.replaceChild(span, word);
      span.appendChild(word);
      seen.add(hit.id);
      wrapped++;
      node = rest;
    }
    if (seen.size === TERMS.length) break;
  }
  return wrapped;
}

/**
 * Keep the terms in `root` underlined, however often the board repaints, and
 * show a definition when one is hovered, focused or tapped. Returns a function
 * that stops it.
 */
export function glossary(root: HTMLElement, scopes: string = DEFAULT_SCOPES): () => void {
  const doc = root.ownerDocument;
  const win = doc.defaultView as Window;
  const pop = doc.createElement('div');
  pop.className = 'gl-pop';
  pop.id = `gl-pop-${Math.random().toString(36).slice(2, 7)}`;
  pop.setAttribute('role', 'tooltip');
  pop.hidden = true;
  doc.body.appendChild(pop);
  let current: HTMLElement | null = null;

  const pass = (): void => {
    for (const s of Array.from(root.querySelectorAll(scopes))) annotate(s);
  };
  let queued = 0;
  const observer = new MutationObserver(() => {
    if (queued !== 0) return;
    queued = win.requestAnimationFrame(() => {
      queued = 0;
      // Our own wrapping must not wake the observer again.
      observer.disconnect();
      pass();
      observer.observe(root, { childList: true, subtree: true, characterData: true });
    });
  });
  pass();
  observer.observe(root, { childList: true, subtree: true, characterData: true });

  const hide = (): void => {
    pop.hidden = true;
    current?.removeAttribute('aria-describedby');
    current = null;
  };
  const show = (g: HTMLElement): void => {
    const id = g.getAttribute('data-term') as TermId | null;
    if (id === null) return;
    if (current !== null && current !== g) current.removeAttribute('aria-describedby');
    current = g;
    pop.textContent = define(id);
    pop.hidden = false;
    g.setAttribute('aria-describedby', pop.id);
    const r = g.getBoundingClientRect();
    const w = Math.min(280, win.innerWidth - 16);
    pop.style.width = `${w.toString()}px`;
    const left = Math.max(8, Math.min(r.left, win.innerWidth - w - 8));
    pop.style.left = `${left.toString()}px`;
    const below = r.bottom + 6;
    const h = pop.offsetHeight;
    pop.style.top = `${(below + h > win.innerHeight - 8 && r.top - h - 6 > 8 ? r.top - h - 6 : below).toString()}px`;
  };
  const termOf = (e: Event): HTMLElement | null =>
    e.target instanceof Element ? (e.target.closest('.gl') as HTMLElement | null) : null;

  const onOver = (e: Event): void => {
    const g = termOf(e);
    if (g !== null) show(g);
  };
  const onOut = (e: Event): void => {
    if (termOf(e) !== null) hide();
  };
  const onClick = (e: Event): void => {
    const g = termOf(e);
    if (g === null) return;
    // A tap toggles: a second tap on the same term closes it.
    if (current === g && !pop.hidden) hide();
    else show(g);
  };
  const onDocClick = (e: Event): void => {
    if (!(e.target instanceof Element) || e.target.closest('.gl, .gl-pop') === null) hide();
  };
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && !pop.hidden) hide();
    else if ((e.key === 'Enter' || e.key === ' ') && termOf(e) !== null) {
      e.preventDefault();
      onClick(e);
    }
  };
  root.addEventListener('mouseover', onOver);
  root.addEventListener('mouseout', onOut);
  root.addEventListener('focusin', onOver);
  root.addEventListener('focusout', onOut);
  root.addEventListener('click', onClick);
  root.addEventListener('keydown', onKey);
  doc.addEventListener('click', onDocClick);

  return () => {
    observer.disconnect();
    if (queued !== 0) win.cancelAnimationFrame(queued);
    root.removeEventListener('mouseover', onOver);
    root.removeEventListener('mouseout', onOut);
    root.removeEventListener('focusin', onOver);
    root.removeEventListener('focusout', onOut);
    root.removeEventListener('click', onClick);
    root.removeEventListener('keydown', onKey);
    doc.removeEventListener('click', onDocClick);
    pop.remove();
  };
}
