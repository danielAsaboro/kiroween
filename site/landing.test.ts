// @vitest-environment jsdom
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'vite';
import { describe, expect, it } from 'vitest';
import { landingFigures } from '../skeleton/src/landing/figures.ts';
import { LANDING_BONE_OPACITY } from '../skeleton/src/ui/haunt.ts';
import { ogHtml, OG_PATH, pngSize } from '../skeleton/scripts/og-image.ts';

const ROOT = resolve(import.meta.dirname, '..');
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
    expect(at('v-brier')).toBe(f.verdict.brier);
    expect(at('f-prereg')).toBe(f.prereg);
    expect(at('l-layoffs')).toBe(
      'Second board: Layoffs, collecting (12 of 30 settled markets needed)',
    );
    expect((document.getElementById('l-layoffs') as HTMLAnchorElement).getAttribute('href')).toBe(
      './app-two/',
    );
    const rows = [...document.querySelectorAll('#v-rows li')].map((li) => li.textContent);
    expect(rows).toHaveLength(3);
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
    expect(v.brier).toBe(
      'Adding both to the market made forecasts worse: Brier skill −0.143 [−0.233, −0.068].',
    );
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
    expect(v.brier).toContain('did not clearly change forecasts');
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
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  }, 60_000);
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
    for (const s of [f.verdict.sentence, f.verdict.brier, ...f.verdict.rows.map((r) => r.detail)]) {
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
      for (const app of ['app-one', 'app-two']) {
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
