/**
 * The month board: one story per page, picked in the left rail. Built on the
 * shared shell (tokens, rail, replay bar, asserts panel, Keeper, shapes). The
 * Iran-specific desk does not fit a story page and is not used. DOM is built
 * with createElement and textContent only; nothing here touches the network.
 */
import { hauntNode } from '../ui/haunt.js';
import { COLORS, LOOK } from '../ui/look.js';
import { SHELL_CSS } from '../ui/shell-css.js';
import { SETTLED, tickInterval } from '../ui/replay.js';
import type { ReplaySpeed } from '../ui/replay.js';
import { segmented } from '../ui/seg.js';
import { MONTH_CSS } from './css.js';
import { monthAsserts } from './asserts.js';
import type { MonthShown } from './asserts.js';
import { baselineLine } from './baseline.js';
import { openDialog } from './dialog.js';
import {
  fillDid,
  trendCounts,
  trendMeta,
  trendMoney,
  trendRule,
  trendState,
  trendStatus,
  trendingOk,
  trendBaselineLine,
  trendMoveLine,
  trendSummary,
} from './trending.js';
import type { TrendingData } from './trending.js';
import type { MonthDialog } from './dialog.js';
import { monthKeeperLine } from './keeper.js';
import {
  beforeNewsLine,
  clock,
  coverageLines,
  foundLine,
  ruleLines,
  dayLabel,
  fmtUsd,
  monthSummary,
  movedFirstLine,
  ms,
  seenAt,
  settledAfterData,
  settledBy,
  fillsLine,
  storyName,
  storyRecord,
  storySpan,
  verdictAt,
} from './lines.js';
import { ageLabel, notable, tradesOf, walletHeader, walletTrades, walletsOf } from './trades.js';
import type { MonthData, MonthMarket, MonthStory } from './types.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const SPEEDS: ReplaySpeed[] = [1, 5, 20];
const PLAY_PATH = 'M3 1.5v9l7-4.5z';
const PAUSE_PATH = 'M2.5 1.5h2.5v9H2.5zM7 1.5h2.5v9H7z';

/** A 12 px icon from one path. */
function icon(path: string): { svg: SVGSVGElement; path: SVGPathElement } {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', '12');
  svg.setAttribute('height', '12');
  svg.setAttribute('viewBox', '0 0 12 12');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVG_NS, 'path');
  p.setAttribute('d', path);
  p.setAttribute('fill', 'currentColor');
  svg.appendChild(p);
  return { svg, path: p };
}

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
function svgEl(name: string, attrs: Record<string, string> = {}, text?: string): SVGElement {
  const e = document.createElementNS(SVG_NS, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text !== undefined) e.textContent = text;
  return e;
}

const utc = (t: number): string => `${dayLabel(t)}, ${clock(t)} UTC`;
/** "$8.4M" for big sums, the shared dollar format below that. */
const bigUsd = (x: number): string =>
  x >= 1_000_000 ? `$${(x / 1_000_000).toFixed(1)}M` : fmtUsd(x);

export interface MonthBoard {
  /** Show a story by id. */
  select(id: string): void;
  /** Put the replay at position 0 to 200 (200 is the end of the story). */
  setPlayhead(p: number): void;
  playhead(): number;
  play(): void;
  pause(): void;
  isPlaying(): boolean;
  /** The id of the story on the page. */
  story(): string;
  /** Open the drawer of a wallet label, as a click on it does. */
  openWallet(wallet: string): void;
  /** Open the drawer of a story found by rule. */
  openTrend(id: string): void;
}

function injectStyles(root: HTMLElement): void {
  // The shared tokens and shell, then this page's own rules.
  if (root.ownerDocument.getElementById('omens-styles') !== null) return;
  const style = el('style');
  style.id = 'omens-styles';
  style.textContent = `${LOOK}\n${SHELL_CSS}\n${MONTH_CSS}`;
  root.ownerDocument.head.appendChild(style);
}

/** Why the totals say "toward" and not "on". */
const EXPLAIN = 'Buying YES or selling NO both move money toward YES.';
const capital = (w: string): string => `${w.charAt(0).toUpperCase()}${w.slice(1)}`;

export function mountMonth(
  root: HTMLElement,
  data: MonthData,
  trending: TrendingData | null = null,
): MonthBoard {
  injectStyles(root);
  while (root.firstChild) root.removeChild(root.firstChild);
  root.classList.add('omens-app', 'omens-app--month');

  // A link can name a story (#story=faa) or a wallet (#wallet=W73), which opens its drawer.
  const hashWallet = /^#wallet=(W\d+)$/.exec(location.hash)?.[1];
  const walletStory =
    hashWallet === undefined
      ? undefined
      : data.stories.find((s) => s.id === walletTrades(data, hashWallet)[0]?.storyId);
  let story =
    walletStory ??
    data.stories.find((s) => `#story=${s.id}` === location.hash) ??
    (data.stories[0] as MonthStory);
  let p = SETTLED;
  let timer = 0;
  let speed: ReplaySpeed = 1;
  let keeperOn = false;
  let openNews: string | null = null;
  /** The markets whose trades are shown, and the wallet drawer if one is open. */
  const openTrades = new Set<string>();
  let walletDialog: MonthDialog | null = null;

  const span = (): { start: number; end: number } => storySpan(story);
  const timeAt = (pos: number): number => {
    const s = span();
    return s.start + (pos / SETTLED) * (s.end - s.start);
  };
  const now = (): number => (p >= SETTLED ? Infinity : timeAt(p));
  /** The last moment on the page: the end of the story for the end of time. */
  const nowShown = (): number => (p >= SETTLED ? span().end : timeAt(p));

  // ── Top bar ──────────────────────────────────────────────────────────────
  const tick = el('header', 'tick');
  const brand = el('div', 'brand');
  const logo = document.createElementNS(SVG_NS, 'svg');
  logo.setAttribute('width', '20');
  logo.setAttribute('height', '20');
  logo.setAttribute('viewBox', '0 0 20 20');
  logo.setAttribute('aria-hidden', 'true');
  logo.appendChild(
    svgEl('circle', {
      cx: '10',
      cy: '10',
      r: '8.25',
      fill: 'none',
      stroke: COLORS.pumpkin,
      'stroke-width': '1.5',
    }),
  );
  logo.appendChild(svgEl('circle', { cx: '10', cy: '10', r: '3.5', fill: COLORS.pumpkin }));
  brand.append(logo, el('span', undefined, 'Omens · This month'));
  const kpis = el('dl', 'kpis');
  tick.append(brand, kpis);

  // ── Left rail ────────────────────────────────────────────────────────────
  const index = el('aside', 'index');
  index.setAttribute('aria-label', 'Stories');
  const web = el('div', 'cobweb');
  web.setAttribute('aria-hidden', 'true');
  web.appendChild(hauntNode('cobweb'));
  const tree = el('nav', 'tree');
  tree.setAttribute('aria-label', 'Stories this month');
  const storyButtons = new Map<string, HTMLButtonElement>();
  data.stories.forEach((s) => {
    const b = el('button');
    b.type = 'button';
    const settled = s.markets.filter((m) => settledBy(m, Infinity)).length;
    b.append(
      el('span', 'lbl', storyName(s)),
      el('span', 'g', `${settled.toString()} of ${s.markets.length.toString()} settled`),
    );
    b.addEventListener('click', () => select(s.id));
    tree.appendChild(b);
    storyButtons.set(s.id, b);
  });
  // How the stories were found, when a rule found them: one line and a "?" for the rules.
  const found = foundLine(data);
  const railTexts: string[] = [];
  const foundBox = el('div', 'month-found');
  if (found !== null) {
    const line = el('p', 'month-found-line', found);
    const help = el('button', 'month-help', '?');
    help.type = 'button';
    help.setAttribute('aria-label', 'How were these stories found?');
    help.setAttribute('aria-expanded', 'false');
    help.setAttribute('aria-controls', 'month-rules');
    line.append(' ', help);
    const rules = el('div', 'month-rules');
    rules.id = 'month-rules';
    rules.hidden = true;
    for (const r of ruleLines(data)) rules.appendChild(el('p', undefined, r));
    help.addEventListener('click', () => {
      rules.hidden = !rules.hidden;
      help.setAttribute('aria-expanded', rules.hidden ? 'false' : 'true');
    });
    foundBox.append(line, rules);
    railTexts.push(found, ...ruleLines(data));
  }
  // Found by rule: the stories the refresh found this month, each opening a drawer.
  const trendBox = el('section', 'month-trend');
  if (trending !== null && trending.stories.length > 0) {
    trendBox.setAttribute('aria-labelledby', 'month-trend-h');
    const h = el('h2', undefined, 'Found by rule');
    h.id = 'month-trend-h';
    const rule = el('p', 'month-trend-rule', trendRule(trending));
    const summary = trendSummary(trending);
    const list = el('div', 'month-trend-list');
    for (const s of trending.stories) {
      const b = el('button', 'month-trend-btn');
      b.type = 'button';
      b.dataset['trend'] = s.id;
      b.append(el('span', 'lbl', s.name), el('span', 'g', trendMeta(s)));
      b.addEventListener('click', () => openTrend(s.id, b));
      list.appendChild(b);
    }
    trendBox.append(
      h,
      rule,
      ...(summary === null ? [] : [el('p', 'month-trend-summary', summary)]),
      list,
    );
  } else trendBox.hidden = true;
  const coverage = coverageLines(data);
  const cov = el('div', 'month-coverage');
  if (coverage !== null)
    cov.append(
      el('p', 'month-cov-missing', coverage.missing),
      el('p', 'month-cov-why', coverage.why),
    );
  const asserts = el('section', 'asserts');
  asserts.setAttribute('aria-label', 'Asserts');
  const asHead = el('div', 'ph');
  const aok = el('span', 'rd');
  asHead.append(el('h2', undefined, 'Asserts'), aok);
  const al = el('ul', 'al');
  asserts.append(asHead, al);
  index.append(web, tree, trendBox, foundBox, cov, asserts);

  // ── Story page ───────────────────────────────────────────────────────────
  const main = el('main', 'board month-board');
  const page = el('article', 'month-story');
  main.appendChild(page);

  // ── Replay bar ───────────────────────────────────────────────────────────
  const bar = el('div', 'scrub');
  const playBtn = el('button', 'play');
  playBtn.type = 'button';
  playBtn.setAttribute('aria-label', 'Play replay');
  const playIcon = icon(PLAY_PATH);
  playBtn.appendChild(playIcon.svg);
  const stepBtn = el('button', 'ib');
  stepBtn.type = 'button';
  stepBtn.setAttribute('aria-label', 'Step forward');
  stepBtn.appendChild(icon('M2 1.5v9l6-4.5zM9 1.5h1.5v9H9z').svg);
  const track = el('div', 'track');
  const ticks = el('div', 'ticks');
  const scrub = el('input');
  scrub.type = 'range';
  scrub.min = '0';
  scrub.max = String(SETTLED);
  scrub.step = '1';
  scrub.value = String(SETTLED);
  scrub.setAttribute('aria-label', 'Replay time');
  track.append(ticks, scrub);
  const whenEl = el('span', 'when');
  const speedSeg = segmented<ReplaySpeed>(
    'Replay speed',
    SPEEDS.map((s) => [`${s.toString()}×`, s] as [string, ReplaySpeed]),
    1,
    (s) => {
      speed = s;
      if (timer !== 0) {
        stop();
        play();
      }
    },
  );
  bar.append(playBtn, stepBtn, track, whenEl, speedSeg.el);

  const foot = el('footer', 'foot');
  const r = data.rules;
  foot.append(
    el(
      'span',
      undefined,
      `A fill counts at ${fmtUsd(r.fillMinUsd)} or more · a wallet is fresh when its first Polymarket activity was within ${r.freshDays.toString()} days before the fill · ${r.windowHours.toString()} h before the news`,
    ),
    el('span', 'sp'),
    el(
      'span',
      undefined,
      'Wallets are labelled W1, W2…; no address is stored. Times are rounded to the hour and dollars to $10.',
    ),
    el('span', undefined, EXPLAIN),
    el('span', undefined, 'Signals, not advice'),
  );

  root.append(tick, index, main, bar, foot);

  // ── Replay ───────────────────────────────────────────────────────────────
  function stop(): void {
    window.clearInterval(timer);
    const was = timer !== 0;
    timer = 0;
    if (was) paintBar();
  }
  function play(): void {
    if (timer !== 0) {
      stop();
      return;
    }
    if (p >= SETTLED) p = 0;
    keeperOn = true;
    timer = window.setInterval(() => {
      if (p >= SETTLED) {
        stop();
        paint();
        return;
      }
      p += 1;
      paint();
    }, tickInterval(speed));
    paint();
  }
  playBtn.addEventListener('click', play);
  stepBtn.addEventListener('click', () => {
    stop();
    p = Math.min(SETTLED, p + 1);
    paint();
  });
  scrub.addEventListener('input', () => {
    stop();
    p = Number(scrub.value);
    paint();
  });

  function paintBar(): void {
    scrub.value = String(p);
    scrub.style.setProperty('--pct', `${((p / SETTLED) * 100).toString()}%`);
    whenEl.textContent = utc(nowShown());
    playBtn.setAttribute('aria-label', timer !== 0 ? 'Pause replay' : 'Play replay');
    playBtn.dataset['playing'] = timer !== 0 ? 'true' : 'false';
    playIcon.path.setAttribute('d', timer !== 0 ? PAUSE_PATH : PLAY_PATH);
    // News ticks, at each first-seen time.
    ticks.textContent = '';
    const s = span();
    for (const n of story.news) {
      if (n.firstSeen === null) continue;
      // A news item before the first hour or after the last one of the story has no place on the bar.
      const at = ms(n.firstSeen);
      if (at < s.start || at > s.end) continue;
      const i = el('i');
      i.style.left = `${(((at - s.start) / (s.end - s.start)) * 100).toString()}%`;
      ticks.appendChild(i);
    }
  }

  // ── Chart ────────────────────────────────────────────────────────────────
  // Drawn in CSS pixels at the width it is shown at, so a 12 px label is 12 px on a phone too.
  const ROW = 13;
  /** A label's width at 11 px, near enough to keep two from overlapping. */
  const labelWidth = (label: string): number => label.length * 6.1;

  function chart(t: number): { svg: SVGSVGElement; shown: string[]; notes: string[] } {
    const s = span();
    const W = Math.max(300, Math.round(page.clientWidth || 900));
    const L = 46;
    const R = W - 20;
    const x = (tm: number): number => L + ((tm - s.start) / (s.end - s.start)) * (R - L);
    const inDomain = (tm: number): boolean => tm >= s.start && tm <= s.end;

    // News marks that can be drawn now, and the row each label goes on so none overlaps.
    const marks = story.news
      .filter((n) => n.firstSeen !== null && ms(n.firstSeen) <= t && inDomain(ms(n.firstSeen)))
      .map((n) => ({ n, nx: x(ms(n.firstSeen as string)) }))
      .sort((a1, b1) => a1.nx - b1.nx);
    const rowEnds: number[] = [];
    const placed = marks.map(({ n, nx }) => {
      const w = labelWidth(n.label);
      const flip = nx + 5 + w > R;
      const from = flip ? nx - 5 - w : nx + 5;
      let row = rowEnds.findIndex((end) => end + 6 < from);
      if (row < 0) row = rowEnds.length;
      rowEnds[row] = from + w;
      return { n, nx, flip, row };
    });
    const rows = Math.max(1, rowEnds.length);
    const compact = W < 600;
    const PRICE_TOP = 20 + rows * ROW;
    const PRICE_H = compact ? 130 : 170;
    const PRICE_BOT = PRICE_TOP + PRICE_H;
    const BAR_HALF = compact ? 40 : 52;
    const BAR_MID = PRICE_BOT + 34 + BAR_HALF;
    const H = BAR_MID + BAR_HALF + 22;

    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W.toString()} ${H.toString()}`);
    svg.setAttribute('class', 'month-chart');
    svg.setAttribute('role', 'img');
    svg.setAttribute(
      'aria-label',
      `${story.title}. Hourly price of each market, with new-wallet fills toward YES above the axis and toward NO below. News is marked where it was first seen.`,
    );
    // Price axis.
    const maxP = Math.max(
      0.1,
      Math.ceil(Math.max(0, ...story.markets.flatMap((m) => m.hourly.map((h) => h.p ?? 0))) * 20) /
        20,
    );
    const y = (pr: number): number => PRICE_BOT - (pr / maxP) * (PRICE_BOT - PRICE_TOP);
    for (const frac of [0, 0.5, 1]) {
      const v = maxP * frac;
      svg.appendChild(
        svgEl('line', {
          x1: L.toString(),
          x2: R.toString(),
          y1: y(v).toFixed(1),
          y2: y(v).toFixed(1),
          class: 'month-grid',
        }),
      );
      svg.appendChild(
        svgEl(
          'text',
          {
            x: (L - 6).toString(),
            y: (y(v) + 4).toFixed(1),
            class: 'month-axis',
            'text-anchor': 'end',
          },
          `${Math.round(v * 100).toString()}%`,
        ),
      );
    }
    // Prices, up to the playhead only.
    story.markets.forEach((m, i) => {
      let seg: string[] = [];
      const flush = (): void => {
        if (seg.length > 1)
          svg.appendChild(
            svgEl('polyline', {
              points: seg.join(' '),
              class: `month-line month-line--${(i % 5).toString()}`,
              fill: 'none',
              'data-market': m.id,
            }),
          );
        else if (seg.length === 1) {
          const [cx, cy] = (seg[0] as string).split(',');
          svg.appendChild(
            svgEl('circle', {
              cx: cx ?? '0',
              cy: cy ?? '0',
              r: '1.6',
              class: `month-dot month-dot--${(i % 5).toString()}`,
            }),
          );
        }
        seg = [];
      };
      for (const h of m.hourly) {
        const tm = ms(h.t);
        if (tm > t) break;
        if (h.p === null) flush();
        else seg.push(`${x(tm).toFixed(1)},${y(h.p).toFixed(1)}`);
      }
      flush();
    });
    // New-wallet fills by hour, all of the story's markets: toward YES above the axis, toward NO below.
    const byHour = new Map<number, { yes: number; no: number }>();
    for (const m of story.markets) {
      for (const h of m.hourly) {
        const tm = ms(h.t);
        if (tm > t) continue;
        const cur = byHour.get(tm) ?? { yes: 0, no: 0 };
        cur.yes += h.freshYes;
        cur.no += h.freshNo;
        byHour.set(tm, cur);
      }
    }
    const maxBar = Math.max(1, ...[...byHour.values()].flatMap((v) => [v.yes, v.no]));
    svg.appendChild(
      svgEl('line', {
        x1: L.toString(),
        x2: R.toString(),
        y1: BAR_MID.toString(),
        y2: BAR_MID.toString(),
        class: 'month-axisline',
      }),
    );
    const barW = Math.max(1.2, ((R - L) / Math.max(1, (s.end - s.start) / 3_600_000)) * 0.9);
    for (const [tm, v] of byHour) {
      for (const [side, amount] of [
        ['yes', v.yes],
        ['no', v.no],
      ] as const) {
        if (amount <= 0) continue;
        // The scale is a square root, so a few small bets show beside one big one.
        const h = Math.max(1.5, Math.sqrt(amount / maxBar) * BAR_HALF);
        const rect = svgEl('rect', {
          x: (x(tm) - barW / 2).toFixed(1),
          width: barW.toFixed(1),
          y: (side === 'yes' ? BAR_MID - h : BAR_MID).toFixed(1),
          height: h.toFixed(1),
          class: `month-bar month-bar--${side}`,
        });
        rect.appendChild(
          svgEl(
            'title',
            {},
            `${utc(tm)}: new-wallet fills moved ${fmtUsd(amount)} toward ${side.toUpperCase()}`,
          ),
        );
        svg.appendChild(rect);
      }
    }
    svg.appendChild(
      svgEl(
        'text',
        {
          x: (L - 6).toString(),
          y: (BAR_MID - BAR_HALF + 8).toString(),
          class: 'month-axis',
          'text-anchor': 'end',
        },
        'YES',
      ),
    );
    svg.appendChild(
      svgEl(
        'text',
        {
          x: (L - 6).toString(),
          y: (BAR_MID + BAR_HALF).toString(),
          class: 'month-axis',
          'text-anchor': 'end',
        },
        'NO',
      ),
    );
    svg.appendChild(
      svgEl(
        'text',
        { x: L.toString(), y: (H - 6).toString(), class: 'month-axis' },
        dayLabel(s.start),
      ),
    );
    svg.appendChild(
      svgEl(
        'text',
        { x: R.toString(), y: (H - 6).toString(), class: 'month-axis', 'text-anchor': 'end' },
        dayLabel(s.end),
      ),
    );
    // Markets that settle after the data ends, said at the right edge once they have.
    const notes = t >= s.end && p >= SETTLED ? settledAfterData(story) : [];
    notes.forEach((note, i) => {
      svg.appendChild(
        svgEl(
          'text',
          {
            x: R.toString(),
            y: (PRICE_BOT + 16 + i * ROW).toString(),
            class: 'month-settled-note',
            'text-anchor': 'end',
          },
          note,
        ),
      );
    });
    // A price that jumped before the press.
    for (const m of story.markets) {
      const a = m.anchor;
      if (a?.kind !== 'price' || ms(a.at) > t || !inDomain(ms(a.at))) continue;
      const ax = x(ms(a.at));
      const g = svgEl('g', { class: 'month-anchor', 'data-market': m.id });
      g.appendChild(
        svgEl('line', {
          x1: ax.toFixed(1),
          x2: ax.toFixed(1),
          y1: PRICE_TOP.toString(),
          y2: (BAR_MID + BAR_HALF).toString(),
        }),
      );
      const flip = ax + 4 + labelWidth('price jumped') > R;
      g.appendChild(
        svgEl(
          'text',
          {
            x: (flip ? ax - 4 : ax + 4).toFixed(1),
            y: (PRICE_TOP + 12).toString(),
            'text-anchor': flip ? 'end' : 'start',
          },
          'price jumped',
        ),
      );
      g.appendChild(
        svgEl(
          'title',
          {},
          `${m.question}: the price jumped ${Math.round(a.moveRule * 100).toString()} points at ${utc(ms(a.at))}`,
        ),
      );
      svg.appendChild(g);
    }
    // News, only from the moment it is first seen.
    const shown: string[] = [];
    for (const { n, nx, flip, row } of placed) {
      const g = svgEl('g', {
        class: `month-news${openNews === n.id ? ' month-news--open' : ''}`,
        tabindex: '0',
        role: 'button',
        'aria-label': `News: ${n.label}, first seen ${utc(ms(n.firstSeen as string))}. Show the source.`,
        'data-news': n.id,
      });
      g.appendChild(
        svgEl('line', {
          x1: nx.toFixed(1),
          x2: nx.toFixed(1),
          y1: (12 + row * ROW).toString(),
          y2: (BAR_MID + BAR_HALF).toString(),
        }),
      );
      g.appendChild(
        svgEl(
          'text',
          {
            x: (flip ? nx - 5 : nx + 5).toFixed(1),
            y: (12 + row * ROW).toString(),
            'text-anchor': flip ? 'end' : 'start',
          },
          n.label,
        ),
      );
      g.appendChild(
        svgEl('rect', {
          x: (nx - 7).toFixed(1),
          y: '2',
          width: '14',
          height: (BAR_MID + BAR_HALF).toString(),
          class: 'month-hit',
        }),
      );
      const open = (): void => {
        openNews = openNews === n.id ? null : n.id;
        paint();
        page.querySelector<HTMLElement>(`[data-news="${CSS.escape(n.id)}"]`)?.focus();
      };
      g.addEventListener('click', open);
      g.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open();
        }
      });
      svg.appendChild(g);
      shown.push(`${story.id}:${n.id}`);
    }
    // The playhead.
    if (t !== Infinity && t < s.end) {
      svg.appendChild(
        svgEl('line', {
          x1: x(t).toFixed(1),
          x2: x(t).toFixed(1),
          y1: PRICE_TOP.toString(),
          y2: (BAR_MID + BAR_HALF).toString(),
          class: 'month-playhead',
        }),
      );
    }
    return { svg, shown, notes };
  }

  // ── What "toward YES" means ──────────────────────────────────────────────
  let explainOpen = false;
  /** A small "?" that shows or hides the one-line explainer. */
  function helpButton(where: string): HTMLButtonElement {
    const b = el('button', 'month-help', '?');
    b.type = 'button';
    b.dataset['help'] = where;
    b.setAttribute('aria-label', 'What does “toward YES” mean?');
    b.setAttribute('aria-expanded', explainOpen ? 'true' : 'false');
    b.setAttribute('aria-controls', 'month-explain');
    b.addEventListener('click', () => {
      explainOpen = !explainOpen;
      paint();
      root.querySelector<HTMLElement>(`[data-help="${where}"]`)?.focus();
    });
    return b;
  }

  // ── Trades and wallets ───────────────────────────────────────────────────
  /** A wallet label that opens its drawer. */
  function walletButton(wallet: string): HTMLButtonElement {
    const b = el('button', 'month-wallet', wallet);
    b.type = 'button';
    b.dataset['wallet'] = wallet;
    b.setAttribute('aria-label', `Show all fills by wallet ${wallet}`);
    b.addEventListener('click', () => openWallet(wallet, b));
    return b;
  }

  /** The "Show the n trades" toggle and the trades under it, oldest first. */
  function tradesBlock(
    m: MonthMarket,
    trades: ReturnType<typeof tradesOf>,
    t: number,
    texts: string[],
  ): HTMLElement {
    const block = el('div', 'month-trades-block');
    const open = openTrades.has(m.id);
    const panelId = `trades-${m.id}`;
    const toggle = el(
      'button',
      'month-trades-toggle',
      `${open ? 'Hide' : 'Show'} the ${trades.length.toString()} ${trades.length === 1 ? 'new-wallet fill' : 'new-wallet fills'}`,
    );
    toggle.type = 'button';
    toggle.dataset['trades'] = m.id;
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    toggle.setAttribute('aria-controls', panelId);
    toggle.addEventListener('click', () => {
      if (openTrades.has(m.id)) openTrades.delete(m.id);
      else openTrades.add(m.id);
      paint();
      page.querySelector<HTMLElement>(`[data-trades="${CSS.escape(m.id)}"]`)?.focus();
    });
    texts.push(toggle.textContent ?? '');
    const panel = el('div', 'month-trades');
    panel.id = panelId;
    panel.hidden = !open;
    if (open) panel.appendChild(tradesTable(m, trades, t));
    block.append(toggle, panel);
    return block;
  }

  function tradesTable(
    m: MonthMarket,
    trades: ReturnType<typeof tradesOf>,
    t: number,
  ): HTMLElement {
    const table = el('table', 'evx-table month-trade-table');
    table.appendChild(el('caption', 'evx-sr', `New-wallet fills on ${m.question}, oldest first`));
    const hr = el('tr');
    for (const [label, cls] of [
      ['What was done', ''],
      ['Dollars', 'r'],
      ['Toward', ''],
      ['Time', ''],
      ['Wallet', ''],
      ['Wallet age', ''],
      ['', ''],
    ] as const) {
      const th = el('th', cls === '' ? undefined : cls, label);
      th.scope = 'col';
      if (label === '') th.setAttribute('aria-label', 'Before the news');
      hr.appendChild(th);
    }
    const thead = el('thead');
    thead.appendChild(hr);
    const tb = el('tbody');
    const seen = seenAt(story, m);
    // Groups say which trades fell in the 72 h before the news, once the news has been seen.
    const grouped =
      m.anchor !== null && seen !== null && seen <= t && trades.some((x) => x.beforeNews);
    let group = '';
    for (const x of trades) {
      if (grouped) {
        const g = x.beforeNews
          ? 'Before the news'
          : ms(x.t) < ms((m.anchor as NonNullable<typeof m.anchor>).at)
            ? 'Earlier'
            : 'After';
        if (g !== group) {
          group = g;
          const gr = el('tr', 'month-trade-group');
          const th = el('th', undefined, g);
          th.colSpan = 7;
          th.scope = 'colgroup';
          gr.appendChild(th);
          tb.appendChild(gr);
        }
      }
      const tr = el(
        'tr',
        grouped && x.beforeNews ? 'month-trade month-trade--before' : 'month-trade',
      );
      const w = el('td', 'w-wallet');
      w.appendChild(walletButton(x.wallet));
      const mark = el('td', 'month-trade-mark w-before');
      if (grouped && x.beforeNews) {
        mark.textContent = 'Before the news';
        mark.title = 'In the 72 hours before the news';
      } else mark.className = 'month-trade-mark w-before w-before--no';
      // The cells are in the order a screen reader should say them; the grid places the time.
      tr.append(
        el('td', 'w-did', `${capital(x.action)} ${x.shares}`),
        el('td', 'r w-usd', fmtUsd(x.usd)),
        el('td', 'month-quiet w-toward', `→ ${x.side}`),
        el('td', 'w-time', utc(ms(x.t))),
        w,
        el('td', 'w-age', ageLabel(x.walletAgeHours)),
        mark,
      );
      tb.appendChild(tr);
    }
    table.append(thead, tb);
    const wrap = el('div', 'evx-scroll');
    wrap.tabIndex = 0;
    wrap.setAttribute('role', 'region');
    wrap.setAttribute('aria-label', `Fills on ${m.question}`);
    wrap.appendChild(table);
    return wrap;
  }

  /** A story found by rule, in a drawer: its markets, where new money went, and why there is no window yet. */
  function openTrend(id: string, opener: HTMLElement | null): void {
    const s = trending?.stories.find((x) => x.id === id);
    if (trending === null || s === undefined) return;
    walletDialog?.close();
    try {
      history.replaceState(null, '', `${location.pathname}${location.search}#trend=${s.id}`);
    } catch {
      // a sandboxed frame may refuse
    }
    walletDialog = openDialog({
      host: root,
      title: s.name,
      closeName: `Close ${s.name}`,
      opener,
      openerSelector: `.month-trend-btn[data-trend="${s.id}"]`,
      onClose: () => {
        walletDialog = null;
        try {
          history.replaceState(
            null,
            '',
            `${location.pathname}${location.search}#story=${story.id}`,
          );
        } catch {
          // a sandboxed frame may refuse
        }
      },
      fill: (body) => {
        body.classList.add('trend-body');
        body.append(
          el('p', 'trend-title', s.title),
          el('p', 'trend-status', trendStatus(trending)),
        );
        for (const m of s.markets) {
          const card = el('section', 'trend-market');
          const q = el('h3');
          const a = el('a', undefined, m.question);
          a.href = m.url;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          q.appendChild(a);
          card.append(
            q,
            el(
              'p',
              'trend-counts',
              `Opened ${dayLabel(ms(m.opened))} · ${trendCounts(m, trending.window.days)}`,
            ),
            ...(() => {
              // Measured before the first big price move, as the hand-checked markets are before the news.
              const move = trendMoveLine(m);
              const base = trendBaselineLine(m);
              return [
                ...(move === null ? [] : [el('p', 'trend-move', move)]),
                ...(base === null ? [] : [el('p', 'trend-baseline', base)]),
              ];
            })(),
            el(
              'p',
              'trend-money',
              trendMoney(m, 'priceMove' in m ? trending.window.days : undefined),
            ),
            el('p', 'trend-state', trendState(m)),
          );
          if (m.largest.length > 0) {
            const ul = el('ul', 'trend-largest');
            ul.setAttribute('aria-label', 'Largest new-wallet fills');
            for (const f of m.largest) {
              const li = el('li');
              li.append(
                el('span', 'w-did', fillDid(f)),
                el(
                  'span',
                  'month-quiet',
                  ` · ${f.wallet} · ${utc(ms(f.t))} · wallet age ${ageLabel(f.walletAgeHours)}`,
                ),
              );
              ul.appendChild(li);
            }
            card.append(el('p', 'trend-largest-h', 'Largest new-wallet fills'), ul);
          }
          body.appendChild(card);
        }
        body.appendChild(el('p', 'trend-rule', trending.rules.stories));
      },
    });
  }

  /** Every fill a wallet label made on the board, in a drawer. */
  function openWallet(wallet: string, opener: HTMLElement | null): void {
    const header = walletHeader(data, wallet);
    if (header === null) return;
    walletDialog?.close();
    try {
      history.replaceState(null, '', `${location.pathname}${location.search}#wallet=${wallet}`);
    } catch {
      // a sandboxed frame may refuse
    }
    walletDialog = openDialog({
      host: root,
      title: `Wallet ${wallet}`,
      closeName: `Close the fills of wallet ${wallet}`,
      opener,
      openerSelector: `.month-wallet[data-wallet="${wallet}"]`,
      onClose: () => {
        walletDialog = null;
        try {
          history.replaceState(
            null,
            '',
            `${location.pathname}${location.search}#story=${story.id}`,
          );
        } catch {
          // a sandboxed frame may refuse
        }
      },
      fill: (body) => {
        body.appendChild(el('p', 'evx-count month-wallet-header', header));
        const table = el('table', 'evx-table month-wallet-table');
        table.appendChild(el('caption', 'evx-sr', `All fills by wallet ${wallet}, oldest first`));
        const hr = el('tr');
        for (const [label, cls] of [
          ['What was done', ''],
          ['Dollars', 'r'],
          ['Toward', ''],
          ['Time', ''],
          ['Story', ''],
          ['Market', ''],
          ['Wallet age', ''],
          ['Before the news', ''],
        ] as const) {
          const th = el('th', cls === '' ? undefined : cls, label);
          th.scope = 'col';
          hr.appendChild(th);
        }
        const thead = el('thead');
        thead.appendChild(hr);
        const tb = el('tbody');
        for (const x of walletTrades(data, wallet)) {
          const st = data.stories.find((y) => y.id === x.storyId) as MonthStory;
          const mk = st.markets.find((y) => y.id === x.marketId) as MonthMarket;
          // On the story being replayed, say nothing about the news before it is first seen.
          const seen = seenAt(st, mk);
          const known = st.id !== story.id || seen === null || seen <= now();
          tb.appendChild(
            (() => {
              const tr = el('tr');
              tr.append(
                el('td', 'w-did', `${capital(x.action)} ${x.shares}`),
                el('td', 'r w-usd', fmtUsd(x.usd)),
                el('td', 'month-quiet w-toward', `→ ${x.side}`),
                el('td', 'w-time', utc(ms(x.t))),
                el('td', 'w-story', storyName(st)),
                el('td', 'w-market', x.question),
                el('td', 'w-age', ageLabel(x.walletAgeHours)),
                el(
                  'td',
                  known && mk.anchor !== null && x.beforeNews
                    ? 'w-before'
                    : 'w-before w-before--no',
                  known && mk.anchor !== null ? (x.beforeNews ? 'Before the news' : 'No') : '—',
                ),
              );
              return tr;
            })(),
          );
        }
        table.append(thead, tb);
        const wrap = el('div', 'evx-scroll');
        wrap.tabIndex = 0;
        wrap.setAttribute('role', 'region');
        wrap.setAttribute('aria-label', `Fills by wallet ${wallet}`);
        wrap.appendChild(table);
        body.appendChild(wrap);
      },
    });
  }

  // ── The page for one story ───────────────────────────────────────────────
  function paintStory(): MonthShown {
    const t = now();
    page.textContent = '';
    const texts: string[] = [...railTexts];
    const say = (e: HTMLElement, text: string): HTMLElement => {
      e.textContent = text;
      texts.push(text);
      return e;
    };
    page.appendChild(say(el('p', 'month-summary'), monthSummary(data)));
    const explainRow = el('p', 'month-explain-row');
    const note = say(el('span', 'month-explain'), EXPLAIN);
    note.id = 'month-explain';
    note.hidden = !explainOpen;
    explainRow.append(helpButton('page'), note);
    page.appendChild(explainRow);
    page.appendChild(say(el('h2', 'month-title'), story.title));

    const { svg, shown, notes } = chart(t);
    texts.push(...notes);
    const fig = el('figure', 'month-figure');
    // The key: which line is which market, and what the bars are.
    const legend = el('div', 'month-legend');
    story.markets.forEach((m, i) => {
      const item = el('span', `month-key month-key--${(i % 5).toString()}`);
      item.textContent = m.question;
      legend.appendChild(item);
    });
    legend.append(
      say(el('span', 'month-key month-key--yes'), 'New-wallet fills toward YES (above the axis)'),
      say(el('span', 'month-key month-key--no'), 'toward NO (below)'),
    );
    fig.append(legend, svg);
    page.appendChild(fig);

    // The source of a news item, when its mark is pressed.
    const open = story.news.find(
      (n) => n.id === openNews && n.firstSeen !== null && ms(n.firstSeen) <= t,
    );
    if (open?.source != null) {
      const card = el('div', 'month-source');
      card.setAttribute('role', 'region');
      card.setAttribute('aria-label', `Source for ${open.label}`);
      const head = el('p', 'month-source-head');
      head.append(
        el('b', undefined, open.label),
        ` · first seen ${utc(ms(open.firstSeen as string))}`,
      );
      texts.push(`${open.label} first seen`);
      const title = el('p', 'month-source-title', open.source.title);
      const a = el('a', undefined, `Open the source: ${open.source.domain}`);
      a.href = open.source.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      const close = el('button', 'month-source-close', 'Close');
      close.type = 'button';
      close.addEventListener('click', () => {
        openNews = null;
        paint();
      });
      card.append(head, title, a, close);
      texts.push(open.source.title, open.source.domain);
      page.appendChild(card);
    }

    // News with no first-seen time is never drawn; the page says only that.
    if (story.news.some((n) => n.firstSeen === null)) {
      page.appendChild(
        say(
          el('p', 'month-note'),
          "GDELT has no first-seen time for this story's news, so the chart can't mark it.",
        ),
      );
    }

    // Markets that moved before the press, once GDELT has seen the news.
    for (const m of story.markets) {
      const line = movedFirstLine(m);
      if (line !== null && m.anchor?.gdeltAt != null && ms(m.anchor.gdeltAt) <= t) {
        const p1 = el('p', 'month-finding');
        p1.append(el('b', undefined, `${m.question} `), line);
        texts.push(m.question, line);
        page.appendChild(p1);
      }
    }

    // Each market: what new wallets did before the news, and how it settled.
    const settledShown: string[] = [];
    const list = el('div', 'month-markets');
    story.markets.forEach((m, i) => {
      const card = el('section', 'month-market');
      card.dataset['market'] = m.id;
      const q = el('h3');
      const key = el('span', `month-swatch month-swatch--${(i % 5).toString()}`);
      key.setAttribute('aria-hidden', 'true');
      const link = el('a', undefined, m.question);
      link.href = m.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      q.append(key, link);
      texts.push(m.question);
      const meta = `Opened ${dayLabel(ms(m.opened))} · ${bigUsd(m.volumeUsd)} traded · ${fillsLine(m)}`;
      card.append(q, say(el('p', 'month-meta'), meta));
      const seen = seenAt(story, m);
      if (seen === null || seen <= t) {
        card.appendChild(say(el('p', 'month-before'), beforeNewsLine(m, story)));
        const base = baselineLine(m);
        if (base !== null) card.appendChild(say(el('p', 'month-baseline'), base));
      }
      const verdict = verdictAt(m, story, t);
      card.appendChild(say(el('p', 'month-verdict'), verdict));
      if (verdict.includes('It settled')) settledShown.push(m.id);
      const trades = tradesOf(m, t);
      if (trades.length > 0) card.appendChild(tradesBlock(m, trades, t, texts));
      list.appendChild(card);
    });
    page.appendChild(list);

    // What stands out: patterns in the trades, each linked to its wallet. Only once the news is seen.
    const standout = notable(story, data).filter((n) => n.at === null || n.at <= t);
    if (standout.length > 0) {
      const box = el('section', 'month-notable');
      box.appendChild(say(el('h3'), 'What stands out'));
      const ul = el('ul');
      for (const n of standout) {
        const li = el('li');
        li.append(say(el('span'), n.text), ' ', walletButton(n.wallet));
        ul.appendChild(li);
      }
      box.appendChild(ul);
      page.appendChild(box);
    }

    // The record: the Keeper while it plays, the record otherwise.
    const rec = storyRecord(story, t);
    const record = el('div', 'month-record');
    const state = el('span', 'pill month-state', rec.state);
    const candle = hauntNode('candle');
    candle.setAttribute('class', 'month-candle');
    candle.setAttribute('aria-hidden', 'true');
    record.append(candle, state);
    const speaking = timer !== 0 || (keeperOn && p >= SETTLED);
    if (speaking) {
      const line = monthKeeperLine(story, t);
      const k = el('p', 'cell-keeper month-keeper');
      const ghost = hauntNode('ghost');
      ghost.setAttribute('aria-hidden', 'true');
      k.append(ghost, el('span', undefined, line));
      k.setAttribute('role', 'status');
      texts.push(line);
      record.appendChild(k);
    } else {
      for (const line of rec.lines) record.appendChild(say(el('p', 'month-record-line'), line));
    }
    page.appendChild(record);
    return { news: shown, settledShown, texts };
  }

  // ── The top bar numbers and the asserts ──────────────────────────────────
  function paintKpis(): void {
    kpis.textContent = '';
    const t = now();
    const settled = story.markets.filter((m) => settledBy(m, t)).length;
    let yes = 0;
    let no = 0;
    for (const m of story.markets) {
      if (m.beforeNews !== null) {
        yes += m.beforeNews.freshYes72h;
        no += m.beforeNews.freshNo72h;
      }
    }
    const items: Array<[string, string, string]> = [
      ['Markets', story.markets.length.toString(), 'The markets in this story.'],
      [
        'Settled',
        `${settled.toString()} of ${story.markets.length.toString()}`,
        'How many have settled by the time shown.',
      ],
      [
        'New-wallet fills before the news',
        `${fmtUsd(yes)} toward YES · ${fmtUsd(no)} toward NO`,
        'New-wallet fills in the 72 hours before the news, across the story’s markets. Buying YES or selling NO both move money toward YES.',
      ],
    ];
    for (const [label, value, tip] of items) {
      const d = el('div');
      d.title = tip;
      d.append(el('dt', undefined, label), el('dd', undefined, value));
      if (label.startsWith('New-wallet')) d.appendChild(helpButton('kpi'));
      kpis.appendChild(d);
    }
  }

  function paintAsserts(shown: MonthShown): void {
    const results = monthAsserts(data, now(), shown);
    if (trending !== null)
      results.push({
        label: 'Trending fills sum to their totals',
        pass: trendingOk(trending),
        count: trending.stories.reduce((n, s) => n + s.markets.length, 0),
      });
    al.textContent = '';
    for (const res of results) {
      const li = el('li');
      if (!res.pass) li.className = 'bad';
      li.append(
        el('span', 'mk', res.pass ? '✓' : '✗'),
        el('span', undefined, res.label),
        el('b', undefined, res.count.toLocaleString('en-US')),
      );
      al.appendChild(li);
    }
    aok.textContent = `${results.filter((x) => x.pass).length.toString()} / ${results.length.toString()}`;
  }

  /** The width the chart was last drawn at. */
  let drawnWidth = 0;
  function paint(): void {
    paintAll();
    drawnWidth = page.clientWidth || 0;
  }
  function paintAll(): void {
    const shown = paintStory();
    paintBar();
    paintKpis();
    paintAsserts(shown);
    for (const [id, b] of storyButtons) {
      if (id === story.id) b.setAttribute('aria-current', 'location');
      else b.removeAttribute('aria-current');
      b.classList.toggle('cur', id === story.id);
    }
  }

  function select(id: string): void {
    const next = data.stories.find((s) => s.id === id);
    if (next === undefined) return;
    stop();
    walletDialog?.close();
    story = next;
    p = SETTLED;
    keeperOn = false;
    openNews = null;
    try {
      history.replaceState(null, '', `${location.pathname}${location.search}#story=${id}`);
    } catch {
      // a sandboxed frame may refuse
    }
    paint();
  }

  // The chart is drawn at the width it is shown at, so draw it again when that changes.
  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      if (Math.abs((page.clientWidth || 0) - drawnWidth) > 8) paint();
    }, 120);
  });
  paint();
  if (hashWallet !== undefined && walletsOf(data).includes(hashWallet))
    openWallet(hashWallet, null);
  const hashTrend = /^#trend=([a-z0-9-]+)$/.exec(location.hash)?.[1];
  if (hashTrend !== undefined) openTrend(hashTrend, null);
  return {
    select,
    setPlayhead(pos) {
      stop();
      p = Math.max(0, Math.min(SETTLED, pos));
      paint();
    },
    playhead: () => p,
    play,
    pause: stop,
    isPlaying: () => timer !== 0,
    story: () => story.id,
    openWallet: (wallet) => {
      if (walletsOf(data).includes(wallet)) openWallet(wallet, null);
    },
    openTrend: (id) => openTrend(id, null),
  };
}
