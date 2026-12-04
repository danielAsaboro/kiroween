/**
 * The evidence dialogs: a drawer of the rows behind a tell's count, and the
 * case file for one market. Both are modal dialogs: they trap focus, close on
 * Esc and on their close button, and give focus back to where they were opened
 * from. The URL hash records what is open (#tell=tankers, #market=508671), so a
 * link reopens it. Text is set with textContent; nothing here uses innerHTML.
 */
import {
  KINDS,
  KIND_WORD,
  caseFile,
  evidenceCounts,
  evidenceRows,
  firingLines,
  formatLine,
  formatReading,
  readingIsShared,
  tellName,
  weekCounts,
  weekGroups,
} from '../evidence/evidence.js';
import type { CaseFile, Closer, EvidenceRow, Kind, WeekGroup } from '../evidence/evidence.js';
import { leadStory } from '../evidence/lead.js';
import type { LeadStory } from '../evidence/lead.js';
import { hashFor, parseHash, shareText } from '../evidence/share.js';
import type { BoardData } from '../grader/types.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** How the drawer lists its rows: one per market, or one per week. */
export type DrawerView = 'market' | 'week';

export interface EvidenceApi {
  /** Open the rows behind one count of a tell. */
  openDrawer(tell: string, kind: Kind, opener?: HTMLElement | null, view?: DrawerView): void;
  /** Open "Who moves first?": the lead-lag evidence for a tell. */
  openLead(tell: string, opener?: HTMLElement | null): void;
  /** Open the case file of one market. */
  openCase(id: string, opener?: HTMLElement | null): void;
  /** Copy a tell's verdict as plain text; resolves true when it was copied. */
  copyVerdict(tell: string): Promise<boolean>;
  /** Open whatever the URL hash names. */
  applyHash(): void;
  /** Close every dialog. */
  closeAll(): void;
}

export interface EvidenceOptions {
  data: BoardData;
  /** The board root: dialogs are added to it and the rest of it is made inert while one is open. */
  host: HTMLElement;
  /** The board's URL without a hash, for Copy verdict. Defaults to the current page. */
  boardUrl?: () => string;
  /** Called when a link names a tell, to bring that tell's card into focus. Returns the element to give focus back to. */
  focusTell?: (tell: string) => HTMLElement | null;
  /** Writes text to the clipboard. Defaults to navigator.clipboard. */
  writeText?: (text: string) => Promise<void>;
}

interface Entry {
  backdrop: HTMLElement;
  dialog: HTMLElement;
  opener: HTMLElement | null;
  /** How to find the opener again if its part of the page was rebuilt. */
  openerSel: string;
  /** The hash this dialog stands for. */
  hash: string;
}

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

/** What the Reading column means, for the header's tooltip. */
const READING_TIP = {
  T: 'T is how far the day’s tanker count sits above its 8-week norm, in standard deviations. The fire line is the T that counts as a firing.',
  wUsd: 'New-wallet money put on YES in the last 72 hours. The fire line is the amount that counts as a firing.',
} as const;
const fieldOf = (tell: string): 'T' | 'wUsd' => (tell === 'tankers' ? 'T' : 'wUsd');

const pct = (x: number): string => `${Math.round(x * 100).toString()}%`;
const CLOSER: Record<Closer, string> = { market: 'Market', ours: 'Ours', level: 'Level' };
const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

/** A selector for an element made of its tag, class and data attributes, to find it again. */
function selectorOf(e: HTMLElement | null): string {
  if (e === null) return '';
  const data = Object.entries(e.dataset).map(
    ([k, v]) =>
      `[data-${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}="${CSS.escape(v ?? '')}"]`,
  );
  if (data.length === 0 && e.className === '') return '';
  const cls =
    e.className === ''
      ? ''
      : `.${e.className
          .split(/\s+/)
          .filter(Boolean)
          .map((c) => CSS.escape(c))
          .join('.')}`;
  return `${e.tagName.toLowerCase()}${cls}${data.join('')}`;
}

export function createEvidence(o: EvidenceOptions): EvidenceApi {
  const { data, host } = o;
  const stack: Entry[] = [];
  const url = (): string => o.boardUrl?.() ?? `${location.origin}${location.pathname}`;
  const inerted = new Map<Element, boolean>();

  function setHash(hash: string): void {
    const base = `${location.pathname}${location.search}`;
    try {
      history.replaceState(null, '', hash === '' ? base : `${base}${hash}`);
    } catch {
      // a sandboxed frame may refuse; the dialogs still work
    }
  }

  /** The rest of the board cannot be reached while a dialog is open. */
  function lockBoard(on: boolean): void {
    if (on) {
      for (const c of Array.from(host.children)) {
        if (c.classList.contains('evx')) continue;
        inerted.set(c, c.hasAttribute('inert'));
        c.setAttribute('inert', '');
      }
    } else {
      for (const [c, had] of inerted) if (!had) c.removeAttribute('inert');
      inerted.clear();
    }
  }

  function top(): Entry | undefined {
    return stack[stack.length - 1];
  }

  function close(): void {
    const e = stack.pop();
    if (e === undefined) return;
    e.backdrop.remove();
    const next = top();
    if (next !== undefined) {
      next.backdrop.removeAttribute('inert');
      setHash(next.hash);
    } else {
      lockBoard(false);
      setHash('');
    }
    // Focus goes back to where the dialog came from.
    const back = e.opener !== null && e.opener.isConnected ? e.opener : (next?.dialog ?? host);
    if (back === host && !host.hasAttribute('tabindex')) host.setAttribute('tabindex', '-1');
    back.focus();
  }

  function onKey(ev: KeyboardEvent): void {
    const t = top();
    if (t === undefined) return;
    // The board's shortcuts stay out of a dialog.
    ev.stopPropagation();
    if (ev.key === 'Escape') {
      ev.preventDefault();
      close();
      return;
    }
    if (ev.key !== 'Tab') return;
    const items = Array.from(t.dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (n) => !n.hasAttribute('disabled'),
    );
    if (items.length === 0) {
      ev.preventDefault();
      return;
    }
    const first = items[0] as HTMLElement;
    const last = items[items.length - 1] as HTMLElement;
    const active = document.activeElement;
    if (ev.shiftKey && (active === first || !t.dialog.contains(active))) {
      ev.preventDefault();
      last.focus();
    } else if (!ev.shiftKey && (active === last || !t.dialog.contains(active))) {
      ev.preventDefault();
      first.focus();
    }
  }

  /** Build the shell of a dialog: backdrop, labelled panel, heading and close button. */
  function shell(
    kind: 'drawer' | 'case',
    title: string,
    hash: string,
    opener: HTMLElement | null,
    closeName: string,
  ): { entry: Entry; body: HTMLElement } {
    let host2 = host.querySelector<HTMLElement>(':scope > .evx');
    if (host2 === null) {
      host2 = el('div', 'evx');
      host2.addEventListener('keydown', onKey);
      host.appendChild(host2);
    }
    const prev = top();
    if (prev !== undefined) prev.backdrop.setAttribute('inert', '');
    else lockBoard(true);
    const backdrop = el('div', `evx-back evx-back--${kind}`);
    backdrop.addEventListener('mousedown', (e) => {
      if (e.target === backdrop) close();
    });
    const dialog = el('section', `evx-dlg evx-dlg--${kind}`);
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.tabIndex = -1;
    const id = `evx-title-${(stack.length + 1).toString()}-${kind}`;
    dialog.setAttribute('aria-labelledby', id);
    const head = el('header', 'evx-head');
    const h = el('h2', undefined, title);
    h.id = id;
    const x = el('button', 'evx-close', 'Close');
    x.type = 'button';
    x.setAttribute('aria-label', closeName);
    x.addEventListener('click', () => close());
    head.append(h, x);
    const body = el('div', 'evx-body');
    dialog.append(head, body);
    backdrop.appendChild(dialog);
    host2.appendChild(backdrop);
    const entry: Entry = { backdrop, dialog, opener, openerSel: selectorOf(opener), hash };
    stack.push(entry);
    setHash(hash);
    return { entry, body };
  }

  // ── Drawer ─────────────────────────────────────────────────────────────

  function drawerTable(tell: string, kind: Kind, rows: EvidenceRow[]): HTMLElement {
    const t = el('table', 'evx-table');
    const cap = el(
      'caption',
      'evx-sr',
      `${rows.length.toString()} ${KIND_WORD[kind]} for ${tellName(tell)}`,
    );
    const thead = el('thead');
    const hr = el('tr');
    for (const [label, cls] of [
      ['Week', ''],
      ['Market', ''],
      [`Reading · fire line`, 'r'],
      ['Market price', 'r'],
      [`Forecast with ${tellName(tell)}`, 'r'],
      ['Outcome', ''],
      ['Closer', ''],
    ] as const) {
      const th = el('th', cls === '' ? undefined : cls, label);
      th.scope = 'col';
      if (label.startsWith('Reading')) th.title = READING_TIP[rows[0]?.field ?? fieldOf(tell)];
      hr.appendChild(th);
    }
    thead.appendChild(hr);
    const tb = el('tbody');
    for (const r of rows) {
      const tr = el('tr');
      tr.appendChild(el('td', undefined, r.t));
      const q = el('td');
      const b = el('button', 'evx-link', r.short);
      b.type = 'button';
      b.title = r.question;
      b.dataset['market'] = r.market;
      b.setAttribute('aria-label', `Open the case file: ${r.question}`);
      q.appendChild(b);
      tr.append(
        q,
        el('td', 'r', `${formatReading(r.field, r.reading)} · ${formatLine(r.field, r.line)}`),
        el('td', 'r', pct(r.pMarket)),
        el('td', 'r', pct(r.ours)),
        el('td', undefined, r.y === 1 ? 'YES' : 'NO'),
        el('td', `evx-closer evx-closer--${r.closer}`, CLOSER[r.closer]),
      );
      tb.appendChild(tr);
    }
    t.append(cap, thead, tb);
    return t;
  }

  function weekTable(tell: string, kind: Kind, groups: WeekGroup[]): HTMLElement {
    const t = el('table', 'evx-table');
    t.appendChild(
      el(
        'caption',
        'evx-sr',
        `${groups.length.toString()} separate weeks of ${KIND_WORD[kind]} for ${tellName(tell)}`,
      ),
    );
    const hr = el('tr');
    for (const [label, cls] of [
      ['Week', ''],
      ['Reading · fire line', 'r'],
      ['Markets open', 'r'],
      ['Resolved YES', 'r'],
      ['Resolved NO', 'r'],
      [`Markets (${KIND_WORD[kind]})`, ''],
    ] as const) {
      const th = el('th', cls === '' ? undefined : cls, label);
      th.scope = 'col';
      hr.appendChild(th);
    }
    const thead = el('thead');
    thead.appendChild(hr);
    const tb = el('tbody');
    for (const g of groups) {
      const tr = el('tr');
      const reading =
        g.reading.min === g.reading.max
          ? formatReading(g.field, g.reading.min)
          : `${formatReading(g.field, g.reading.min)}–${formatReading(g.field, g.reading.max)}`;
      const list = el('td', 'evx-list');
      g.markets.slice(0, 3).forEach((m, i) => {
        if (i > 0) list.append('; ');
        const b = el('button', 'evx-link', m.short);
        b.type = 'button';
        b.title = m.question;
        b.dataset['market'] = m.id;
        b.setAttribute('aria-label', `Open the case file: ${m.question}`);
        list.appendChild(b);
      });
      if (g.markets.length > 3) {
        const more = el('span', undefined, ` +${(g.markets.length - 3).toString()} more`);
        more.title = g.markets.map((m) => m.question).join('\n');
        list.appendChild(more);
      }
      tr.append(
        el('td', undefined, g.t),
        el('td', 'r', `${reading} · ${formatLine(g.field, g.line)}`),
        el('td', 'r', g.open.toString()),
        el('td', 'r', g.yes.toString()),
        el('td', 'r', g.no.toString()),
        list,
      );
      tb.appendChild(tr);
    }
    t.append(thead, tb);
    return t;
  }

  function openDrawer(
    tell: string,
    kind: Kind,
    opener: HTMLElement | null = null,
    view: DrawerView = 'market',
  ): void {
    if (data.walkForward.fireLines?.[tell] === undefined) return;
    // Switching kind inside a drawer replaces it rather than stacking.
    const was = top();
    const keepOpener =
      was?.dialog.classList.contains('evx-dlg--drawer') === true ? was.opener : opener;
    if (was?.dialog.classList.contains('evx-dlg--drawer') === true) {
      was.backdrop.remove();
      stack.pop();
      if (stack.length === 0) lockBoard(false);
    }
    const rows = evidenceRows(data, tell, kind);
    const counts = evidenceCounts(data, tell);
    const { entry, body } = shell(
      'drawer',
      `${tellName(tell)}: ${rows.length.toString()} ${KIND_WORD[kind]}`,
      hashFor({ tell, evidence: kind }),
      keepOpener ?? (document.activeElement as HTMLElement | null),
      `Close the evidence for ${tellName(tell)}`,
    );
    const rule = data.tells[tell]?.rule;
    if (rule !== undefined) body.appendChild(el('p', 'evx-rule', rule));
    // One surge is one reading for every market open that week: say how many separate weeks these are.
    const weeks = weekCounts(data, tell)[kind];
    const noun = tell === 'tankers' ? 'surge' : 'signal';
    const shared = readingIsShared(data, tell) ? ` One ${noun} counts once per open market.` : '';
    body.appendChild(
      el(
        'p',
        'evx-count evx-weeks',
        `${rows.length.toString()} ${KIND_WORD[kind]} on ${weeks.toString()} separate ${weeks === 1 ? 'week' : 'weeks'}.${shared}`,
      ),
    );
    if (view === 'market') {
      body.appendChild(
        el(
          'p',
          'evx-count',
          `Newest first. Forecast column: the market with ${tellName(tell)} added.`,
        ),
      );
    }
    const seg = el('div', 'evx-seg');
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', 'Which rows');
    for (const k of KINDS) {
      const b = el('button', undefined, `${counts[k].toString()} ${KIND_WORD[k]}`);
      b.type = 'button';
      b.setAttribute('aria-pressed', k === kind ? 'true' : 'false');
      b.addEventListener('click', () => {
        if (k !== kind) openDrawer(tell, k, null, view);
      });
      seg.appendChild(b);
    }
    body.appendChild(seg);
    const how = el('div', 'evx-seg evx-seg--view');
    how.setAttribute('role', 'group');
    how.setAttribute('aria-label', 'How to group the rows');
    for (const [v, text] of [
      ['market', 'By market'],
      ['week', 'By week'],
    ] as const) {
      const b = el('button', undefined, text);
      b.type = 'button';
      b.dataset['view'] = v;
      b.setAttribute('aria-pressed', v === view ? 'true' : 'false');
      b.addEventListener('click', () => {
        if (v !== view) openDrawer(tell, kind, null, v);
      });
      how.appendChild(b);
    }
    body.appendChild(how);
    const wrap = el('div', 'evx-scroll');
    wrap.tabIndex = 0;
    wrap.setAttribute('role', 'region');
    wrap.setAttribute('aria-label', `${tellName(tell)} ${KIND_WORD[kind]}`);
    wrap.appendChild(
      view === 'market'
        ? drawerTable(tell, kind, rows)
        : weekTable(tell, kind, weekGroups(data, tell, kind)),
    );
    body.appendChild(wrap);
    wrap.addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLElement>('.evx-link');
      const id = b?.dataset['market'];
      if (b !== null && id !== undefined) openCase(id, b);
    });
    entry.dialog.querySelector<HTMLElement>('.evx-seg button[aria-pressed="true"]')?.focus();
  }

  // ── Who moves first? ────────────────────────────────────────────────────

  /** Bars of the correlation by lag (or the two tanker correlations), with a zero line and the peak picked out. */
  function leadChart(story: LeadStory): SVGSVGElement {
    const W = 560;
    const H = 200;
    const top = 16;
    const bottom = 34;
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W.toString()} ${H.toString()}`);
    svg.setAttribute('class', 'evx-chart evx-lead');
    svg.setAttribute('role', 'img');
    const peak = story.bars.find((b) => b.peak === true);
    svg.setAttribute(
      'aria-label',
      story.kind === 'lags'
        ? `Correlation between new-wallet money and the price change, by lag from −24 to +24 hours.${peak === undefined ? '' : ` Strongest at ${peak.label} hours, ${peak.r.toFixed(2)}.`} ${story.headline}`
        : `Tanker counts against the price, forward and back. ${story.headline}`,
    );
    const node = (name: string, attrs: Record<string, string>): SVGElement => {
      const e = document.createElementNS(SVG_NS, name);
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
      return e;
    };
    const text = (x: number, y: number, t: string, cls: string, anchor = 'middle'): SVGElement => {
      const e = node('text', {
        x: x.toFixed(1),
        y: y.toFixed(1),
        class: cls,
        'text-anchor': anchor,
      });
      e.textContent = t;
      return e;
    };
    const max = Math.max(0.05, ...story.bars.map((b) => Math.abs(b.r)));
    const mid = top + (H - top - bottom) / 2;
    const half = (H - top - bottom) / 2 - 4;
    const n = story.bars.length;
    const slot = (W - 20) / n;
    const x0 = (i: number): number => 10 + i * slot;
    story.bars.forEach((b, i) => {
      const h = (Math.abs(b.r) / max) * half;
      const rect = node('rect', {
        x: (x0(i) + slot * 0.15).toFixed(1),
        width: (slot * 0.7).toFixed(1),
        y: (b.r >= 0 ? mid - h : mid).toFixed(1),
        height: Math.max(0.5, h).toFixed(1),
        class: `evx-bar${b.peak === true ? ' evx-bar--peak' : ''}${story.kind === 'pair' ? ' evx-bar--pair' : ''}`,
      });
      const t = document.createElementNS(SVG_NS, 'title');
      t.textContent = `${story.kind === 'lags' ? `lag ${b.label} h` : b.label}: correlation ${b.r.toFixed(3)}`;
      rect.appendChild(t);
      rect.dataset['lag'] = b.lag === undefined ? b.label : b.lag.toString();
      svg.appendChild(rect);
      if (story.kind === 'pair')
        svg.appendChild(text(x0(i) + slot / 2, H - 14, `${b.label} ${b.r.toFixed(2)}`, 'evx-axis'));
    });
    svg.appendChild(
      node('line', {
        x1: '0',
        x2: W.toString(),
        y1: mid.toString(),
        y2: mid.toString(),
        class: 'evx-zero',
      }),
    );
    if (story.kind === 'lags') {
      const zero = story.bars.findIndex((b) => b.lag === 0);
      if (zero >= 0) {
        const zx = x0(zero) + slot / 2;
        svg.appendChild(
          node('line', {
            x1: zx.toFixed(1),
            x2: zx.toFixed(1),
            y1: top.toString(),
            y2: (H - bottom).toString(),
            class: 'evx-zero evx-zero--v',
          }),
        );
        svg.appendChild(text(zx, H - 18, '0', 'evx-axis'));
        svg.appendChild(text(zx - 8, 11, 'price first', 'evx-axis evx-side', 'end'));
        svg.appendChild(text(zx + 8, 11, 'wallets first', 'evx-axis evx-side', 'start'));
      }
      story.bars.forEach((b, i) => {
        if (b.lag !== undefined && b.lag !== 0 && b.lag % 6 === 0)
          svg.appendChild(text(x0(i) + slot / 2, H - 18, b.label, 'evx-axis'));
      });
      svg.appendChild(text(W / 2, H - 4, 'lag in hours', 'evx-axis'));
    }
    return svg;
  }

  function openLead(tell: string, opener: HTMLElement | null = null): void {
    const story = leadStory(data, tell);
    if (story === null) return;
    const { entry, body } = shell(
      'drawer',
      `Who moves first? ${tellName(tell)}`,
      hashFor({ tell, view: 'lead' }),
      opener ?? (document.activeElement as HTMLElement | null),
      `Close who moves first for ${tellName(tell)}`,
    );
    entry.dialog.classList.add('evx-dlg--lead');
    body.appendChild(el('p', 'evx-lead-headline', story.headline));
    body.appendChild(leadChart(story));
    body.appendChild(el('p', 'evx-count', story.detail));
    body.appendChild(el('p', 'evx-count evx-verdict-line', story.verdictLine));
    entry.dialog.querySelector<HTMLElement>('.evx-close')?.focus();
  }

  // ── Case file ───────────────────────────────────────────────────────────

  function chart(c: CaseFile): SVGSVGElement {
    const W = 520;
    const H = 150;
    const padX = 28;
    const padTop = 18;
    const padBottom = 14;
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W.toString()} ${H.toString()}`);
    svg.setAttribute('class', 'evx-chart');
    svg.setAttribute('role', 'img');
    svg.setAttribute(
      'aria-label',
      `Weekly forecasts for this market, market against ours, ${c.weeks.length.toString()} weeks. ${c.line}`,
    );
    const n = c.weeks.length;
    const x = (i: number): number => (n === 1 ? W / 2 : padX + (i / (n - 1)) * (W - 2 * padX));
    const y = (v: number): number => padTop + (1 - v) * (H - padTop - padBottom);
    const node = (name: string, attrs: Record<string, string>): SVGElement => {
      const e = document.createElementNS(SVG_NS, name);
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
      return e;
    };
    // The outcome is the line the forecasts are chasing.
    const out = c.outcome === 'YES' ? 1 : 0;
    svg.appendChild(
      node('line', {
        x1: '0',
        x2: W.toString(),
        y1: y(out).toString(),
        y2: y(out).toString(),
        class: 'evx-outcome',
      }),
    );
    const label = node('text', {
      x: '4',
      y: (y(out) + (out === 1 ? 12 : -4)).toString(),
      class: 'evx-axis',
    });
    label.textContent = c.outcome;
    svg.appendChild(label);
    for (const [key, cls] of [
      ['pMarket', 'evx-line evx-line--market'],
      ['ours', 'evx-line evx-line--ours'],
    ] as const) {
      const pts = c.weeks.map((w, i) => `${x(i).toFixed(1)},${y(w[key]).toFixed(1)}`).join(' ');
      svg.appendChild(node('polyline', { points: pts, class: cls, fill: 'none' }));
      c.weeks.forEach((w, i) =>
        svg.appendChild(
          node('circle', {
            cx: x(i).toFixed(1),
            cy: y(w[key]).toFixed(1),
            r: '2.5',
            class: cls.replace('evx-line', 'evx-dot'),
          }),
        ),
      );
    }
    // A mark on each week a tell fired.
    c.weeks.forEach((w, i) => {
      w.fired.forEach((tell, j) => {
        const m = node('path', {
          d: `M${x(i).toFixed(1)} ${(4 + j * 8).toString()}l3.5 3.5l-3.5 3.5l-3.5 -3.5z`,
          class: `evx-fired evx-fired--${tell}`,
        });
        const t = document.createElementNS(SVG_NS, 'title');
        t.textContent = `${tellName(tell)} fired the week of ${w.t}`;
        m.appendChild(t);
        svg.appendChild(m);
      });
    });
    return svg;
  }

  function openCase(id: string, opener: HTMLElement | null = null): void {
    const c = caseFile(data, id);
    if (c === undefined) return;
    const { entry, body } = shell(
      'case',
      c.question,
      hashFor({ market: id }),
      opener ?? (document.activeElement as HTMLElement | null),
      'Close the case file',
    );
    const meta = el('p', 'evx-count');
    meta.append(
      `Settled ${c.outcome}. `,
      `${c.weeks.length.toString()} ${c.weeks.length === 1 ? 'week' : 'weeks'} scored.`,
    );
    body.appendChild(meta);
    body.appendChild(el('p', 'evx-line-verdict', c.line));
    body.appendChild(chart(c));
    const fired = firingLines(c);
    if (fired.length > 0) {
      const ul = el('ul', 'evx-fired-lines');
      for (const line of fired) ul.appendChild(el('li', undefined, line));
      body.appendChild(ul);
    }
    const legend = el('p', 'evx-legend');
    legend.append(
      el('span', 'evx-key evx-key--market', 'Market'),
      el('span', 'evx-key evx-key--ours', 'Ours (the model in use)'),
    );
    const firedTells = Array.from(new Set(c.weeks.flatMap((w) => w.fired)));
    for (const t of firedTells)
      legend.appendChild(el('span', `evx-key evx-key--${t}`, `${tellName(t)} fired`));
    body.appendChild(legend);
    const t = el('table', 'evx-table');
    t.appendChild(el('caption', 'evx-sr', 'Weekly forecasts and Brier scores'));
    const hr = el('tr');
    for (const [label, cls] of [
      ['Week', ''],
      ['Market', 'r'],
      ['Ours', 'r'],
      ['Brier, market', 'r'],
      ['Brier, ours', 'r'],
      ['Closer', ''],
      ['Fired', ''],
    ] as const) {
      const th = el('th', cls === '' ? undefined : cls, label);
      th.scope = 'col';
      hr.appendChild(th);
    }
    const thead = el('thead');
    thead.appendChild(hr);
    const tb = el('tbody');
    for (const w of c.weeks) {
      const tr = el('tr');
      tr.append(
        el('td', undefined, w.t),
        el('td', 'r', pct(w.pMarket)),
        el('td', 'r', pct(w.ours)),
        el('td', 'r', w.brierMarket.toFixed(3)),
        el('td', 'r', w.brierOurs.toFixed(3)),
        el('td', `evx-closer evx-closer--${w.closer}`, CLOSER[w.closer]),
        el('td', undefined, w.fired.length === 0 ? '—' : w.fired.map(tellName).join(', ')),
      );
      tb.appendChild(tr);
    }
    t.append(thead, tb);
    const wrap = el('div', 'evx-scroll');
    wrap.tabIndex = 0;
    wrap.setAttribute('role', 'region');
    wrap.setAttribute('aria-label', 'Weekly forecasts and Brier scores');
    wrap.appendChild(t);
    body.appendChild(wrap);
    entry.dialog.focus();
    entry.dialog.querySelector<HTMLElement>('.evx-close')?.focus();
  }

  // ── Copy verdict ────────────────────────────────────────────────────────

  async function copyVerdict(tell: string): Promise<boolean> {
    const text = shareText(data, tell, url());
    if (text === null) return false;
    try {
      if (o.writeText !== undefined) await o.writeText(text);
      else await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }

  // ── Hash ────────────────────────────────────────────────────────────────

  function applyHash(): void {
    const route = parseHash(location.hash, data);
    if (route === null) return;
    closeAll();
    if (route.kind === 'tell') {
      const card = o.focusTell?.(route.tell) ?? null;
      if (route.view === 'lead') openLead(route.tell, card);
      else openDrawer(route.tell, route.evidence, card);
    } else {
      openCase(route.id, null);
    }
  }

  function closeAll(): void {
    while (stack.length > 0) {
      const e = stack.pop();
      e?.backdrop.remove();
    }
    lockBoard(false);
  }

  window.addEventListener('hashchange', () => {
    if (location.hash === '' && stack.length > 0) closeAll();
    else if (parseHash(location.hash, data) !== null && top()?.hash !== location.hash) applyHash();
  });

  return { openDrawer, openLead, openCase, copyVerdict, applyHash, closeAll };
}
