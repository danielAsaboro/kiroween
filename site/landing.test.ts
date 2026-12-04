// @vitest-environment jsdom
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'vite';
import { describe, expect, it } from 'vitest';
import { landingFigures } from '../skeleton/src/landing/figures.ts';
import { geopoliticsLine, layoffsLine, monthLine } from '../skeleton/src/landing/boards.ts';
import { ADVICE } from '../skeleton/src/grader/desk.ts';
import { BANNED } from '../skeleton/src/month/trades.ts';
import { LAYOFFS } from '../apps/app-two/src/status.ts';
import { landingLink } from '../skeleton/src/month/lines.ts';
import { parseMonth } from '../skeleton/src/month/parse.ts';
import { appBase } from './base.ts';
import { LANDING_BONE_OPACITY } from '../skeleton/src/ui/haunt.ts';
import { BOARD_PATH, ogHtml, OG_PATH, pngSize } from '../skeleton/scripts/og-image.ts';

const ROOT = resolve(import.meta.dirname, '..');
const monthRaw: unknown = JSON.parse(readFileSync(join(ROOT, 'fixtures/omens/month.json'), 'utf8'));
const raw = JSON.parse(
  readFileSync(join(ROOT, 'fixtures/omens/board-data.json'), 'utf8'),
) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const f3 = (v: number): string => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(3)}`;

describe('landing figures', () => {
  it('are read from board-data.json', () => {
    const f = landingFigures(raw);
    const st = raw['scoreTable'];
    expect(f.markets).toBe(st.n_markets_scored);
    expect(f.forecasts).toBe(st.n_rows_scored);
    expect(f.skill).toBe(f3(st.headline_bss_M2_vs_M0.value));
    expect(f.interval).toBe(
      `[${f3(st.headline_bss_M2_vs_M0.ci95[0])}, ${f3(st.headline_bss_M2_vs_M0.ci95[1])}]`,
    );
    expect(f.freshWallets.toLowerCase()).toBe(raw['tells']['fresh-wallets'].verdict);
    expect(f.tankers.toLowerCase()).toBe(raw['tells'].tankers.verdict);
    expect(f.prereg).toBe(st.prereg_sha256.slice(0, 12));
  });

  it('changes when the fixture changes', () => {
    const edited = structuredClone(raw);
    edited['scoreTable'].n_markets_scored = 7;
    expect(landingFigures(edited).markets).toBe(7);
  });

  it('fill the page when main.ts runs', async () => {
    document.body.innerHTML = readFileSync(join(ROOT, 'site/index.html'), 'utf8').replace(
      /^[\s\S]*<body>|<\/body>[\s\S]*$/g,
      '',
    );
    await import('./main.ts');
    const f = landingFigures(raw);
    const at = (id: string): string => document.getElementById(id)?.textContent ?? '';
    expect(at('v-sentence')).toBe(f.verdict.sentence);
    expect(at('v-brier')).toBe('Together they made forecasts worse than the market alone.');
    expect(at('v-skill')).toBe('Brier skill −0.143');
    expect(at('v-interval')).toBe('[−0.233, −0.068]');
    expect(at('f-prereg')).toBe(f.prereg);
    expect(at('l-layoffs')).toBe(
      'Second board: Layoffs, collecting (12 of 30 settled markets needed)',
    );
    expect((document.getElementById('l-layoffs') as HTMLAnchorElement).getAttribute('href')).toBe(
      './app-two/',
    );
    const rows = [...document.querySelectorAll('#v-rows li')];
    expect(rows).toHaveLength(3);
    // Plain words first, the statistics in a quieter second line.
    expect(rows.map((r) => r.querySelector('.plain')?.textContent)).toEqual([
      'Fresh wallets: killed. They move before the price, but the price catches up within the hour. Adding them made forecasts worse.',
      'Tankers: killed. Fired 61 times, right 14. A surge was more often routine than a strike.',
      'Pentagon pizza index: still collecting. Not enough settled markets to grade it yet.',
    ]);
    // The interval is one unbreakable piece.
    expect(rows[0]?.querySelector('.stat .nowrap')?.textContent).toBe('[−0.015, +0.001]');
    expect(rows.map((r) => r.querySelector('.stat')?.textContent ?? null)).toEqual([
      'ΔBrier −0.007 [−0.015, +0.001] vs the market with a base-rate shift · 34 firings, 16 right',
      '14 hits · 47 false alarms · 84 misses',
      null,
    ]);
    expect(rows.map((r) => r.querySelector('.chip')?.textContent)).toEqual([
      'Killed',
      'Killed',
      'Collecting',
    ]);
    // The haunted wallpaper and the cobweb come with the same script.
    const style = document.documentElement.style;
    expect(style.getPropertyValue('--wall-bone')).toContain('data:image/svg+xml');
    expect(style.getPropertyValue('--wall-jack')).toContain('data:image/svg+xml');
    expect(document.querySelector('.scene .web svg')).not.toBeNull();
  });

  it('keeps the pumpkins below the headline and the bone lines at 4 %', () => {
    const css = readFileSync(join(ROOT, 'site/landing.css'), 'utf8');
    expect(css).toMatch(/\.wall--jack\s*{[^}]*top:\s*45%/);
    expect(LANDING_BONE_OPACITY).toBeLessThanOrEqual(0.04);
  });
});

describe('verdict', () => {
  it('reads the verdict from the data, in order', () => {
    const v = landingFigures(raw).verdict;
    expect(v.sentence).toBe(
      'Two viral omens, graded against 96 settled markets. Both were ghost stories.',
    );
    expect(v.rows.map((r) => [r.label, r.state, r.detail])).toEqual([
      ['Fresh wallets', 'Killed', 'ΔBrier −0.007 vs the market with a base-rate shift'],
      ['Tankers', 'Killed', '14 hits, 47 false alarms, 84 misses'],
      ['Pentagon pizza index', 'Collecting', 'not graded yet'],
    ]);
    expect(v.brier).toEqual({
      plain: 'Together they made forecasts worse than the market alone.',
      skill: 'Brier skill −0.143',
      interval: '[−0.233, −0.068]',
    });
  });

  it('changes with the data, and never over-claims', () => {
    const edited = structuredClone(raw) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    edited['scoreTable'].n_markets_scored = 7;
    edited['tells'].tankers.hits = 3;
    edited['tells']['fresh-wallets'].deltaBrier = [0.004, 0, 0.01];
    edited['scoreTable'].headline_bss_M2_vs_M0 = { value: -0.01, ci95: [-0.05, 0.03] };
    const v = landingFigures(edited).verdict;
    expect(v.sentence).toContain('against 7 settled markets');
    expect(v.rows[0]?.detail).toContain('hits');
    expect(v.rows[1]?.detail.startsWith('3 hits')).toBe(true);
    expect(v.rows[1]?.stats.startsWith('3 hits · 47 false alarms')).toBe(true);
    expect(v.rows[1]?.body).toContain('Fired 50 times, right 3.');
    expect(v.brier.plain).toBe('Together they did not clearly change forecasts.');
  });

  it('says "more often routine" only when P(YES | fired) is below the base rate', () => {
    const edited = structuredClone(raw) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    edited['tells'].tankers.pYesGivenFired = 0.5;
    const body = landingFigures(edited).verdict.rows[1]?.body ?? '';
    expect(body).not.toContain('routine');
    expect(body).toBe('Fired 61 times, right 14. A surge was no reliable sign of a strike.');
  });

  it('keeps the chips readable and the interval on one line, and stacks a row on a phone', () => {
    const css = readFileSync(join(ROOT, 'site/landing.css'), 'utf8');
    expect(css).toMatch(
      /@media \(max-width: 760px\) \{[^@]*\.tells li \{\s*flex-direction: column/,
    );
    const chip = /\.chip \{[^}]*font:\s*\d+\s+(\d+)px/.exec(css);
    expect(Number(chip?.[1])).toBeGreaterThanOrEqual(12);
    expect(css).toMatch(/\.nowrap \{[^}]*white-space:\s*nowrap/);
    // The statistics line: at least 13px, in a colour that reads on the page (4.5:1).
    const stat =
      /\.stat \{[^}]*font:\s*400 (\d+)px\/[\d.]+ var\(--sans\);[^}]*color:\s*var\(--(\w+)\)/.exec(
        css,
      );
    expect(Number(stat?.[1])).toBeGreaterThanOrEqual(13);
    const token = (name: string): string =>
      new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(css)?.[1] ?? '';
    const lum = (hex: string): number => {
      const n = Number.parseInt(hex.slice(1), 16);
      const lin = (c: number): number => {
        const x = c / 255;
        return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
    };
    const a = lum(token(stat?.[2] ?? ''));
    const b = lum(token('rail'));
    expect((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toBeGreaterThanOrEqual(4.5);
  });

  it('shows the board at the settle under the call to action, lazily loaded, linked to the board', () => {
    const doc = new DOMParser().parseFromString(
      readFileSync(join(ROOT, 'site/index.html'), 'utf8'),
      'text/html',
    );
    const fig = doc.querySelector('figure.shot') as HTMLElement;
    expect(fig.querySelector('a')?.getAttribute('href')).toBe('./app-one/');
    const img = fig.querySelector('img') as HTMLImageElement;
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(img.getAttribute('alt')?.length).toBeGreaterThan(40);
    expect(img.getAttribute('src')).toContain('board.png');
    expect(fig.querySelector('figcaption')?.textContent?.trim().length).toBeGreaterThan(10);
    const nav = doc.querySelector('nav.actions') as HTMLElement;
    expect(nav.compareDocumentPosition(fig) & 4).toBeTruthy();
    expect(pngSize(BOARD_PATH)).toEqual({ width: 1440, height: 900 });
  });

  it('says "omen", never "tell", in the page or in the verdict it writes into it', () => {
    const html = readFileSync(join(ROOT, 'site/index.html'), 'utf8').replace(/<[^>]*>/g, ' ');
    expect(/\btells?\b/i.test(html.replace(/class="tells"/g, ''))).toBe(false);
    const v = landingFigures(raw).verdict;
    const said = [
      v.sentence,
      v.brier.plain,
      ...v.rows.flatMap((r) => [r.state, r.headline, r.body, r.stats]),
    ];
    for (const t of said) expect(/\btells?\b/i.test(t), t).toBe(false);
  });

  it('puts "Start here", the tour button and the board links before the verdict', () => {
    const doc = new DOMParser().parseFromString(
      readFileSync(join(ROOT, 'site/index.html'), 'utf8'),
      'text/html',
    );
    const order = ['section.problem', 'section.start', 'nav.actions', 'section.verdict'].map(
      (q) => doc.querySelector(q) as Element,
    );
    for (let i = 1; i < order.length; i++) {
      expect(
        order[i - 1]?.compareDocumentPosition(order[i] as Element) ?? 0 & 4,
        order[i]?.className,
      ).toBeTruthy();
    }
    // The tour button is inside the links, before the second and third boards.
    const nav = doc.querySelector('nav.actions') as HTMLElement;
    expect(nav.querySelector('#tour-link')).not.toBeNull();
  });

  it('starts with "Start here": three one-line steps above the board links, and a tour button', () => {
    const doc = new DOMParser().parseFromString(
      readFileSync(join(ROOT, 'site/index.html'), 'utf8'),
      'text/html',
    );
    const start = doc.querySelector('section.start') as HTMLElement;
    expect(start.querySelector('h2')?.textContent).toBe('Start here');
    const steps = Array.from(start.querySelectorAll('ol > li')).map((li) =>
      (li.textContent ?? '').replace(/\s+/g, ' ').trim(),
    );
    expect(steps).toEqual([
      'An omen is a pattern people swear called the news: tanker flights, new betting wallets, the pizza index.',
      'Omens checks each one against what actually happened, and gives it a grade.',
      'Open a board. The tour shows you how to read it.',
    ]);
    for (const l of steps) expect(l.length).toBeLessThan(120);
    const nav = doc.querySelector('nav.actions') as HTMLElement;
    expect(start.compareDocumentPosition(nav) & 4).toBeTruthy();
    const tour = doc.getElementById('tour-link') as HTMLAnchorElement;
    expect(tour.textContent).toBe('Take the tour');
    expect(tour.getAttribute('href')).toBe('./app-one/?tour=1');
    // A line under each board link.
    for (const id of ['b-geo', 'b-layoffs', 'b-month'])
      expect(doc.getElementById(id)).not.toBeNull();
  });

  it('puts the sentence in the title and the meta descriptions at build time, with no figure typed into the page', async () => {
    const html = readFileSync(join(ROOT, 'site/index.html'), 'utf8');
    expect(html).not.toMatch(/\b96\b|−0\.143/);
    const out = mkdtempSync(join(tmpdir(), 'omens-meta-'));
    try {
      await build({
        configFile: join(ROOT, 'vite.config.ts'),
        logLevel: 'silent',
        build: { outDir: out, emptyOutDir: true },
      });
      const built = readFileSync(join(out, 'index.html'), 'utf8');
      const sentence = landingFigures(raw).verdict.sentence;
      expect(built).toContain(`<title>Omens: ${sentence}</title>`);
      for (const key of [
        'name="description"',
        'property="og:description"',
        'name="twitter:description"',
      ]) {
        expect(built.replace(/\s+/g, ' ')).toContain(`${key} content="${sentence}"`);
      }
      expect(built).not.toContain('{{verdict}}');
      expect(built).not.toContain('{{month}}');
      expect(built).not.toContain('{{line-');
      // One line under each board link, from that board's data.
      const lines = {
        'b-geo': geopoliticsLine(raw),
        'b-layoffs': layoffsLine(LAYOFFS.settled, LAYOFFS.floor),
        'b-month': monthLine(monthRaw),
      };
      for (const [id, line] of Object.entries(lines)) {
        expect(built).toContain(`id="${id}">${line.replace("'", "'")}</span>`);
        expect(ADVICE.test(line)).toBe(false);
        expect(BANNED.test(line)).toBe(false);
      }
      // The third board's link names its stories from the data.
      expect(built).toContain(
        `id="l-month" href="./app-three/">${landingLink(parseMonth(monthRaw)).replace("'", "'")}</a>`,
      );
      expect(landingLink(parseMonth(monthRaw))).toMatch(/^This month: \S/);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  }, 60_000);
});

describe('the third board', () => {
  it('has its own base path, so the Pages build puts it beside the other two', () => {
    expect(appBase('app-three', 'build')).toMatch(/\/app-three\/$/);
    expect(appBase('app-three', 'serve')).toBe('/');
  });
});

describe('scenery', () => {
  const page = (): Document =>
    new DOMParser().parseFromString(
      readFileSync(join(ROOT, 'site/index.html'), 'utf8'),
      'text/html',
    );

  it('has a moon, five ravens and a ground, all hidden from assistive tech', () => {
    const doc = page();
    for (const id of ['moon', 'ravens', 'ground']) {
      const svg = doc.getElementById(id);
      expect(svg?.tagName.toLowerCase(), id).toBe('svg');
      expect(svg?.getAttribute('aria-hidden'), id).toBe('true');
    }
    expect(doc.querySelectorAll('#ravens use')).toHaveLength(5);
    const disc = doc.querySelector('#moon circle[fill="#efe7da"]');
    expect(disc?.getAttribute('fill-opacity')).toBe('0.9');
    expect(doc.querySelector('.scene')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('keeps the ground at most 12vh tall and draws it in near-black', () => {
    const css = readFileSync(join(ROOT, 'site/landing.css'), 'utf8');
    expect(css).toMatch(/\.ground\s*{[^}]*height:\s*12vh/);
    expect(page().getElementById('ground')?.innerHTML).toContain('#07050a');
  });

  it('puts the same moon and ravens behind the headline of the og image', () => {
    const html = ogHtml(landingFigures(raw), false);
    expect(html).toContain('id="moon"');
    expect(html).toContain('id="ravens"');
  });
});

describe('og image', () => {
  it('is a checked-in 1200x630 PNG made from the same figures', () => {
    expect(pngSize(OG_PATH)).toEqual({ width: 1200, height: 630 });
    const f = landingFigures(raw);
    const html = ogHtml(f, false);
    for (const s of [
      f.verdict.sentence,
      f.verdict.brier.plain,
      f.verdict.brier.skill,
      f.verdict.brier.interval,
      ...f.verdict.rows.map((r) => r.detail),
    ]) {
      expect(html).toContain(s);
    }
  });

  it('exists in the built site, and the pages point at it', async () => {
    const out = mkdtempSync(join(tmpdir(), 'omens-site-'));
    try {
      await build({
        configFile: join(ROOT, 'vite.config.ts'),
        logLevel: 'silent',
        build: { outDir: out, emptyOutDir: true },
      });
      expect(existsSync(join(out, 'og.png'))).toBe(true);
      expect(pngSize(join(out, 'og.png'))).toEqual({ width: 1200, height: 630 });
      const html = readFileSync(join(out, 'index.html'), 'utf8');
      expect(html).toContain('og:image');
      expect(html).toContain('twitter:card');
      for (const app of ['app-one', 'app-two', 'app-three']) {
        const page = readFileSync(join(ROOT, 'apps', app, 'index.html'), 'utf8');
        expect(page).toContain(
          'og:image" content="https://danielasaboro.github.io/kiroween/og.png"',
        );
        expect(page).toContain('name="description"');
      }
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  }, 60_000);
});
