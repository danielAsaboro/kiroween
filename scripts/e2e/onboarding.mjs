/**
 * Playwright run of the onboarding, on the built site (dist-site, built with SITE_BASE=/).
 *
 *   SITE_BASE=/ pnpm build && node scripts/e2e/onboarding.mjs
 *
 * For each board, at 1440×900 and 390×844, with ?tour=1 on a clean profile: every
 * step's target exists and is visible, Next runs to the end, the arrow keys and
 * Esc work, the "Try this" examples open what they promise, and nothing scrolls
 * sideways. It serves dist-site itself and stops the server when it is done.
 * CHROME names a Chrome or Chromium binary (the default is macOS's).
 */
/* global process, console, URL, document, innerWidth, innerHeight, localStorage */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../dist-site');
const CHROME =
  process.env['CHROME'] ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};

const server = createServer(async (req, res) => {
  try {
    let p = normalize(decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname));
    if (p.endsWith('/')) p += 'index.html';
    const body = await readFile(join(ROOT, p));
    res.writeHead(200, { 'content-type': TYPES[extname(p)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404).end('not found');
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

const failures = [];
const log = [];
const check = (ok, what) => {
  if (!ok) failures.push(what);
  else log.push(`ok   ${what}`);
};

const BOARDS = [
  { id: 'geopolitics', path: '/app-one/', min: 5, max: 7 },
  { id: 'month', path: '/app-three/', min: 5, max: 7 },
  { id: 'layoffs', path: '/app-two/', min: 5, max: 7 },
];
const VIEWS = [
  { name: '1440x900', width: 1440, height: 900 },
  { name: '390x844', width: 390, height: 844 },
];

const sideways = (page) =>
  page.evaluate(
    () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
  );

/** The popover and the highlighted element, as they are now. */
const state = async (page) => {
  // The board may repaint under the tour; driver.js rebinds, so give it a moment.
  await page
    .waitForFunction(() => document.querySelector('.driver-active-element') !== null, undefined, {
      timeout: 2500,
    })
    .catch(() => undefined);
  return page.evaluate(() => {
    const pop = document.querySelector('.driver-popover');
    const el = document.querySelector('.driver-active-element');
    const rect = (e) => {
      if (e === null) return null;
      const r = e.getBoundingClientRect();
      return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height };
    };
    return {
      title: pop?.querySelector('.driver-popover-title')?.textContent ?? null,
      text: pop?.querySelector('.driver-popover-description')?.textContent ?? null,
      next: pop?.querySelector('.driver-popover-next-btn')?.textContent ?? null,
      progress: pop?.querySelector('.driver-popover-progress-text')?.textContent ?? null,
      pop: rect(pop),
      el: rect(el),
      vw: innerWidth,
      vh: innerHeight,
    };
  });
};

const inView = (r, vw, vh) =>
  r !== null && r.w > 0 && r.h > 0 && r.r > 0 && r.b > 0 && r.l < vw && r.t < vh;
const popInView = (r, vw, vh) =>
  r !== null && r.l >= -1 && r.r <= vw + 1 && r.t >= -1 && r.b <= vh + 1;

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
try {
  for (const view of VIEWS) {
    for (const board of BOARDS) {
      const tag = `${board.id} ${view.name}`;
      const ctx = await browser.newContext({
        viewport: { width: view.width, height: view.height },
      });
      const page = await ctx.newPage();
      page.setDefaultTimeout(6000);
      try {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.goto(`${base}${board.path}?tour=1`);
        await page.waitForSelector('.driver-popover', { timeout: 8000 }).catch(() => undefined);
        const started = (await page.$('.driver-popover')) !== null;
        check(started, `${tag}: the tour starts on ?tour=1`);
        if (!started) {
          await ctx.close();
          continue;
        }
        // Walk to the end with Next.
        const titles = [];
        for (let i = 0; i < 12; i++) {
          const s = await state(page);
          if (s.title === null) break;
          titles.push(s.title);
          check(
            s.text !== null &&
              s.text.length > 12 &&
              s.text !== '…' &&
              !/: \.|undefined|\(\)|\bNaN\b|\bnull\b|\btells?\b/i.test(s.text),
            `${tag}: step ${i + 1} "${s.title}" says something: ${s.text}`,
          );
          check(
            inView(s.el, s.vw, s.vh),
            `${tag}: step ${i + 1} "${s.title}" highlights a visible element ${JSON.stringify(s.el)} in ${s.vw}x${s.vh}`,
          );
          check(
            popInView(s.pop, s.vw, s.vh),
            `${tag}: step ${i + 1} popover fits the screen, 12 px from each side (${Math.round(s.pop?.l ?? -1)}..${Math.round(s.pop?.r ?? -1)} of ${s.vw})`,
          );
          check(await sideways(page), `${tag}: step ${i + 1} does not scroll sideways`);
          if (board.id === 'geopolitics') {
            // The call card waits for its step: hidden before it, shown on it.
            const callShown = await page.evaluate(() => {
              const c = document.querySelector('.call');
              return c !== null && c.getBoundingClientRect().width > 0;
            });
            const onCall = s.title === 'Make your call';
            if (i === 0) check(!callShown, `${tag}: the call card is hidden on step 1`);
            if (onCall) check(callShown, `${tag}: the call card is shown on its step`);
          }
          const last = s.next === 'Done';
          if (i === 1) {
            // Arrow keys move through the tour, and Back returns.
            await page.keyboard.press('ArrowLeft');
            await page
              .waitForFunction(
                (t) => document.querySelector('.driver-popover-title')?.textContent === t,
                titles[0],
                { timeout: 2500 },
              )
              .catch(() => undefined);
            const back = await state(page);
            check(back.title === titles[0], `${tag}: ArrowLeft goes back one step`);
            await page.keyboard.press('ArrowRight');
            await page
              .waitForFunction(
                (t) => document.querySelector('.driver-popover-title')?.textContent === t,
                s.title,
                { timeout: 2500 },
              )
              .catch(() => undefined);
            check((await state(page)).title === s.title, `${tag}: ArrowRight goes forward again`);
            await page.waitForTimeout(500);
          }
          await page.click('.driver-popover-next-btn');
          if (!last) {
            const moved = await page
              .waitForFunction(
                (t) => document.querySelector('.driver-popover-title')?.textContent !== t,
                s.title,
                { timeout: 3000 },
              )
              .then(() => true)
              .catch(() => false);
            const now = await state(page);
            check(
              moved,
              `${tag}: Next leaves step ${i + 1} "${s.title}" (now "${now.title}", ${now.progress})`,
            );
          }
          await page.waitForTimeout(150);
          if (last) break;
        }
        check(
          titles.length >= board.min && titles.length <= board.max,
          `${tag}: ${titles.length} steps (${board.min} to ${board.max}): ${titles.join(' | ')}`,
        );
        check((await page.$('.driver-popover')) === null, `${tag}: Done closes the tour`);
        const seen = await page.evaluate((k) => localStorage.getItem(k), `omens:tour:${board.id}`);
        check(seen !== null, `${tag}: the tour is remembered`);

        // The "Try this" panel is open once, at the end.
        const panel = await page.$('.tour-panel:not([hidden])');
        check(panel !== null, `${tag}: "Try this" opens at the end of the tour`);
        const examples = await page.$$eval('.tour-panel [data-example]', (bs) =>
          bs.map((b) => b.getAttribute('data-example')),
        );
        check(examples.length === 3, `${tag}: three examples (${examples.join(', ')})`);

        for (const id of examples) {
          if ((await page.$('.tour-panel:not([hidden])')) === null) await page.click('.tour-btn');
          const question = await page.$eval(
            `.tour-panel [data-example="${id}"]`,
            (b) => b.textContent,
          );
          await page.click(`.tour-panel [data-example="${id}"]`);
          await page.waitForSelector('.driver-popover', { timeout: 6000 }).catch(() => undefined);
          await page.waitForTimeout(200);
          const s = await state(page);
          check(s.title === question, `${tag}: example "${id}" asks its question`);
          check(
            s.text !== null && s.text.length > 12 && s.text !== '…',
            `${tag}: example "${id}" states an answer: ${s.text}`,
          );
          check(inView(s.el, s.vw, s.vh), `${tag}: example "${id}" highlights its answer`);
          check(
            popInView(s.pop, s.vw, s.vh),
            `${tag}: example "${id}" popover is 12 px from each side`,
          );
          check(await sideways(page), `${tag}: example "${id}" does not scroll sideways`);
          await page.click('.driver-popover-close-btn');
          await page.waitForTimeout(150);
          // A drawer the example opened is closed again.
          if ((await page.$('.evx-dlg')) !== null) {
            await page.keyboard.press('Escape');
            await page.waitForTimeout(150);
          }
        }

        // Skip, Esc and the Tour button.
        await page.click('.tour-btn');
        await page.click('.tour-panel .tour-go');
        await page.waitForSelector('.driver-popover');
        await page.keyboard.press('Escape');
        await page.waitForTimeout(150);
        check((await page.$('.driver-popover')) === null, `${tag}: Esc closes the tour`);
        const focusBack = await page.evaluate(
          () => document.activeElement?.classList.contains('tour-btn') === true,
        );
        check(focusBack, `${tag}: focus returns to the Tour button`);
        await page.click('.tour-btn');
        await page.click('.tour-panel .tour-go');
        await page.waitForSelector('.driver-popover');
        await page.click('.tour-skip');
        await page.waitForTimeout(150);
        check((await page.$('.driver-popover')) === null, `${tag}: Skip closes the tour`);
        check(await sideways(page), `${tag}: the page does not scroll sideways`);
        check(errors.length === 0, `${tag}: no page errors ${errors.join('; ')}`);

        if (board.id === 'month') {
          // The stories found by rule: the list in the rail and a drawer for each.
          const names = await page.$$eval('.month-trend-btn .lbl', (l) =>
            l.map((x) => x.textContent),
          );
          check(names.length >= 1, `${tag}: found by rule lists ${names.length} stories`);
          await page.locator('.month-trend-btn').first().scrollIntoViewIfNeeded();
          await page.locator('.month-trend-btn').first().click();
          await page.waitForSelector('.evx-dlg .trend-status');
          const status = await page.$eval('.evx-dlg .trend-status', (e) => e.textContent);
          check(
            /^News time not measured yet: /.test(status ?? ''),
            `${tag}: the found-by-rule drawer says why there is no window`,
          );
          check(page.url().includes('#trend='), `${tag}: the drawer is in the hash`);
          const dlgFits = await page.evaluate(() => {
            const d = document.querySelector('.evx-dlg');
            return d !== null && d.scrollWidth <= d.clientWidth + 1;
          });
          check(
            dlgFits && (await sideways(page)),
            `${tag}: the found-by-rule drawer does not scroll sideways`,
          );
          await page.keyboard.press('Escape');
          await page.waitForTimeout(200);
          check((await page.$('.evx-dlg')) === null, `${tag}: Esc closes the found-by-rule drawer`);
        }

        // A second visit does not start the tour by itself.
        const again = await ctx.newPage();
        await again.goto(`${base}${board.path}`);
        await again.waitForTimeout(900);
        check(
          (await again.$('.driver-popover')) === null,
          `${tag}: a second visit does not start the tour`,
        );
      } catch (e) {
        const here = await page
          .evaluate(
            () =>
              `active=${document.activeElement?.tagName}.${document.activeElement?.className} dialog=${document.querySelector('.evx-dlg') !== null} popover=${document.querySelector('.driver-popover') !== null} panel=${document.querySelector('.tour-panel')?.hidden} body=${document.body.className} atBtn=${(() => {
                const r = document.querySelector('.tour-btn')?.getBoundingClientRect();
                const e =
                  r && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
                return e?.tagName + '.' + e?.className;
              })()}`,
          )
          .catch(() => '');
        failures.push(`${tag}: stopped: ${String(e.message).split('\n')[0]} [${here}]`);
      }
      await ctx.close();
    }
  }
  // The landing page.
  for (const view of VIEWS) {
    const ctx = await browser.newContext({ viewport: { width: view.width, height: view.height } });
    const page = await ctx.newPage();
    await page.goto(`${base}/`);
    await page.waitForTimeout(500);
    const start = await page.$$eval('.start li', (l) =>
      l.map((x) => x.textContent?.replace(/\s+/g, ' ').trim()),
    );
    check(start.length === 3, `landing ${view.name}: Start here has three steps`);
    const lines = await page.$$eval('.blurb', (l) => l.map((x) => x.textContent));
    check(
      lines.length === 3 && lines.every((x) => x !== null && x.length > 20 && !x.includes('{{')),
      `landing ${view.name}: a line for each board: ${lines.join(' | ')}`,
    );
    const box = await page.evaluate(() => {
      const r = (q) => document.querySelector(q).getBoundingClientRect();
      return {
        start: r('.start'),
        nav: r('.actions'),
        tour: r('#tour-link'),
        verdict: r('.verdict'),
        h1: r('h1'),
      };
    });
    check(
      box.h1.bottom < box.start.top &&
        box.start.bottom < box.nav.top &&
        box.nav.bottom < box.verdict.top,
      `landing ${view.name}: headline, Start here, the board links, then the verdict`,
    );
    check(
      box.nav.bottom <= view.height && box.tour.bottom <= view.height,
      `landing ${view.name}: Start here, the tour button and the board links are inside the first screen (links end at ${Math.round(box.nav.bottom)} of ${view.height})`,
    );
    check(await sideways(page), `landing ${view.name}: does not scroll sideways`);
    await page.click('#tour-link');
    await page.waitForSelector('.driver-popover', { timeout: 8000 }).catch(() => undefined);
    check(
      (await page.$('.driver-popover')) !== null && page.url().includes('/app-one/'),
      `landing ${view.name}: Take the tour opens the Geopolitics tour`,
    );
    await ctx.close();
  }
} finally {
  await browser.close();
  await new Promise((r) => server.close(r));
}
console.log(log.join('\n'));
console.log(`\n${log.length} checks passed, ${failures.length} failed`);
for (const f of failures) console.log(`FAIL ${f}`);
process.exitCode = failures.length === 0 ? 0 : 1;
