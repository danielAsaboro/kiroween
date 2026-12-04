/**
 * The desk: ticker, event chart, scorecard, asserts, Moving list, footer,
 * Wire and Record tabs, and the command bar.
 *
 * Every number is produced by skeleton/src/grader/desk.ts; this module only
 * lays it out. Every panel follows the framed node and the playhead: the
 * board calls `update()` after each repaint. DOM is built with createElement
 * and textContent only.
 */
import {
  CONNECTION_LINE,
  computeAsserts,
  fmtPct,
  fmtSigned,
  fmtTLine,
  fmtUsd,
  hourIx,
  maxGapHour,
  movingList,
  recordSummary,
  fireLines,
  footerGroups,
  tankersFired,
  tickerNumbers,
  wireRows,
} from '../grader/desk.js';
import { tellCard } from '../grader/card.js';
import type { BoardData, ReplayHour, TellCard } from '../grader/types.js';
import { TELLS } from '../tells/index.js';
import { yMaxOf } from '../board/strip.js';
import {
  forwardStatusLine,
  gapLabel,
  quietRelays,
  rowsWithGaps,
  shortHead,
} from '../nostr/forward.js';
import type { ForwardSource, ForwardState } from '../nostr/forward.js';
import { buildCommands, filterCommands } from './commands.js';
import type { Command, DeskTab } from './commands.js';
import { frameQuestion, hourAtX, isUnder, leaves } from './desk-model.js';
import { addGhost } from '../board/ghost.js';
import { DELTA_VS } from '../landing/verdict.js';
import { epitaph, hauntNode, meaningOf } from './haunt.js';
import { COLORS, TINTS } from './look.js';
import { LASTH, SETTLED } from './replay.js';
import { segmented } from './seg.js';
import type { BoardNode, NoteEntry, NoteKind } from './types.js';
import { formatInstant, formatWhen } from './when.js';
import type { ValOf } from './mount.js';
import type { EvidenceApi } from './evidence-ui.js';
import { evidenceTells, KINDS, KIND_WORD, weekCounts } from '../evidence/evidence.js';
import type { Kind } from '../evidence/evidence.js';
import { leadStory } from '../evidence/lead.js';
import { whyItDied } from '../evidence/why.js';
import { shareText } from '../evidence/share.js';

export interface DeskContext {
  /** Parsed board-data.json. Absent on a board with no graded data. */
  data: BoardData | undefined;
  /** The evidence drawer and case file. Absent on a board with no graded data. */
  evidence?: EvidenceApi;
  tree: BoardNode;
  leadId: string;
  notes: NoteEntry[];
  valOf: ValOf;
  replayStart: string | undefined;
  /** Node the Moving list flies to for the wallet reading. */
  walletsId: string;
  /** Node the Moving list flies to for the tankers reading. */
  tankersId?: string;
  /** Tell cards written by `pnpm grade`. Without them the desk grades the registered adapters itself. */
  cards?: TellCard[];
  /** One plain line on the scorecard of a board with no scored markets (for example "12 settled · floor 30"). */
  ungradedNote?: string;
  /** Clock in ms, for the Forward tab. Defaults to Date.now. */
  now?: () => number;
  /** The forward test feed. It starts when the Forward tab is first opened. */
  forward?: ForwardSource;
  getPlayhead: () => number;
  getFrame: () => string;
  getWindow: () => number;
  flyTo: (id: string) => void;
  seek: (p: number) => void;
  setWindow: (h: number) => void;
  setFeed: (k: NoteKind) => void;
  setSpeed: (s: 1 | 5 | 20) => void;
  togglePlay: () => void;
  isPlaying: () => boolean;
  /** Facts only the live DOM knows. */
  dom: () => { noteHours: number[]; zeroWeightDimmed: boolean[] };
  /** Extra texts the board prints (headlines, record lines). */
  texts: () => string[];
}

export interface Desk {
  ticker: HTMLElement;
  moving: HTMLElement;
  asserts: HTMLElement;
  chart: HTMLElement;
  score: HTMLElement;
  foot: HTMLElement;
  palette: HTMLElement;
  update: () => void;
  setTab: (t: DeskTab) => void;
  openPalette: () => void;
}

const SYS = ' system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
const NS = 'http://www.w3.org/2000/svg';

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className !== undefined) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

function clear(e: Element): void {
  while (e.firstChild) e.removeChild(e.firstChild);
}

function sw(cls: string): HTMLElement {
  return h('i', `sw ${cls}`);
}

function span(text: string, ...kids: Node[]): HTMLSpanElement {
  const s = h('span');
  s.append(...kids);
  if (text !== '') s.append(text);
  return s;
}

function mark(pass: boolean): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', '12');
  svg.setAttribute('height', '12');
  svg.setAttribute('viewBox', '0 0 12 12');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', pass ? 'M2.5 6.2l2.3 2.3 4.7-5' : 'M3 3l6 6M9 3l-6 6');
  p.setAttribute('fill', 'none');
  p.setAttribute('stroke', 'currentColor');
  p.setAttribute('stroke-width', '1.6');
  p.setAttribute('stroke-linecap', 'round');
  p.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(p);
  return svg;
}

function sized(
  canvas: HTMLCanvasElement,
): { g: CanvasRenderingContext2D; w: number; h: number } | null {
  const box = canvas.parentElement;
  if (box === null) return null;
  const w = box.clientWidth;
  const hh = box.clientHeight;
  if (w < 40 || hh < 40) return null;
  const g = canvas.getContext('2d');
  if (g === null) return null;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(hh * dpr);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, hh);
  return { g, w, h: hh };
}

export function createDesk(ctx: DeskContext): Desk {
  const data = ctx.data;
  const hours: readonly ReplayHour[] = data?.replay?.hours ?? [];
  const lines = fireLines(data?.tells ?? {});
  const graded = hours.length > 0 && ctx.replayStart !== undefined;
  const start = ctx.replayStart ?? '';
  const when = (p: number): string => (graded ? formatWhen(p, start) : '');
  const pressNotes = ctx.notes.filter((n) => n.pressTime !== undefined);

  let tab: DeskTab = 'event';
  let hov: number | null = null;
  let recHov: number | null = null;

  const question = (): BoardNode => frameQuestion(ctx.tree, ctx.getFrame(), ctx.leadId);
  /** Only the lead question has a replay. */
  const isGradedQ = (q: BoardNode): boolean => graded && q.id === ctx.leadId;

  // ── Ticker ───────────────────────────────────────────────────────────────
  const ticker = h('dl', 'kpis');
  function paintTicker(): void {
    clear(ticker);
    const p = ctx.getPlayhead();
    const kpis: Array<{
      label: string;
      value: string;
      small?: string;
      lit?: boolean;
      tip?: string;
    }> = [];
    if (graded) {
      const t = tickerNumbers(
        hours,
        p,
        ctx.notes.map((n) => n.p),
        lines,
        data?.models,
      );
      kpis.push(
        { label: 'Wallets 72 h', value: fmtUsd(t.walletsUsd), lit: t.walletsLit },
        {
          label: 'Tell firings',
          value: `${t.firedHours.toString()} / ${t.hoursSoFar.toString()} h`,
          tip: `Hours so far when fresh-wallet money was over its ${lines.wallets === undefined ? 'fire' : fmtUsd(lines.wallets)} line, out of the hours replayed.`,
        },
        {
          label: `Hours over ${fmtUsd(CONNECTION_LINE)}`,
          value: `${t.connectionHours.toString()} h`,
          tip: `Hours so far when new wallets had put ${fmtUsd(CONNECTION_LINE)} or more on YES in 72 hours.`,
        },
        {
          label: 'Biggest disagreement',
          tip: 'The widest difference so far between the forecast with the tells and the market price, in percentage points.',
          // Two decimals: +4.97 must not read as +5, the lit line.
          value: fmtSigned(t.maxGapPts, 2),
          small: when(t.maxGapHour).replace(' UTC', ''),
        },
        { label: 'Notes', value: String(t.notes) },
      );
      if (t.brierMarket !== undefined) {
        kpis.push({ label: 'Brier, market', value: t.brierMarket.toFixed(4) });
      }
      if (t.brierOurs !== undefined)
        kpis.push({ label: 'Brier, ours', value: t.brierOurs.toFixed(4) });
    } else {
      kpis.push({
        label: 'Notes',
        value: String(ctx.notes.filter((n) => n.p <= p).length),
      });
    }
    for (const k of kpis) {
      const d = h('div');
      if (k.lit === true) d.className = 'lit';
      const dt = h('dt', undefined, k.label);
      if (k.tip !== undefined) {
        d.title = k.tip;
        dt.title = k.tip;
      }
      d.appendChild(dt);
      const dd = h('dd', undefined, k.value);
      if (k.small !== undefined) dd.appendChild(h('small', undefined, k.small));
      d.appendChild(dd);
      ticker.appendChild(d);
    }
  }

  // ── Moving ───────────────────────────────────────────────────────────────
  const moving = h('section', 'moving');
  moving.setAttribute('aria-label', 'Moving');
  const mvHead = h('div', 'ph');
  mvHead.append(h('h2', undefined, 'Moving'), h('span', 'rd', '6 h'));
  const mvl = h('div', 'mvl');
  moving.append(mvHead, mvl);
  const mvEls = new Map<string, HTMLButtonElement>();
  function paintMoving(): void {
    const items = graded
      ? movingList(
          hours,
          pressNotes,
          ctx.getPlayhead(),
          { lead: ctx.leadId, wallets: ctx.walletsId, tankers: ctx.tankersId ?? ctx.leadId },
          lines,
        )
      : [];
    const keep = new Set(items.map((i) => i.title));
    for (const [t, el] of mvEls) {
      if (!keep.has(t)) {
        el.remove();
        mvEls.delete(t);
      }
    }
    if (items.length === 0 && mvl.childElementCount === 0) {
      mvl.appendChild(h('p', 'quiet', 'Nothing is moving.'));
    } else if (items.length > 0) mvl.querySelector('.quiet')?.remove();
    for (const it of items) {
      let b = mvEls.get(it.title);
      if (b === undefined) {
        b = h('button', 'mv');
        b.type = 'button';
        b.append(h('i'), h('span', undefined, it.title), h('span', 'v'));
        mvEls.set(it.title, b);
      }
      b.className = `mv${it.value === '—' ? ' q' : ''}${it.fire ? ' fire' : ''}`;
      b.dataset['go'] = it.go;
      // Bar length: the relative change, 0 to 1 of the row.
      b.style.setProperty('--k', Math.min(1, it.rel).toFixed(3));
      const v = b.lastElementChild as HTMLElement;
      v.textContent = it.value;
      v.className = `v${it.direction < 0 ? ' dn' : ''}`;
      mvl.appendChild(b);
    }
  }
  mvl.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('.mv');
    const go = b?.dataset['go'];
    if (go === undefined) return;
    if (go === 'press') ctx.setFeed('press');
    else if (go !== ctx.getFrame()) ctx.flyTo(go);
  });

  // ── Asserts ──────────────────────────────────────────────────────────────
  const asserts = h('section', 'asserts');
  asserts.setAttribute('aria-label', 'Asserts');
  const asHead = h('div', 'ph');
  const aok = h('span', 'rd');
  asHead.append(h('h2', undefined, 'Asserts'), aok);
  const al = h('ul', 'al');
  // A spider hangs from the panel's top edge when all of the asserts pass.
  const spider = h('span', 'spider');
  spider.setAttribute('aria-hidden', 'true');
  spider.hidden = true;
  spider.appendChild(hauntNode('spider'));
  asserts.append(asHead, al, spider);
  function allNodes(): BoardNode[] {
    const out: BoardNode[] = [];
    (function walk(n: BoardNode): void {
      out.push(n);
      for (const c of n.children ?? []) walk(c);
    })(ctx.tree);
    return out;
  }
  function paintAsserts(): void {
    const dom = ctx.dom();
    const nodes = allNodes();
    const texts = [
      ...ctx.notes.map((n) => n.text),
      ...nodes.map((n) => n.name),
      ...nodes.map((n) => n.headline ?? ''),
      ...ctx.texts(),
    ].filter((t) => t !== '');
    const results = computeAsserts({
      hours,
      replayStart: ctx.replayStart,
      playhead: ctx.getPlayhead(),
      litShown: (hr) => ctx.valOf(ctx.leadId, hr).lit,
      shownNoteHours: dom.noteHours,
      inputs: nodes
        .filter((n) => (n.children ?? []).length > 0)
        .map((n) => {
          const ids = leaves(n).map((x) => x.id);
          return { listed: ids.length, distinct: new Set(ids).size };
        }),
      zeroWeightDimmed: dom.zeroWeightDimmed,
      rows: data?.walkForward.rows,
      models: data?.models,
      texts,
    });
    clear(al);
    for (const r of results) {
      const li = h('li');
      if (!r.pass) li.className = 'bad';
      li.append(
        mark(r.pass),
        h('span', undefined, r.label),
        h('b', undefined, r.count.toLocaleString('en-US')),
      );
      al.appendChild(li);
    }
    aok.textContent = `${results.filter((r) => r.pass).length.toString()} / ${results.length.toString()}`;
    spider.hidden = !results.every((r) => r.pass);
  }

  // ── Chart: tabs, event, wire, record ─────────────────────────────────────
  const chart = h('section', 'chart');
  chart.setAttribute('aria-label', 'Evidence');
  const chHead = h('div', 'ph');
  const tabs = segmented<DeskTab>(
    'Panel',
    [
      ['Event', 'event'],
      ['Wire', 'wire'],
      ['Record', 'rec'],
      ['Forward', 'forward'],
    ],
    'event',
    (t) => setTab(t),
    'seg sm',
  );
  const chq = h('h2');
  const chread = h('span', 'rd');
  chHead.append(tabs.el, chq, chread);

  const pEvent = h('div', 'cv');
  const evCanvas = h('canvas');
  pEvent.appendChild(evCanvas);

  const pWire = h('div', 'pane');
  pWire.hidden = true;
  const wireTable = h('table', 'wire');
  const thead = h('thead');
  const hr = h('tr');
  for (const [t, right] of [
    ['Time', false],
    ['Kind', false],
    ['Node', false],
    ['Operator', false],
    ['Reading', true],
    ['Line', true],
    ['State', true],
  ] as const) {
    hr.appendChild(h('th', right ? 'r' : undefined, t));
  }
  thead.appendChild(hr);
  const wireB = h('tbody');
  wireTable.append(thead, wireB);
  pWire.appendChild(wireTable);

  const pRec = h('div', 'pane rec');
  pRec.hidden = true;
  const tape = h('div', 'tape');
  const rel = h('div', 'rel');
  const relCanvas = h('canvas');
  rel.appendChild(relCanvas);
  pRec.append(tape, rel);
  const pForward = h('div', 'pane fwd');
  pForward.hidden = true;
  chart.append(chHead, pEvent, pWire, pRec, pForward);

  const readout = (...parts: Node[]): void => {
    clear(chread);
    chread.append(...parts);
  };

  // Event chart geometry (shared by drawing and hit-testing).
  const L = 16;
  const RP = 56;
  const T = 22;
  const B = 48;
  let plot = { left: L, width: 0 };

  function drawEvent(): void {
    if (tab !== 'event') return;
    const q = question();
    chq.textContent = q.name;
    const s = sized(evCanvas);
    const gradedQ = isGradedQ(q);
    if (s === null) {
      readoutEvent(q, gradedQ, null);
      return;
    }
    const { g, w: Wd, h: Hd } = s;
    const pw = Wd - L - RP;
    const ph = Hd - T - B;
    plot = { left: L, width: pw };
    const end = hourIx(hours, ctx.getPlayhead());
    const p = ctx.getPlayhead();
    const X = (hr2: number): number => L + (hr2 / SETTLED) * pw;
    g.font = `500 11px${SYS}`;

    if (!gradedQ) {
      // Ungraded: the state, no axis.
      g.fillStyle = COLORS.fg3;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `600 13px${SYS}`;
      g.fillText(ctx.valOf(q.id, p).gap, L + pw / 2, T + ph / 2);
      g.textAlign = 'start';
      readoutEvent(q, false, null);
      return;
    }
    const tells = hours.map((x) => x.fused * 100);
    const market = hours.map((x) => x.market * 100);
    const ym =
      yMaxOf({ tells: tells.map((v) => v / 100), market: market.map((v) => v / 100) }) * 100;
    const Y = (v: number): number => T + ph - (v / ym) * ph;
    g.textBaseline = 'middle';
    const step = ym > 50 ? 25 : 10;
    for (let v = step; v <= ym; v += step) {
      g.fillStyle = TINTS.veil(0.06);
      g.fillRect(L, Math.round(Y(v)), pw, 1);
      g.fillStyle = COLORS.fg3;
      g.fillText(`${v.toString()}%`, L + pw + 10, Y(v));
    }
    g.textBaseline = 'top';
    for (let hr2 = 0; hr2 <= LASTH; hr2 += 24) {
      const x = X(hr2);
      g.fillStyle = TINTS.veil(0.06);
      g.fillRect(Math.round(x), T, 1, ph);
      g.fillStyle = COLORS.fg3;
      g.fillText(when(hr2).slice(0, 6), x + 4, Hd - 15);
    }
    const w0 = Math.max(0, end - ctx.getWindow() + 1);
    g.fillStyle = TINTS.veil(0.035);
    g.fillRect(X(w0), T, Math.max(1, X(end) - X(w0)), ph);

    for (let i = 0; i < end; i++) {
      const t0 = tells[i] ?? 0;
      const t1 = tells[i + 1] ?? 0;
      const m0 = market[i] ?? 0;
      const m1 = market[i + 1] ?? 0;
      g.fillStyle = t0 >= m0 ? TINTS.pumpkin(0.22) : TINTS.veil(0.07);
      g.beginPath();
      g.moveTo(X(i), Y(t0));
      g.lineTo(X(i + 1), Y(t1));
      g.lineTo(X(i + 1), Y(m1));
      g.lineTo(X(i), Y(m0));
      g.closePath();
      g.fill();
    }
    const line = (a: number[], c: string): void => {
      g.strokeStyle = c;
      g.lineWidth = 1.5;
      g.lineJoin = 'round';
      g.beginPath();
      for (let i = 0; i <= end; i++) {
        const y = Y(a[i] ?? 0);
        if (i === 0) g.moveTo(X(i), y);
        else g.lineTo(X(i), y);
      }
      g.stroke();
    };
    line(market, COLORS.marketLine);
    line(tells, COLORS.pumpkin);

    // Fire lanes: fresh-wallet money over each line, and tankers over theirs.
    const lane = (
      y: number,
      fired: (hr: ReplayHour) => boolean,
      color: string,
      label: string,
    ): void => {
      g.fillStyle = color;
      for (let i = 0; i <= end; i++) {
        const row = hours[i];
        if (row !== undefined && fired(row))
          g.fillRect(X(i), y, Math.max(1, pw / SETTLED + 0.5), 4);
      }
      g.fillStyle = COLORS.fg3;
      g.textBaseline = 'middle';
      g.font = `500 10px${SYS}`;
      g.fillText(label, L + pw + 10, y + 2);
    };
    const usdOver = (thr: number) => (r: ReplayHour) => r.fresh_wallet_usd_72h >= thr;
    if (lines.wallets !== undefined) {
      lane(T + ph + 6, usdOver(lines.wallets), TINTS.pumpkin(0.45), `≥ ${fmtUsd(lines.wallets)}`);
    }
    lane(T + ph + 17, usdOver(CONNECTION_LINE), COLORS.pumpkin, `≥ ${fmtUsd(CONNECTION_LINE)}`);
    if (lines.tankers !== undefined) {
      const tl = lines.tankers;
      lane(T + ph + 28, (r) => tankersFired(r, tl), COLORS.ghost, fmtTLine(tl));
    }

    // Note markers.
    for (const n of ctx.notes) {
      if (n.p > p || !isUnder(ctx.tree, q.id, n.nodeId)) continue;
      const x = X(Math.min(n.p, SETTLED));
      g.fillStyle = n.pressTime !== undefined ? COLORS.ghost : COLORS.pumpkin;
      g.beginPath();
      g.moveTo(x, T - 16);
      g.lineTo(x + 4, T - 12);
      g.lineTo(x, T - 8);
      g.lineTo(x - 4, T - 12);
      g.closePath();
      g.fill();
    }
    const px = X(Math.min(p, SETTLED));
    g.fillStyle = COLORS.marketLine;
    g.fillRect(Math.round(px) - 0.5, T - 4, 1, ph + 4);
    if (p >= SETTLED) {
      g.fillStyle = COLORS.pumpkin;
      g.font = `600 11px${SYS}`;
      g.textBaseline = 'middle';
      g.textAlign = 'right';
      g.fillText(`Settled ${data?.replay?.settled.outcome ?? ''}`.trim(), px - 6, T + 8);
      g.textAlign = 'start';
    }
    const hh = hov !== null && hov <= end ? hov : null;
    if (hh !== null) {
      const x = X(hh);
      g.strokeStyle = TINTS.veil(0.4);
      g.setLineDash([3, 3]);
      g.beginPath();
      g.moveTo(x + 0.5, T);
      g.lineTo(x + 0.5, T + ph);
      g.stroke();
      g.setLineDash([]);
      for (const [a, c] of [
        [market, COLORS.marketLine],
        [tells, COLORS.pumpkin],
      ] as const) {
        g.fillStyle = c;
        g.beginPath();
        g.arc(x, Y(a[hh] ?? 0), 3.5, 0, 6.2832);
        g.fill();
      }
    }
    readoutEvent(q, true, hh ?? end);
  }

  function readoutEvent(q: BoardNode, gradedQ: boolean, hr2: number | null): void {
    if (!gradedQ || hr2 === null) {
      const gap = ctx.valOf(q.id, ctx.getPlayhead()).gap;
      readout(span(gradedQ ? `Difference ${gap}` : gap));
      return;
    }
    const row = hours[hr2];
    if (row === undefined) return;
    readout(
      span(when(hr2)),
      span(`Market ${fmtPct(row.market)}`, sw('m')),
      span(`With the tells ${fmtPct(row.fused)}`, sw('t')),
      span(`Difference ${fmtSigned((row.fused - row.market) * 100)} pts`),
      span(`Wallets ${fmtUsd(row.fresh_wallet_usd_72h)}`),
    );
  }

  evCanvas.addEventListener('mousemove', (e) => {
    const r = evCanvas.getBoundingClientRect();
    hov = hourAtX(
      e.clientX - r.left,
      plot.left,
      plot.width,
      SETTLED,
      Math.max(0, hours.length - 1),
    );
    drawEvent();
  });
  evCanvas.addEventListener('mouseleave', () => {
    hov = null;
    drawEvent();
  });
  evCanvas.addEventListener('click', (e) => {
    if (!graded) return;
    const r = evCanvas.getBoundingClientRect();
    ctx.seek(
      hourAtX(e.clientX - r.left, plot.left, plot.width, SETTLED, Math.max(0, hours.length - 1)),
    );
  });
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => {
      drawEvent();
      drawReliability();
    }).observe(pEvent);
  }

  // Wire
  function paintWire(): void {
    if (tab !== 'wire') return;
    const q = question();
    chq.textContent = q.name;
    const gradedQ = isGradedQ(q);
    const rows = wireRows({
      hours,
      graded: gradedQ,
      playhead: ctx.getPlayhead(),
      lines,
      notes: ctx.notes.map((n) => ({
        p: n.p,
        text: n.text,
        press: n.pressTime !== undefined,
        inScope: isUnder(ctx.tree, q.id, n.nodeId),
      })),
      nodes: leaves(q).map((n) => ({
        name: n.name,
        state: ctx.valOf(n.id, ctx.getPlayhead()).gap,
      })),
    });
    clear(wireB);
    for (const r of rows) {
      const tr = h('tr');
      if (r.ai) tr.className = 'ai';
      if (r.h !== null) tr.dataset['h'] = String(r.h);
      tr.appendChild(h('td', undefined, r.h === null ? '—' : when(r.h).replace(' UTC', '')));
      tr.appendChild(h('td', 'k', r.kind));
      const n = h('td', 'n', r.name);
      n.title = r.name;
      tr.appendChild(n);
      tr.appendChild(h('td', undefined, r.operator));
      tr.appendChild(h('td', 'r', r.value));
      tr.appendChild(h('td', 'r', r.line));
      tr.appendChild(h('td', r.lit ? 'r lit' : 'r', r.state));
      wireB.appendChild(tr);
    }
    clear(chread);
    chread.append(span(`${rows.length.toString()} rows`));
    if (gradedQ) chread.append(span('Last 48 h'));
  }
  wireB.addEventListener('click', (e) => {
    const tr = (e.target as Element).closest<HTMLElement>('tr[data-h]');
    if (tr?.dataset['h'] !== undefined) ctx.seek(Number(tr.dataset['h']));
  });

  // Record
  const summary =
    data !== undefined && data.walkForward.markets.length > 0
      ? recordSummary(data.walkForward.markets, data.walkForward.rows)
      : undefined;
  if (summary !== undefined) {
    summary.markets.forEach((o, i) => {
      const a = Math.min(1, 0.3 + Math.abs(o.delta) * 6);
      const better = o.delta < -5e-4;
      const worse = o.delta > 5e-4;
      const b = h('button');
      b.type = 'button';
      if (o.yes) b.className = 'y';
      b.dataset['i'] = String(i);
      b.style.background = better
        ? TINTS.pumpkin(a)
        : worse
          ? TINTS.veil(a * 0.3)
          : 'var(--raised)';
      b.setAttribute('aria-label', o.question);
      tape.appendChild(b);
    });
  } else {
    tape.appendChild(h('p', 'quiet', 'No scored markets on this board.'));
  }
  function paintRecord(): void {
    if (tab !== 'rec') return;
    chq.textContent = 'Settled markets';
    clear(chread);
    if (summary === undefined) return;
    if (recHov === null) {
      readout(
        span(`Ours better ${summary.better.toString()}`, sw('ob')),
        span(`Market better ${summary.worse.toString()}`, sw('mb')),
        span(`Settled YES ${summary.yes.toString()}`, sw('yd')),
        span(`${summary.rows.toString()} rows`),
      );
      return;
    }
    const o = summary.markets[recHov];
    if (o === undefined) return;
    const q = h('span', 'rq', o.question);
    readout(
      q,
      span(o.yes ? 'YES' : 'NO'),
      span(`Market ${Math.round(o.lastMarket * 100).toString()}%`),
      span(`Ours ${Math.round(o.lastOurs * 100).toString()}%`),
      span(`Brier ${o.brierMarket.toFixed(3)} · ${o.brierOurs.toFixed(3)}`),
    );
  }
  const tapeHover = (e: Event): void => {
    const b = (e.target as Element).closest<HTMLElement>('button');
    if (b?.dataset['i'] !== undefined) {
      recHov = Number(b.dataset['i']);
      paintRecord();
    }
  };
  // A square in the grid opens that market's case file.
  tape.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('button');
    const m = b?.dataset['i'] === undefined ? undefined : summary?.markets[Number(b.dataset['i'])];
    if (b !== null && m !== undefined) ctx.evidence?.openCase(m.id, b);
  });
  tape.addEventListener('mouseover', tapeHover);
  tape.addEventListener('focusin', tapeHover);
  tape.addEventListener('mouseleave', () => {
    recHov = null;
    paintRecord();
  });
  function drawReliability(): void {
    if (tab !== 'rec' || summary === undefined) return;
    const s = sized(relCanvas);
    if (s === null) return;
    const { g, w: Wd, h: Hd } = s;
    const Lm = 28;
    const Tm = 8;
    const S = Math.min(Wd - Lm - 8, Hd - Tm - 22);
    const X = (v: number): number => Lm + v * S;
    const Y = (v: number): number => Tm + S - v * S;
    g.strokeStyle = TINTS.veil(0.08);
    g.strokeRect(Lm + 0.5, Tm + 0.5, S, S);
    g.setLineDash([3, 3]);
    g.strokeStyle = TINTS.veil(0.25);
    g.beginPath();
    g.moveTo(X(0), Y(0));
    g.lineTo(X(1), Y(1));
    g.stroke();
    g.setLineDash([]);
    g.font = `500 10px${SYS}`;
    g.fillStyle = COLORS.fg3;
    g.textBaseline = 'top';
    g.fillText('Forecast', Lm, Tm + S + 6);
    g.textBaseline = 'middle';
    g.fillText('0', Lm - 12, Y(0));
    g.fillText('1', Lm - 12, Y(1));
    g.save();
    g.translate(10, Tm + S / 2);
    g.rotate(-Math.PI / 2);
    g.textAlign = 'center';
    g.fillText('Observed', 0, 0);
    g.restore();
    for (const [bins, c] of [
      [summary.reliability.market, COLORS.marketLine],
      [summary.reliability.ours, COLORS.pumpkin],
    ] as const) {
      g.strokeStyle = c;
      g.lineWidth = 1.5;
      g.beginPath();
      bins.forEach((b, i) => {
        if (i === 0) g.moveTo(X(b.forecast), Y(b.observed));
        else g.lineTo(X(b.forecast), Y(b.observed));
      });
      g.stroke();
      g.fillStyle = c;
      for (const b of bins) {
        g.beginPath();
        g.arc(
          X(b.forecast),
          Y(b.observed),
          Math.max(2, Math.min(5, Math.sqrt(b.n) / 2)),
          0,
          6.2832,
        );
        g.fill();
      }
    }
  }

  function setTab(t: DeskTab): void {
    tab = t;
    pEvent.hidden = t !== 'event';
    pWire.hidden = t !== 'wire';
    pRec.hidden = t !== 'rec';
    pForward.hidden = t !== 'forward';
    tabs.mark(t);
    if (t === 'forward') startForward();
    clear(chread);
    paintTab();
  }
  function paintTab(): void {
    drawEvent();
    paintWire();
    paintRecord();
    drawReliability();
    paintForward();
  }

  // Forward test
  const now = ctx.now ?? ((): number => Date.now());
  let forwardStarted = false;
  function startForward(): void {
    if (forwardStarted || ctx.forward === undefined) return;
    forwardStarted = true;
    ctx.forward.subscribe(() => paintForward());
    ctx.forward.start();
  }
  let fwdTick = 0;
  function paintForward(): void {
    window.clearTimeout(fwdTick);
    if (tab !== 'forward') return;
    chq.textContent = 'Forward test';
    clear(pForward);
    pForward.appendChild(h('p', 'fwd-status', forwardStatusLine({ now: now() })));
    const feed = ctx.forward;
    if (feed === undefined) {
      pForward.appendChild(h('p', 'quiet', 'Not available on this board.'));
      clear(chread);
      return;
    }
    const st: ForwardState = feed.state();
    const total = Object.keys(st.relays).length;
    clear(chread);
    chread.append(span(`${st.heads.length.toString()} heads`));
    if (st.unreachable) {
      pForward.appendChild(h('p', 'fwd-unreachable', quietRelays(st.nextRetryAt, now())));
      // The countdown ticks once a second until a relay answers or the tab changes.
      window.clearTimeout(fwdTick);
      fwdTick = window.setTimeout(paintForward, 1000);
      return;
    }
    if (!st.answered) {
      pForward.appendChild(h('p', 'quiet', 'Connecting to relays…'));
      return;
    }
    if (st.heads.length === 0) {
      pForward.appendChild(h('p', 'quiet', 'No heads published yet.'));
      return;
    }
    const table = h('table', 'wire');
    const hd = h('tr');
    for (const [t, right] of [
      ['Time', false],
      ['Head', false],
      ['Relays', true],
    ] as const) {
      hd.appendChild(h('th', right ? 'r' : undefined, t));
    }
    const thead = h('thead');
    thead.appendChild(hd);
    const tbody = h('tbody');
    for (const row of rowsWithGaps(st.heads, { now: now() / 1000 })) {
      const tr = h('tr');
      if (row.kind === 'gap') {
        // The logger was not running: say so, from the head times themselves.
        tr.className = 'fwd-gap';
        const td = h('td', undefined, gapLabel(row.from, row.to));
        td.colSpan = 3;
        tr.appendChild(td);
        tbody.appendChild(tr);
        continue;
      }
      const head = row.head;
      tr.appendChild(
        h('td', undefined, formatInstant(new Date(head.createdAt * 1000).toISOString())),
      );
      const code = h('td', 'n', shortHead(head.head));
      code.title = head.head;
      tr.appendChild(code);
      tr.appendChild(h('td', 'r', `${head.relays.length.toString()} of ${total.toString()}`));
      tbody.appendChild(tr);
    }
    table.append(thead, tbody);
    pForward.appendChild(table);
  }

  // ── Scorecard ────────────────────────────────────────────────────────────
  const score = h('section', 'score');
  score.setAttribute('aria-label', 'Scorecard');
  const scHead = h('div', 'ph');
  const scr = h('span', 'rd');
  scHead.append(h('h2', undefined, 'Scorecard'), scr);
  const sc = h('div', 'sc');
  score.append(scHead, sc);

  const pos = (v: number, a: number, b: number): string =>
    `${(((v - a) / (b - a)) * 100).toFixed(1)}%`;
  function ci(v: number, lo: number, hi: number, a: number, b: number, base?: number): HTMLElement {
    const box = h('div', 'ci');
    const zero = h('i', 'z');
    zero.style.left = pos(base ?? 0, a, b);
    const range = h('i', 'r');
    range.style.left = pos(lo, a, b);
    range.style.width = `calc(${pos(hi, a, b)} - ${pos(lo, a, b)})`;
    box.append(zero, range);
    if (base !== undefined) {
      const bs = h('i', 'bs');
      bs.style.left = pos(base, a, b);
      box.appendChild(bs);
    }
    const pt = h('i', 'p');
    pt.style.left = pos(v, a, b);
    box.appendChild(pt);
    return box;
  }
  const f2 = (v: number): string => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(2)}`;
  const f3 = (v: number): string => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(3)}`;
  function kv(label: string, value: string, bar: HTMLElement): HTMLElement {
    const row = h('div', 'kv');
    row.append(h('span', undefined, label), h('b', undefined, value), bar);
    return row;
  }

  const cards: TellCard[] =
    ctx.cards ?? (data === undefined ? [] : Object.values(TELLS).map((a) => tellCard(a, data)));
  const label = (tell: string): string => {
    const t = tell.replace(/-/g, ' ');
    return t.charAt(0).toUpperCase() + t.slice(1);
  };

  const verdictWord = (v: string): string => v.charAt(0).toUpperCase() + v.slice(1);

  /** One tell's score card, straight from the grader's card file. */
  function tellCardEl(c: TellCard): HTMLElement {
    const card = h(
      'div',
      c.verdict === 'killed' || c.verdict === 'ungraded' ? `card card--${c.verdict}` : 'card',
    );
    card.dataset['tell'] = c.tell;
    // The shape behind the card: a tombstone for a killed tell, a ghost for an
    // ungraded one, a candle for a tell that is still collecting.
    const shape = meaningOf(c.state === 'Collecting' ? 'Collecting' : verdictWord(c.verdict));
    if (shape !== undefined) {
      const art = h('span', 'card-art');
      art.dataset['art'] = shape;
      art.appendChild(hauntNode(shape));
      card.appendChild(art);
    }
    const ch = h('div', 'ch');
    const verdict = c.verdict.charAt(0).toUpperCase() + c.verdict.slice(1);
    const pill = h('span', 'pill', verdict);
    if (c.verdict === 'killed' || c.verdict === 'ungraded') addGhost(pill, c.verdict);
    ch.append(h('b', undefined, label(c.tell)), pill);
    card.appendChild(ch);
    const rip = epitaph(c);
    if (rip !== null) card.appendChild(h('p', 'epitaph', rip));
    const why = data === undefined ? null : whyItDied(data, c.tell);
    if (why !== null) card.appendChild(h('p', 'why', why));
    const meta = h('div', 'hl');
    // Every graded tell is scored on the same rows over the same settled markets.
    meta.appendChild(
      span(
        c.rows === null
          ? `n = ${c.n.toString()}`
          : `${c.rows.toString()} rows · ${c.n.toString()} markets`,
      ),
    );
    if (c.lowN) meta.appendChild(h('span', 'pill', 'low n'));
    meta.appendChild(span(c.state));
    const whyTag =
      c.verdict === 'killed' ? ' (killed)' : c.verdict === 'ungraded' ? ' (ungraded)' : '';
    meta.appendChild(span(`Weight ${c.weight === 0 ? '0' : f2(c.weight)}${whyTag}`));
    card.appendChild(meta);
    if (c.n === 0) return card;
    if (c.rows !== null) {
      const fr = h('div', 'hl');
      fr.appendChild(span(`Fired on ${c.firedRows.toString()} of ${c.rows.toString()} rows`));
      card.appendChild(fr);
    }

    const hb = h('div', 'hb');
    for (const [cls, v] of [
      ['h', c.hits],
      ['f', c.falseAlarms],
      ['x', c.misses],
    ] as const) {
      const seg = h('i', cls);
      seg.style.flex = String(v);
      hb.appendChild(seg);
    }
    card.appendChild(hb);
    const hl = h('div', 'hl');
    // Where the tell has a fire line, each count is a button that opens its cases.
    const openable =
      ctx.evidence !== undefined && evidenceTells(data as BoardData).includes(c.tell);
    const counts = { hit: c.hits, falseAlarm: c.falseAlarms, miss: c.misses };
    const swatch = { hit: 'h', falseAlarm: 'f', miss: 'x' } as const;
    KINDS.forEach((k, i) => {
      const text = `${counts[k].toString()} ${KIND_WORD[k]}`;
      if (!openable) {
        hl.appendChild(span(text, sw(swatch[k])));
        return;
      }
      if (i > 0) {
        const dot = h('span', 'ev-dot', '·');
        dot.setAttribute('aria-hidden', 'true');
        hl.appendChild(dot);
      }
      const b = h('button', 'ev-btn');
      b.type = 'button';
      b.dataset['tell'] = c.tell;
      b.dataset['kind'] = k;
      b.setAttribute('aria-label', `Show the ${text} for ${label(c.tell)}`);
      b.append(sw(swatch[k]), document.createTextNode(text));
      hl.appendChild(b);
    });
    // "Did they move first?": the lead-lag evidence, where the study has some for this tell.
    if (openable && data !== undefined && leadStory(data, c.tell) !== null) {
      const dot = h('span', 'ev-dot', '·');
      dot.setAttribute('aria-hidden', 'true');
      const lead = h('button', 'ev-btn lead-btn', 'Who moves first?');
      lead.type = 'button';
      lead.dataset['tell'] = c.tell;
      lead.dataset['view'] = 'lead';
      lead.setAttribute(
        'aria-label',
        `Who moves first, ${label(c.tell)} or the price? Open the evidence`,
      );
      hl.append(dot, lead);
    }
    card.appendChild(hl);
    // One surge is one reading shared by every market open that week: the same counts in separate weeks.
    if (openable && data !== undefined) {
      const w = weekCounts(data, c.tell);
      const wl = h(
        'div',
        'hl weeks-line',
        `on ${w.hit.toString()} · ${w.falseAlarm.toString()} · ${w.miss.toString()} weeks`,
      );
      wl.title = `Separate weeks behind each count: ${w.hit.toString()} for hits, ${w.falseAlarm.toString()} for false alarms, ${w.miss.toString()} for misses. A reading is shared by every market open that week.`;
      card.appendChild(wl);
    }
    if (c.pYesGivenFired !== null && c.baseRate !== null) {
      card.appendChild(
        kv(
          'P(YES | fired)',
          c.pYesGivenFired.toFixed(2),
          ci(c.pYesGivenFired, c.pYesGivenFired, c.pYesGivenFired, 0, 1, c.baseRate),
        ),
      );
      const base = h('div', 'hl');
      base.appendChild(span(`Base rate ${c.baseRate.toFixed(2)}`));
      card.appendChild(base);
    }
    if (c.shrunkWeight !== null) {
      const [w, lo, hi] = c.shrunkWeight;
      card.appendChild(kv('Shrunk weight', f2(w), ci(w, lo, hi, -0.2, 0.3)));
      const r = h('div', 'hl');
      r.appendChild(span(`[${f2(lo)}, ${f2(hi)}]`));
      card.appendChild(r);
    }
    if (c.deltaBrier !== null) {
      const [d, lo, hi] = c.deltaBrier;
      card.appendChild(kv('ΔBrier', f3(d), ci(d, lo, hi, -0.02, 0.01)));
      const r = h('div', 'hl');
      r.appendChild(span(`[${f3(lo)}, ${f3(hi)}] ${DELTA_VS}`));
      card.appendChild(r);
    }
    if (c.leadsPrice !== null) {
      // In words from the study's own numbers, so the card and the panel say the same thing.
      const story = data === undefined ? null : leadStory(data, c.tell);
      const lp = h('div', 'hl');
      lp.appendChild(
        span(
          story === null
            ? `Leads the price: ${c.leadsPrice}`
            : (story.headline.split('. ')[0]?.replace(/\.$/, '').concat('.') ?? ''),
        ),
      );
      card.appendChild(lp);
    }
    // Share the verdict: plain text on the clipboard, and a link that reopens this card.
    if (ctx.evidence !== undefined && data !== undefined && shareText(data, c.tell, '') !== null) {
      const row = h('div', 'copyrow');
      const b = h('button', 'copy', 'Copy verdict');
      b.type = 'button';
      b.dataset['tell'] = c.tell;
      b.setAttribute('aria-label', `Copy the verdict on ${label(c.tell)}`);
      const status = h('span', 'quiet');
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');
      row.append(b, status);
      card.appendChild(row);
    }
    return card;
  }

  let scoreKey = '';
  function paintScore(): void {
    const q = question();
    // Rebuild only when what it shows changes, so a button the reader has just pressed stays put.
    const key = `${q.id}|${ctx.getFrame()}|${(q.children ?? []).map((c) => ctx.valOf(c.id, ctx.getPlayhead()).gap).join(',')}`;
    if (key === scoreKey && sc.childElementCount > 0) return;
    scoreKey = key;
    clear(sc);
    clear(scr);
    const gradedQ = isGradedQ(q) && data !== undefined;
    if (gradedQ && data !== undefined) {
      scr.textContent = `Walk-forward · ${(data.provenance?.nMarketsScored ?? data.walkForward.markets.length).toString()} settled`;
      const models = data.models ?? [];
      if (models.length > 0) {
        const best = Math.min(...models.map((m) => m.brier));
        const lb = h('div', 'lb');
        const lbh = h('div', 'lbh');
        lbh.append(h('span', undefined, 'Model'), h('span', undefined, 'Brier'));
        lb.appendChild(lbh);
        for (const m of models) {
          const row = h('div', `lbr${m.brier === best ? ' best' : ''}`);
          row.style.setProperty('--w', pos(m.brier, 0.17, 0.24));
          const name = h('span', undefined, m.name);
          if (m.inUse === true) name.appendChild(h('em', undefined, 'In use'));
          row.append(h('i'), name, h('b', undefined, m.brier.toFixed(4)));
          lb.appendChild(row);
        }
        sc.appendChild(lb);
        if (data.headline !== undefined) {
          const [lo, hi] = data.headline.ci95;
          const hl = h('div', 'hl');
          hl.appendChild(
            span(`Brier skill vs market ${f3(data.headline.value)} [${f3(lo)}, ${f3(hi)}]`),
          );
          sc.appendChild(hl);
        }
      }
      for (const c of cards) sc.appendChild(tellCardEl(c));
    }
    if (!gradedQ && ctx.ungradedNote !== undefined) {
      const note = h('div', 'hl');
      note.appendChild(span(ctx.ungradedNote));
      sc.appendChild(note);
    }
    const srcs = h('div', 'srcs');
    const frame = ctx.getFrame();
    for (const s of q.children ?? []) {
      if (s.kind !== 'source') continue;
      const b = h('button', `sr${isUnder(ctx.tree, s.id, frame) ? ' on' : ''}`);
      b.type = 'button';
      b.dataset['id'] = s.id;
      b.append(
        h('span', undefined, s.name),
        h('span', undefined, ctx.valOf(s.id, ctx.getPlayhead()).gap),
      );
      srcs.appendChild(b);
    }
    sc.appendChild(srcs);
  }
  let copyTimer = 0;
  sc.addEventListener('click', (e) => {
    const target = e.target as Element;
    const ev = target.closest<HTMLElement>('.ev-btn');
    if (ev?.dataset['view'] === 'lead' && ev.dataset['tell'] !== undefined) {
      ctx.evidence?.openLead(ev.dataset['tell'], ev);
      return;
    }
    if (ev?.dataset['tell'] !== undefined && ev.dataset['kind'] !== undefined) {
      ctx.evidence?.openDrawer(ev.dataset['tell'], ev.dataset['kind'] as Kind, ev);
      return;
    }
    const copy = target.closest<HTMLButtonElement>('.copy');
    if (copy?.dataset['tell'] !== undefined) {
      const status = copy.parentElement?.querySelector<HTMLElement>('[role="status"]');
      void ctx.evidence?.copyVerdict(copy.dataset['tell']).then((ok) => {
        if (status === null || status === undefined) return;
        status.textContent = ok ? 'Copied' : 'Could not copy';
        window.clearTimeout(copyTimer);
        copyTimer = window.setTimeout(() => {
          status.textContent = '';
        }, 1800);
      });
      return;
    }
    const b = target.closest<HTMLElement>('.sr');
    const id = b?.dataset['id'];
    if (id !== undefined && id !== ctx.getFrame()) ctx.flyTo(id);
  });

  // ── Footer ───────────────────────────────────────────────────────────────
  const foot = h('footer', 'foot');
  function kbd(key: string, label: string): HTMLElement {
    return span(label, h('kbd', undefined, key));
  }
  function paintFoot(): void {
    clear(foot);
    const row = hours[hourIx(hours, ctx.getPlayhead())];
    for (const parts of graded ? footerGroups(data?.provenance, row) : []) {
      const g = h('span', 'fg');
      for (const p of parts) {
        g.append(h('span', 'fl', p.label), h('b', undefined, p.value));
      }
      foot.appendChild(g);
    }
    foot.appendChild(h('span', 'sp'));
    foot.appendChild(kbd('⌘K', 'command'));
    // Replay keys only mean something when the board has a replay.
    if (graded) {
      foot.append(
        kbd('Space', 'play'),
        kbd('S', 'step'),
        span('hour', h('kbd', undefined, '←'), h('kbd', undefined, '→')),
      );
    }
    foot.appendChild(kbd('Esc', 'out'));
  }

  // ── Command bar ──────────────────────────────────────────────────────────
  const palette = h('div', 'pal');
  palette.hidden = true;
  const box = h('div', 'palbox');
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', 'Command');
  const palIn = h('input');
  palIn.placeholder = 'Go to a topic, panel or moment';
  palIn.autocomplete = 'off';
  palIn.spellcheck = false;
  const palL = h('ul');
  palL.setAttribute('role', 'listbox');
  box.append(palIn, palL);
  palette.appendChild(box);

  let palCmds: Command[] = [];
  let palSel = 0;
  let palReturn: Element | null = null;

  function commands(): Command[] {
    return buildCommands({
      tree: ctx.tree,
      flyTo: ctx.flyTo,
      setTab,
      setWindow: ctx.setWindow,
      setFeed: ctx.setFeed,
      setSpeed: ctx.setSpeed,
      seek: ctx.seek,
      togglePlay: ctx.togglePlay,
      tabs: graded ? ['event', 'wire', 'rec', 'forward'] : [],
      playing: ctx.isPlaying(),
      maxGapAt: graded ? maxGapHour(hours) : undefined,
      whenOf: when,
      settled: SETTLED,
      settledLabel:
        data?.replay?.settled.at !== undefined ? formatInstant(data.replay.settled.at) : 'Settled',
    });
  }
  function palRender(): void {
    palCmds = filterCommands(commands(), palIn.value);
    palSel = Math.min(palSel, Math.max(0, palCmds.length - 1));
    clear(palL);
    if (palCmds.length === 0) {
      palL.appendChild(h('li', undefined, 'No match'));
      return;
    }
    palCmds.forEach((c, i) => {
      const li = h('li');
      li.setAttribute('role', 'option');
      li.dataset['i'] = String(i);
      if (i === palSel) {
        li.className = 'on';
        li.setAttribute('aria-selected', 'true');
      }
      li.appendChild(h('span', undefined, c.title));
      if (c.sub !== undefined) li.appendChild(h('small', undefined, c.sub));
      li.appendChild(h('code', undefined, c.code));
      palL.appendChild(li);
    });
  }
  function openPalette(): void {
    palReturn = document.activeElement;
    palette.hidden = false;
    palIn.value = '';
    palSel = 0;
    palRender();
    palIn.focus();
  }
  function closePalette(): void {
    palette.hidden = true;
    if (palReturn instanceof HTMLElement) palReturn.focus();
  }
  function run(i: number): void {
    const c = palCmds[i];
    closePalette();
    c?.run();
  }
  palIn.addEventListener('input', () => {
    palSel = 0;
    palRender();
  });
  palIn.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      palSel = Math.min(palCmds.length - 1, palSel + 1);
      palRender();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      palSel = Math.max(0, palSel - 1);
      palRender();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      run(palSel);
    } else if (e.key === 'Escape') {
      // Close the bar only: the board must not fly out.
      e.preventDefault();
      e.stopPropagation();
      closePalette();
    }
  });
  palL.addEventListener('click', (e) => {
    const li = (e.target as Element).closest<HTMLElement>('li[data-i]');
    if (li?.dataset['i'] !== undefined) run(Number(li.dataset['i']));
  });
  palette.addEventListener('mousedown', (e) => {
    if (e.target === palette) closePalette();
  });
  document.addEventListener(
    'keydown',
    (e) => {
      const el = e.target instanceof Element ? e.target : null;
      if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        if (palette.hidden) openPalette();
        else closePalette();
      } else if (e.key === '/' && palette.hidden && el?.closest('input, textarea') == null) {
        e.preventDefault();
        openPalette();
      }
    },
    true,
  );

  // ── Update ───────────────────────────────────────────────────────────────
  function update(): void {
    paintTicker();
    paintMoving();
    paintTab();
    paintScore();
    paintAsserts();
    paintFoot();
  }

  return { ticker, moving, asserts, chart, score, foot, palette, update, setTab, openPalette };
}
