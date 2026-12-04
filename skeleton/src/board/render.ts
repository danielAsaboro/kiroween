import { addArt, addGhost, addOmen, ghostOf } from './ghost.js';
import { hauntNode } from '../ui/haunt.js';
import type { CellNode, RenderOptions, Tier } from './types.js';

function span(className: string, text: string): HTMLSpanElement {
  const e = document.createElement('span');
  e.className = className;
  e.textContent = text;
  return e;
}

const COUNT_WORDS: Array<['hit' | 'falseAlarm' | 'miss', string]> = [
  ['hit', 'hits'],
  ['falseAlarm', 'false alarms'],
  ['miss', 'misses'],
];

/** "16 hits · 18 false alarms · 82 misses", each count a button that opens its cases. */
function countsEl(c: NonNullable<CellNode['counts']>, name: string): HTMLElement {
  const row = document.createElement('div');
  row.className = 'cell-counts';
  const n = { hit: c.hits, falseAlarm: c.falseAlarms, miss: c.misses };
  COUNT_WORDS.forEach(([kind, word], i) => {
    if (i > 0) {
      const dot = document.createElement('span');
      dot.className = 'ev-dot';
      dot.setAttribute('aria-hidden', 'true');
      dot.textContent = '·';
      row.appendChild(dot);
    }
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ev-btn';
    b.dataset['tell'] = c.tell;
    b.dataset['kind'] = kind;
    b.textContent = `${n[kind].toString()} ${word}`;
    b.setAttribute('aria-label', `Show the ${n[kind].toString()} ${word} for ${name}`);
    row.appendChild(b);
  });
  return row;
}

/** The chart key: the market line, the line with the tells, and what the shading is. */
function legendEl(): HTMLElement {
  const row = document.createElement('div');
  row.className = 'cell-legend';
  for (const [cls, text] of [
    ['lg lg--market', 'Market'],
    ['lg lg--tells', 'With the tells'],
    ['lg lg--band', 'shaded: the difference'],
  ] as const) {
    const s = document.createElement('span');
    s.className = cls;
    s.textContent = text;
    row.appendChild(s);
  }
  return row;
}

function keeperEl(text: string, link?: string, tell = 'tankers'): HTMLElement {
  const p = document.createElement('p');
  p.className = 'cell-keeper';
  const ghost = hauntNode('ghost');
  ghost.setAttribute('aria-hidden', 'true');
  const t = document.createElement('span');
  t.textContent = text;
  p.append(ghost, t);
  if (link === undefined) return p;
  // The caption and, below it, a link to the cases it points to.
  const wrap = document.createElement('div');
  wrap.className = 'cell-keeper-wrap';
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'ev-btn cell-keeper-link';
  b.dataset['tell'] = tell;
  b.dataset['kind'] = 'falseAlarm';
  b.textContent = link;
  wrap.append(p, b);
  return wrap;
}

function waitingEl(text: string): HTMLElement {
  const w = document.createElement('p');
  w.className = 'cell-waiting';
  w.textContent = text;
  return w;
}

function epitaphEl(text: string): HTMLElement {
  const p = document.createElement('p');
  p.className = 'cell-epitaph';
  p.textContent = text;
  return p;
}

/**
 * Build a single board cell for `node` at `tier` and append it to `container`.
 *
 * Rules:
 * - All DOM built with createElement + textContent; no innerHTML.
 * - Numbers must arrive pre-populated in `node.slots`; this function
 *   never calls loadBoardData.
 * - Tier anatomy: full = title, three slots, strip, record; card = title,
 *   strip, one value and the state; chip = name and state; dot; tile.
 * - Returns the appended HTMLElement.
 */
export function renderCell(
  node: CellNode,
  tier: Tier,
  container: Element,
  opts?: RenderOptions,
): HTMLElement {
  const cell = document.createElement('div');
  cell.className = 'cell';
  cell.dataset['tier'] = tier;
  cell.dataset['kind'] = node.kind;
  cell.setAttribute('aria-label', node.name);

  // Ghost treatment: the state word of a killed or ungraded cell.
  const ghost = ghostOf(node.slots.valueC);
  if (ghost !== undefined && node.kind !== 'page') cell.classList.add(`cell--${ghost}`);
  const withGhost = (el: HTMLElement): HTMLElement => {
    if (ghost !== undefined && node.kind !== 'page') addGhost(el, ghost);
    return el;
  };

  // The shape behind the state word, and the lead question's raven.
  const artIn = (tier2: string): void => {
    if (node.kind === 'page' || node.kind === 'section') return;
    // A chip too short to hold a shape above its text has none.
    if (tier2 === 'chip' && (opts?.screenH ?? 0) < 90) return;
    addArt(cell, node.slots.valueC, tier2);
  };

  // Modifier classes — always set regardless of tier
  if (node.slots.lit) cell.classList.add('cell--lit');
  if (node.weight === 0 && !node.focused) cell.classList.add('cell--dim');
  if (node.focused) cell.classList.add('cell--focused');
  if (opts?.lg === true && tier === 'full') cell.classList.add('cell--lg');

  if (tier === 'tile') {
    container.appendChild(cell);
    return cell;
  }

  if (tier === 'dot') {
    const dot = document.createElement('span');
    dot.className = 'cell-dot';
    cell.appendChild(dot);
    container.appendChild(cell);
    return cell;
  }

  // tier is now narrowed to 'full' | 'card' | 'chip'
  const hd = document.createElement('div');
  hd.className = `cell-hd cell-hd--${tier}`;
  if (opts !== undefined && opts.headerH > 0) hd.style.height = `${opts.headerH.toFixed(1)}px`;
  const serif = node.kind === 'question' || node.kind === 'section' || node.kind === 'page';

  artIn(tier);
  if (node.omen === true) addOmen(cell);

  if (tier === 'chip') {
    const mode = opts?.chipMode ?? 'row';
    const row = document.createElement('div');
    row.className = `cell-chip-row cell-chip-row--${mode}`;
    row.appendChild(span('cell-chip-name', node.name));
    if (mode !== 'name') row.appendChild(withGhost(span('cell-chip-value', node.slots.valueC)));
    hd.appendChild(row);
    cell.appendChild(hd);
    container.appendChild(cell);
    return cell;
  }

  // Headline — omitted for page kind (front page has no header of its own)
  if (node.kind !== 'page') {
    const title = document.createElement('div');
    title.className = `cell-title ${serif ? 'cell-title--q' : 'cell-title--nm'}`;
    title.textContent = node.headline ?? node.name;
    hd.appendChild(title);
  }

  const slotsEl = document.createElement('div');
  slotsEl.className = 'cell-slots';

  if (tier === 'card') {
    // Card: one primary value and the state, under the strip.
    slotsEl.classList.add('cell-slots--card');
    const primary = serif ? node.slots.valueB : (node.slots.valueAShort ?? node.slots.valueA);
    const state = node.slots.valueC;
    const p = span('cell-slot-primary', '');
    if (!serif) p.title = `${node.slots.valueA}. ${node.slots.tips?.[1] ?? ''}`.trim();
    p.appendChild(span('cell-slot-value', primary));
    const pd = serif ? node.slots.deltaB : node.slots.deltaA;
    if (pd !== undefined && pd.direction !== 0) {
      p.appendChild(
        span('cell-slot-delta' + (pd.direction > 0 ? ' cell-slot-delta--up' : ''), pd.display),
      );
    }
    const s = span('cell-slot-value cell-slot-value--state', state);
    if (node.slots.lit) s.classList.add('cell-slot--lit');
    withGhost(s);
    slotsEl.append(p, s);

    if (node.sourceLine !== undefined && node.kind === 'node') {
      // A source cell says what it is where the strip would go.
      const line = document.createElement('p');
      line.className = 'cell-source';
      line.textContent = node.sourceLine;
      hd.append(line, slotsEl);
      cell.title = node.sourceLine;
    } else {
      const strip = document.createElement('div');
      strip.className = 'cell-strip';
      strip.appendChild(document.createElement('canvas'));
      hd.append(strip, slotsEl);
    }
    if (node.waiting !== undefined) hd.appendChild(waitingEl(node.waiting));
    if (node.counts !== undefined && opts?.counts === true)
      hd.appendChild(countsEl(node.counts, node.name));
    if (node.epitaph !== undefined && opts?.epitaph === true)
      hd.appendChild(epitaphEl(node.epitaph));
    cell.appendChild(hd);
    container.appendChild(cell);
    return cell;
  }

  // Full: three labelled slots, strip, record line.
  const defs = [
    { label: node.slots.labelA, value: node.slots.valueA, delta: node.slots.deltaA, lit: false },
    { label: node.slots.labelB, value: node.slots.valueB, delta: node.slots.deltaB, lit: false },
    { label: node.slots.labelC, value: node.slots.valueC, delta: undefined, lit: node.slots.lit },
  ];
  defs.forEach((s, i) => {
    const slot = document.createElement('span');
    slot.className = 'cell-slot';
    const tip = node.slots.tips?.[i];
    if (tip !== undefined) slot.title = tip;
    if (s.lit) slot.classList.add('cell-slot--lit');
    slot.appendChild(span('cell-slot-label', s.label));
    const val = span('cell-slot-value', s.value);
    if (s.label === node.slots.labelC) withGhost(val);
    slot.appendChild(val);
    if (s.delta !== undefined && s.delta.direction !== 0) {
      slot.appendChild(
        span(
          'cell-slot-delta' + (s.delta.direction > 0 ? ' cell-slot-delta--up' : ''),
          s.delta.display,
        ),
      );
    }
    slotsEl.appendChild(slot);
  });
  hd.appendChild(slotsEl);

  if (node.legend === true) hd.appendChild(legendEl());
  const strip = document.createElement('div');
  strip.className = 'cell-strip';
  strip.appendChild(document.createElement('canvas'));
  hd.appendChild(strip);
  if (node.waiting !== undefined) hd.appendChild(waitingEl(node.waiting));

  if (node.counts !== undefined && opts?.counts === true)
    hd.appendChild(countsEl(node.counts, node.name));
  if (node.epitaph !== undefined && opts?.epitaph === true) hd.appendChild(epitaphEl(node.epitaph));
  if (node.keeper !== undefined && opts?.record !== false) {
    hd.appendChild(keeperEl(node.keeper, node.keeperLink, node.counts?.tell ?? 'tankers'));
  } else if (node.recordLine !== '' && opts?.record !== false) {
    const rec = document.createElement('p');
    rec.className = 'cell-record';
    rec.textContent = node.recordLine;
    hd.appendChild(rec);
  }

  cell.appendChild(hd);
  container.appendChild(cell);
  return cell;
}
