/**
 * Renders the 1200x630 share image (site/public/og.png): the headline and the
 * verdict figures. The figures are read from fixtures/omens/board-data.json
 * through the same function the landing page uses. Needs a Chrome or Chromium
 * binary (set CHROME to choose one). Run: pnpm og
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { landingFigures } from '../src/landing/figures.js';
import {
  COBWEB_OPACITY,
  HAUNT,
  LANDING_BONE_OPACITY,
  LANDING_PUMPKIN_OPACITY,
  svgUrl,
  wallpaperSvg,
} from '../src/ui/haunt.js';
import { COLORS, rgba } from '../src/ui/look.js';
import type { LandingFigures } from '../src/landing/figures.js';

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const OG_PATH = join(ROOT, 'site/public/og.png');
const BOARD_DATA = join(ROOT, 'fixtures/omens/board-data.json');

const require = createRequire(import.meta.url);

function fontUrl(pkg: string, file: string): string {
  const dir = dirname(require.resolve(`@fontsource-variable/${pkg}/package.json`));
  return pathToFileURL(join(dir, 'files', file)).href;
}

/** The moon and the ravens, taken from the landing page so the two always match. */
export function scenery(): string {
  const html = readFileSync(join(ROOT, 'site/index.html'), 'utf8');
  const pick = (id: string): string => {
    const m = new RegExp(`<svg id="${id}"[\\s\\S]*?</svg>`).exec(html);
    if (m === null) throw new Error(`site/index.html has no <svg id="${id}">`);
    return m[0];
  };
  return `${pick('moon')}${pick('ravens')}`;
}

/** The page that gets screenshotted. Pure: the same figures give the same markup. */
export function ogHtml(f: LandingFigures, fonts = true): string {
  const face = (family: string, pkg: string, file: string, style = 'normal'): string =>
    fonts
      ? `@font-face{font-family:'${family}';font-style:${style};font-weight:200 900;src:url(${fontUrl(pkg, file)}) format('woff2');}`
      : '';
  return `<!doctype html>
<html><head><meta charset="utf-8"><style>
${face('N', 'newsreader', 'newsreader-latin-wght-normal.woff2')}
${face('N', 'newsreader', 'newsreader-latin-wght-italic.woff2', 'italic')}
${face('G', 'geist', 'geist-latin-wght-normal.woff2')}
${face('GM', 'geist-mono', 'geist-mono-latin-wght-normal.woff2')}
*{box-sizing:border-box}
body{margin:0;width:${OG_WIDTH}px;height:${OG_HEIGHT}px;background-color:${COLORS.rail};
background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='4' height='3'%3E%3Crect width='4' height='1' fill='white' fill-opacity='0.025'/%3E%3C/svg%3E");
color:${COLORS.fg};font:16px/1.4 G,system-ui,sans-serif;padding:56px 72px;display:flex;flex-direction:column}
.brand{display:flex;align-items:center;gap:12px;font:italic 500 34px/1 N,Georgia,serif;color:${COLORS.pumpkin}}
h1{margin:auto 0 0;font:500 92px/1 N,Georgia,serif;letter-spacing:-0.03em}
.ghost{margin:22px 0 0;font:italic 400 34px/1.2 N,Georgia,serif;color:${COLORS.fg2}}
.row{margin-top:40px;padding-top:26px;border-top:1px solid rgba(255,255,255,.12);display:flex;gap:36px;white-space:nowrap;
font:500 22px/1.25 GM,ui-monospace,monospace;letter-spacing:-0.02em}
.row small{display:block;font:400 18px/1.3 G,sans-serif;color:${COLORS.fg3};letter-spacing:0;margin-bottom:6px}
.k{color:${COLORS.pumpkin}}
body>*{position:relative;z-index:1}
.wall{position:absolute!important;z-index:0!important;left:0;right:0;top:0;bottom:0;background-size:480px 480px}
.wall--bone{background-image:${svgUrl(wallpaperSvg({ bone: COLORS.fg, boneOpacity: LANDING_BONE_OPACITY, layer: 'rest' }))}}
.wall--jack{top:45%;background-image:${svgUrl(wallpaperSvg({ bone: COLORS.fg, boneOpacity: LANDING_BONE_OPACITY, pumpkin: COLORS.pumpkin, pumpkinOpacity: LANDING_PUMPKIN_OPACITY, layer: 'jacks' }))}}
.web{position:absolute!important;z-index:0!important;right:0;bottom:0;width:130px;height:130px;color:${COLORS.fg};opacity:${COBWEB_OPACITY.toString()};transform:rotate(180deg)}
.web svg{display:block;width:100%;height:100%}
.moon,.ravens{position:absolute!important;z-index:0!important;top:-24px;right:-48px;width:300px;height:300px;overflow:visible}
.mist{position:absolute!important;z-index:0!important;left:0;right:0;bottom:0;height:200px;background:linear-gradient(to bottom,${rgba(COLORS.mist, 0)},${rgba(COLORS.mist, 0.35)})}
</style></head><body>
<div class="wall wall--bone"></div><div class="wall wall--jack"></div>${scenery()}<div class="mist"></div><span class="web">${HAUNT.cobweb}</span>
<div class="brand"><svg width="34" height="34" viewBox="0 0 20 20"><circle cx="10" cy="10" r="8.25" fill="none" stroke="${COLORS.pumpkin}" stroke-width="1.5"/><circle cx="10" cy="10" r="3.5" fill="${COLORS.pumpkin}"/></svg>omens</div>
<h1>Every war has its omens.</h1>
<div class="ghost">Most omens are ghost stories. The board says which.</div>
<div class="row">
<div><small>settled markets / forecasts graded</small>${f.markets} / ${f.forecasts}</div>
<div><small>fresh wallets / tankers</small><span class="k">${f.freshWallets}</span> / <span class="k">${f.tankers}</span></div>
<div><small>Market + both tells vs market</small>Brier skill ${f.skill} ${f.interval}</div>
</div>
</body></html>`;
}

export function findChrome(): string {
  const candidates = [
    process.env['CHROME'],
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ];
  const found = candidates.find((c) => c !== undefined && c !== '' && existsSync(c));
  if (found === undefined)
    throw new Error('No Chrome found. Set CHROME to a Chrome or Chromium binary.');
  return found;
}

/** Width and height from a PNG's IHDR chunk. */
export function pngSize(file: string): { width: number; height: number } {
  const b = readFileSync(file);
  if (b.subarray(1, 4).toString('latin1') !== 'PNG') throw new Error(`${file} is not a PNG`);
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}

export function renderOg(out: string = OG_PATH): void {
  const figures = landingFigures(JSON.parse(readFileSync(BOARD_DATA, 'utf8')) as unknown);
  const dir = mkdtempSync(join(tmpdir(), 'omens-og-'));
  try {
    const page = join(dir, 'og.html');
    writeFileSync(page, ogHtml(figures));
    execFileSync(
      findChrome(),
      [
        '--headless=new',
        '--disable-gpu',
        '--hide-scrollbars',
        '--force-device-scale-factor=1',
        `--window-size=${OG_WIDTH.toString()},${OG_HEIGHT.toString()}`,
        '--virtual-time-budget=3000',
        `--screenshot=${out}`,
        pathToFileURL(page).href,
      ],
      { stdio: 'ignore' },
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const { width, height } = pngSize(out);
  if (width !== OG_WIDTH || height !== OG_HEIGHT) {
    throw new Error(`og.png is ${width.toString()}x${height.toString()}, expected 1200x630`);
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  renderOg();
  console.log(`wrote ${OG_PATH}`);
}
