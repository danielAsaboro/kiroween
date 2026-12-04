/**
 * Renders the 1200x630 share image (site/public/og.png): the headline and the
 * verdict figures. The figures are read from fixtures/omens/board-data.json
 * through the same function the landing page uses. Needs a Chrome or Chromium
 * binary (set CHROME to choose one). Run: pnpm og
 */
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { build } from 'vite';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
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
import { CALL_KEY } from '../src/ui/call.js';
import { COLORS, rgba } from '../src/ui/look.js';
import type { LandingFigures } from '../src/landing/figures.js';

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const OG_PATH = join(ROOT, 'site/public/og.png');
/** The board at the settle, shown on the landing page. */
export const BOARD_PATH = join(ROOT, 'site/public/board.png');
export const BOARD_WIDTH = 1440;
export const BOARD_HEIGHT = 900;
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
h1{margin:auto 0 0;font:500 76px/1 N,Georgia,serif;letter-spacing:-0.03em}
.say{margin:22px 0 0;font:500 32px/1.2 N,Georgia,serif;color:${COLORS.fg}}
.tl{margin:22px 0 0;padding:0;list-style:none;display:grid;gap:8px;font:400 22px/1.3 GM,ui-monospace,monospace;color:${COLORS.fg2}}
.tl li{display:flex;gap:16px;align-items:baseline;white-space:nowrap}
.tl .c{min-width:150px;text-align:center;padding:0 10px;border-radius:999px;border:1px solid rgba(255,255,255,.13);font-size:18px;color:${COLORS.fg2}}
.tl .c.killed{color:${COLORS.ghost};border-color:${rgba(COLORS.ghost, 0.4)};background:${rgba(COLORS.ghost, 0.06)}}
.tl b{font:600 22px/1.3 G,sans-serif;color:${COLORS.fg}}
.br{margin-top:18px;font:600 22px/1.3 G,sans-serif;color:${COLORS.fg}}
.brs{margin-top:2px;font:400 17px/1.3 G,sans-serif;color:${COLORS.fg3}}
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
<div class="say">${f.verdict.sentence}</div>
<ul class="tl">${f.verdict.rows.map((r) => `<li><span class="c ${r.verdict}">${r.state}</span><b>${r.label}</b>${r.detail}</li>`).join('')}</ul>
<div class="br">${f.verdict.brier.plain}</div>
<div class="brs">${f.verdict.brier.skill} ${f.verdict.brier.interval}</div>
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

const MIME: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

/**
 * Screenshot of the Geopolitics board at the settle (its first view), for the
 * landing page. The app is built into a temporary folder, served on a local
 * port and photographed by Chrome. Nothing is drawn by hand.
 */
export async function renderBoard(out: string = BOARD_PATH): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'omens-board-'));
  await build({
    configFile: join(ROOT, 'apps/app-one/vite.config.ts'),
    root: join(ROOT, 'apps/app-one'),
    base: './',
    logLevel: 'silent',
    build: { outDir: dir, emptyOutDir: true },
  });
  const server = createServer((req, res) => {
    const path = join(
      dir,
      (req.url ?? '/').split('?')[0] === '/' ? 'index.html' : ((req.url ?? '').split('?')[0] ?? ''),
    );
    try {
      res.setHeader('content-type', MIME[extname(path)] ?? 'application/octet-stream');
      const body = readFileSync(path);
      // The picture is the board at the settle, so the call has already been answered.
      res.end(
        extname(path) === '.html'
          ? body
              .toString('utf8')
              .replace(
                '<head>',
                `<head><script>sessionStorage.setItem('${CALL_KEY}','skip')</script>`,
              )
          : body,
      );
    } catch {
      res.statusCode = 404;
      res.end();
    }
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  const addr = server.address();
  const port = typeof addr === 'object' && addr !== null ? addr.port : 0;
  try {
    // Async, so this process can answer Chrome's requests while it waits.
    await promisify(execFile)(
      findChrome(),
      [
        '--headless=new',
        '--disable-gpu',
        '--hide-scrollbars',
        '--force-device-scale-factor=1',
        `--window-size=${BOARD_WIDTH.toString()},${BOARD_HEIGHT.toString()}`,
        '--virtual-time-budget=5000',
        `--screenshot=${out}`,
        `http://127.0.0.1:${port.toString()}/`,
      ],
      { timeout: 60_000 },
    );
  } finally {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
  const { width, height } = pngSize(out);
  if (width !== BOARD_WIDTH || height !== BOARD_HEIGHT) {
    throw new Error(`board.png is ${width.toString()}x${height.toString()}`);
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  renderOg();
  console.log(`wrote ${OG_PATH}`);
  await renderBoard();
  console.log(`wrote ${BOARD_PATH}`);
}
