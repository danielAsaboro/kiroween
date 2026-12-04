// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { evidenceRows } from '../evidence/evidence.js';
import { parseBoardData } from '../grader/parse.js';
import { createEvidence } from './evidence-ui.js';
import type { EvidenceApi } from './evidence-ui.js';

const data = parseBoardData(
  JSON.parse(
    readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), '../../../fixtures/omens/board-data.json'),
      'utf8',
    ),
  ) as unknown,
);

const keydown = (target: Element, key: string, init: KeyboardEventInit = {}): KeyboardEvent => {
  const ev = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(ev);
  return ev;
};

describe('evidence dialogs', () => {
  let host: HTMLElement;
  let opener: HTMLButtonElement;
  let api: EvidenceApi;
  let written: string[];

  beforeEach(() => {
    history.replaceState(null, '', '/app-one/');
    document.body.innerHTML =
      '<div id="root"><main id="board"><button id="before">before</button></main></div>';
    host = document.getElementById('root') as HTMLElement;
    opener = document.createElement('button');
    opener.textContent = '14 hits';
    host.querySelector('main')?.appendChild(opener);
    written = [];
    api = createEvidence({
      data,
      host,
      boardUrl: () => 'https://example.test/app-one/',
      writeText: (t) => {
        written.push(t);
        return Promise.resolve();
      },
    });
    opener.focus();
  });
  afterEach(() => {
    api.closeAll();
  });

  const dialog = (): HTMLElement | null =>
    document.querySelector('.evx-backdrop, .evx-back:not([inert]) .evx-dlg');

  it('opens a drawer with exactly the rows of one count, the rule and the count in its header', () => {
    api.openDrawer('tankers', 'hit', opener);
    const dlg = dialog() as HTMLElement;
    expect(dlg.getAttribute('role')).toBe('dialog');
    expect(dlg.getAttribute('aria-modal')).toBe('true');
    const title = document.getElementById(dlg.getAttribute('aria-labelledby') ?? '');
    expect(title?.textContent).toBe('Tankers: 14 hits');
    expect(dlg.querySelector('.evx-rule')?.textContent).toBe(data.tells['tankers']?.rule);
    const rows = [...dlg.querySelectorAll('tbody tr')];
    expect(rows).toHaveLength(14);
    expect(rows).toHaveLength(evidenceRows(data, 'tankers', 'hit').length);
    const first = rows[0] as HTMLElement;
    const wanted = evidenceRows(data, 'tankers', 'hit')[0];
    expect(first.textContent).toContain(wanted?.t ?? 'missing');
    expect(first.textContent).toContain('T ≥ 2');
    expect(first.textContent).toMatch(/YES/);
    // Newest first.
    const dates = rows.map((r) => r.querySelector('td')?.textContent ?? '');
    expect([...dates].sort().reverse()).toEqual(dates);
    expect(location.hash).toBe('#tell=tankers');
  });

  it('says how many separate weeks the rows fall on, and that a surge counts once per open market', () => {
    api.openDrawer('tankers', 'falseAlarm', opener);
    expect(document.querySelector('.evx-weeks')?.textContent).toBe(
      '47 false alarms on 14 separate weeks. One surge counts once per open market.',
    );
    api.openDrawer('fresh-wallets', 'hit', null);
    expect(document.querySelector('.evx-weeks')?.textContent).toBe('16 hits on 8 separate weeks.');
  });

  it('groups by week on request: one line per week with the readings, markets open, YES and NO', () => {
    api.openDrawer('tankers', 'falseAlarm', opener);
    const toggle = [...document.querySelectorAll<HTMLElement>('.evx-seg--view button')];
    expect(toggle.map((b) => b.textContent)).toEqual(['By market', 'By week']);
    expect(toggle.map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
    expect(document.querySelectorAll('.evx-dlg tbody tr')).toHaveLength(47);
    (toggle[1] as HTMLElement).click();
    expect(document.querySelectorAll('.evx-dlg')).toHaveLength(1);
    const heads = [...document.querySelectorAll('.evx-dlg thead th')].map((t) => t.textContent);
    expect(heads).toEqual([
      'Week',
      'Reading · fire line',
      'Markets open',
      'Resolved YES',
      'Resolved NO',
      'Markets (false alarms)',
    ]);
    const lines = [...document.querySelectorAll('.evx-dlg tbody tr')];
    expect(lines).toHaveLength(14);
    for (const tr of lines) {
      const cells = [...tr.querySelectorAll('td')];
      expect(Number(cells[2]?.textContent)).toBe(
        Number(cells[3]?.textContent) + Number(cells[4]?.textContent),
      );
    }
    // The toggle and the counts keep the view; the open count of the market view is restored.
    (document.querySelectorAll('.evx-seg:not(.evx-seg--view) button')[0] as HTMLElement).click();
    expect(document.querySelectorAll('.evx-dlg tbody tr')).toHaveLength(6);
    (document.querySelectorAll('.evx-seg--view button')[0] as HTMLElement).click();
    expect(document.querySelectorAll('.evx-dlg tbody tr')).toHaveLength(14);
  });

  it('a case file lists the weeks a tell fired, in plain words', () => {
    const id = data.walkForward.markets.find((m) =>
      data.walkForward.rows.some((r) => r.market === m.id && (r.T ?? 0) >= 2),
    )?.id;
    api.openCase(id ?? '', opener);
    const lines = [...document.querySelectorAll('.evx-fired-lines li')].map(
      (l) => l.textContent ?? '',
    );
    expect(lines.length).toBeGreaterThan(0);
    expect(lines[0]).toMatch(
      /: tankers at T [\d.]+ \(line 2\)\. The market said \d+%\. It settled (YES|NO)\.$/,
    );
  });

  it('opens "Who moves first?" with the headline, the bars, the detail and the verdict line', () => {
    api.openLead('fresh-wallets', opener);
    const dlg = document.querySelector('.evx-dlg--lead') as HTMLElement;
    expect(dlg.getAttribute('role')).toBe('dialog');
    expect(dlg.getAttribute('aria-modal')).toBe('true');
    expect(document.getElementById(dlg.getAttribute('aria-labelledby') ?? '')?.textContent).toBe(
      'Who moves first? Fresh wallets',
    );
    expect(dlg.querySelector('.evx-close')?.getAttribute('aria-label')).toBe(
      'Close who moves first for Fresh wallets',
    );
    expect(dlg.querySelector('.evx-lead-headline')?.textContent).toBe(
      'New-wallet money comes first, by about 1 hour. The link is real but weak: correlation 0.10 at its peak.',
    );
    const chart = dlg.querySelector('svg.evx-lead') as SVGElement;
    expect(chart.getAttribute('role')).toBe('img');
    expect(chart.querySelectorAll('rect.evx-bar')).toHaveLength(49);
    const peak = chart.querySelectorAll('rect.evx-bar--peak');
    expect(peak).toHaveLength(1);
    expect((peak[0] as SVGElement).dataset['lag']).toBe('1');
    expect(chart.querySelector('line.evx-zero--v')).not.toBeNull();
    const words = [...chart.querySelectorAll('text')].map((t) => t.textContent);
    expect(words).toContain('price first');
    expect(words).toContain('wallets first');
    expect([...dlg.querySelectorAll('.evx-count')].map((p) => p.textContent)).toEqual([
      '22 markets, 7,370 hours. Wallets → price: p < 1e-17. Price → wallets: p = 0.45.',
      "An hour's head start is too short for a weekly forecast, so it doesn't change the grade.",
    ]);
    expect(location.hash).toBe('#tell=fresh-wallets&view=lead');
  });

  it('shows the two tanker correlations as two bars, traps focus and closes on Esc', () => {
    api.openLead('tankers', opener);
    const dlg = document.querySelector('.evx-dlg--lead') as HTMLElement;
    expect(dlg.querySelector('.evx-lead-headline')?.textContent).toBe(
      'No lead: tanker counts and the price move together or not at all.',
    );
    expect(dlg.querySelectorAll('rect.evx-bar')).toHaveLength(2);
    expect(dlg.contains(document.activeElement)).toBe(true);
    expect(host.querySelector('main')?.hasAttribute('inert')).toBe(true);
    keydown(document.activeElement as Element, 'Tab');
    expect(dlg.contains(document.activeElement)).toBe(true);
    keydown(document.activeElement as Element, 'Escape');
    expect(document.querySelector('.evx-dlg')).toBeNull();
    expect(document.activeElement).toBe(opener);
    expect(location.hash).toBe('');
  });

  it('reopens from #tell=fresh-wallets&view=lead, and opens nothing for a tell without evidence', () => {
    history.replaceState(null, '', '/app-one/#tell=fresh-wallets&view=lead');
    api.applyHash();
    expect(document.querySelector('.evx-dlg--lead h2')?.textContent).toBe(
      'Who moves first? Fresh wallets',
    );
    api.closeAll();
    api.openLead('pizza', opener);
    expect(document.querySelector('.evx-dlg')).toBeNull();
  });

  it('switches between the three counts inside the drawer', () => {
    api.openDrawer('fresh-wallets', 'hit', opener);
    const names = [...document.querySelectorAll('.evx-seg:not(.evx-seg--view) button')].map(
      (b) => b.textContent,
    );
    expect(names).toEqual(['16 hits', '18 false alarms', '82 misses']);
    (document.querySelectorAll('.evx-seg:not(.evx-seg--view) button')[2] as HTMLElement).click();
    expect(document.querySelectorAll('.evx-dlg')).toHaveLength(1);
    expect(document.querySelectorAll('.evx-dlg tbody tr')).toHaveLength(82);
    expect(location.hash).toBe('#tell=fresh-wallets&kind=miss');
  });

  it('traps focus, closes on Esc and gives focus back to the opener', () => {
    api.openDrawer('tankers', 'falseAlarm', opener);
    const dlg = dialog() as HTMLElement;
    expect(dlg.contains(document.activeElement)).toBe(true);
    // The board behind it cannot be reached.
    expect(host.querySelector('main')?.hasAttribute('inert')).toBe(true);
    const items = [...dlg.querySelectorAll<HTMLElement>('button, [tabindex="0"]')];
    (items[items.length - 1] as HTMLElement).focus();
    const tab = keydown(document.activeElement as Element, 'Tab');
    expect(tab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(items[0]);
    const back = keydown(document.activeElement as Element, 'Tab', { shiftKey: true });
    expect(back.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(items[items.length - 1]);
    // Board shortcuts never see keys typed in a dialog.
    const outside = vi.fn();
    host.addEventListener('keydown', outside);
    keydown(document.activeElement as Element, 'x');
    expect(outside).not.toHaveBeenCalled();
    keydown(document.activeElement as Element, 'Escape');
    expect(document.querySelector('.evx-dlg')).toBeNull();
    expect(host.querySelector('main')?.hasAttribute('inert')).toBe(false);
    expect(document.activeElement).toBe(opener);
    expect(location.hash).toBe('');
  });

  it('closes on its close button, which has an accessible name', () => {
    api.openDrawer('tankers', 'miss', opener);
    const x = document.querySelector<HTMLElement>('.evx-close') as HTMLElement;
    expect(x.getAttribute('aria-label')).toBe('Close the evidence for Tankers');
    x.click();
    expect(document.querySelector('.evx-dlg')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it('opens the case file from a row, with a chart, a Brier row per week and a verdict line', () => {
    api.openDrawer('tankers', 'hit', opener);
    const link = document.querySelector<HTMLElement>('.evx-link') as HTMLElement;
    expect(link.getAttribute('aria-label')).toMatch(/^Open the case file: /);
    const id = link.dataset['market'] ?? '';
    link.click();
    const dlgs = document.querySelectorAll('.evx-dlg');
    expect(dlgs).toHaveLength(2);
    const c = document.querySelector('.evx-dlg--case') as HTMLElement;
    const market = data.walkForward.markets.find((m) => m.id === id);
    expect(c.querySelector('h2')?.textContent).toBe(market?.question);
    expect(c.querySelector('svg.evx-chart')?.getAttribute('role')).toBe('img');
    expect(c.querySelectorAll('tbody tr').length).toBe(
      data.walkForward.rows.filter((r) => r.market === id).length,
    );
    expect(c.querySelector('.evx-line-verdict')?.textContent).toMatch(/closer on|level on/);
    expect(c.querySelectorAll('polyline')).toHaveLength(2);
    expect(location.hash).toBe(`#market=${id}`);
    // Esc closes the case file first and returns to the row it came from, then the drawer.
    keydown(document.activeElement as Element, 'Escape');
    expect(document.querySelectorAll('.evx-dlg')).toHaveLength(1);
    expect(document.activeElement).toBe(link);
    expect(location.hash).toBe('#tell=tankers');
    keydown(document.activeElement as Element, 'Escape');
    expect(document.querySelector('.evx-dlg')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it('marks the weeks a tell fired on the chart', () => {
    const firedMarket = data.walkForward.markets.find((m) =>
      data.walkForward.rows.some((r) => r.market === m.id && (r.T ?? 0) >= 2),
    );
    api.openCase(firedMarket?.id ?? '', opener);
    expect(document.querySelectorAll('.evx-fired--tankers').length).toBeGreaterThan(0);
  });

  it('reopens what the hash names', () => {
    history.replaceState(null, '', '/app-one/#tell=tankers&kind=miss');
    api.applyHash();
    expect(document.querySelector('.evx-dlg h2')?.textContent).toBe('Tankers: 84 misses');
    api.closeAll();
    const id = data.walkForward.markets[0]?.id ?? '';
    history.replaceState(null, '', `/app-one/#market=${id}`);
    api.applyHash();
    expect(document.querySelector('.evx-dlg--case')).not.toBeNull();
    api.closeAll();
    history.replaceState(null, '', '/app-one/#market=not-a-market');
    api.applyHash();
    expect(document.querySelector('.evx-dlg')).toBeNull();
  });

  it('copies the verdict as plain text with the tell link', async () => {
    expect(await api.copyVerdict('tankers')).toBe(true);
    expect(written).toEqual([
      "Tankers as a strike omen: 14 hits, 47 false alarms (on 14 separate weeks), 84 misses on 96 settled Polymarket markets. Adding it didn't beat the market. https://example.test/app-one/#tell=tankers",
    ]);
    expect(await api.copyVerdict('pizza')).toBe(false);
  });
});
