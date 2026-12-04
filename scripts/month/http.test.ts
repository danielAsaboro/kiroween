import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Http, type Policy } from './http.js';
import { gdeltRefused } from './sources.js';
import { GDELT_BACKOFF_MS, GDELT_GAP_MS } from './rules.js';

const GDELT: Policy = { gapMs: GDELT_GAP_MS, backoffMs: GDELT_BACKOFF_MS };

let dir = '';
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'month-http-'));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

/** A client on a fake clock: sleeping moves the clock, and each call is answered from a script. */
function rig(script: Array<{ status: number; body: string } | 'throw'>) {
  let clock = 1_000_000;
  const calls: number[] = [];
  const waits: number[] = [];
  let i = 0;
  const http = new Http({
    cacheDir: dir,
    now: () => clock,
    sleep: (ms) => {
      waits.push(ms);
      clock += ms;
      return Promise.resolve();
    },
    log: () => undefined,
    fetchImpl: () => {
      calls.push(clock);
      const next = script[Math.min(i++, script.length - 1)];
      if (next === 'throw') return Promise.reject(new Error('fetch failed'));
      return Promise.resolve(
        new Response((next as { body: string }).body, {
          status: (next as { status: number }).status,
        }),
      );
    },
  });
  return { http, calls, waits };
}

describe('the cache', () => {
  it('keeps a good answer and does not fetch it again', async () => {
    const r = rig([{ status: 200, body: '{"a":1}' }]);
    const a = await r.http.get('https://x.test/a', { policy: GDELT, key: 'gdelt' });
    const b = await r.http.get('https://x.test/a', { policy: GDELT, key: 'gdelt' });
    expect(a).toEqual({ ok: true, body: '{"a":1}', cached: false });
    expect(b).toEqual({ ok: true, body: '{"a":1}', cached: true });
    expect(r.calls).toHaveLength(1);
    expect(await readdir(dir)).toHaveLength(1);
  });
  it('keeps answers that change by the day apart', async () => {
    const r = rig([
      { status: 200, body: '1' },
      { status: 200, body: '2' },
    ]);
    const a = await r.http.get('https://x.test/a', { policy: GDELT, key: 'k', salt: '2026-12-04' });
    const b = await r.http.get('https://x.test/a', { policy: GDELT, key: 'k', salt: '2026-12-05' });
    expect([a, b].map((x) => (x.ok ? x.body : ''))).toEqual(['1', '2']);
  });
  it('does not keep an answer that failed', async () => {
    const r = rig([{ status: 404, body: 'no' }]);
    const a = await r.http.get('https://x.test/a', { policy: GDELT, key: 'k' });
    expect(a).toMatchObject({ ok: false, status: 404 });
    expect(await readdir(dir)).toHaveLength(0);
  });
});

describe('the pace', () => {
  it('waits 6 s between GDELT calls', async () => {
    const r = rig([{ status: 200, body: '1' }]);
    await r.http.get('https://x.test/1', { policy: GDELT, key: 'gdelt' });
    await r.http.get('https://x.test/2', { policy: GDELT, key: 'gdelt' });
    await r.http.get('https://x.test/3', { policy: GDELT, key: 'gdelt' });
    expect((r.calls[1] ?? 0) - (r.calls[0] ?? 0)).toBeGreaterThanOrEqual(6000);
    expect((r.calls[2] ?? 0) - (r.calls[1] ?? 0)).toBeGreaterThanOrEqual(6000);
    expect(r.waits.every((w) => w <= 6000)).toBe(true);
  });
  it('does not make a cached answer wait', async () => {
    const r = rig([{ status: 200, body: '1' }]);
    await r.http.get('https://x.test/1', { policy: GDELT, key: 'gdelt' });
    r.waits.length = 0;
    await r.http.get('https://x.test/1', { policy: GDELT, key: 'gdelt' });
    expect(r.waits).toEqual([]);
  });
  it('keeps a separate gap for each key', async () => {
    const r = rig([{ status: 200, body: '1' }]);
    await r.http.get('https://x.test/1', { policy: GDELT, key: 'gdelt' });
    await r.http.get('https://y.test/1', { policy: { gapMs: 100, backoffMs: [] }, key: 'other' });
    expect(r.waits).toEqual([]);
  });
});

describe('backoff', () => {
  it('waits 60 s, then 120 s, on errors, and then gets through', async () => {
    const r = rig([
      { status: 429, body: 'Please limit requests to one every 5 seconds' },
      'throw',
      { status: 200, body: '{"ok":true}' },
    ]);
    const a = await r.http.get('https://x.test/a', { policy: GDELT, key: 'gdelt' });
    expect(a).toMatchObject({ ok: true, body: '{"ok":true}' });
    expect(r.waits.filter((w) => w >= 60_000)).toEqual([60_000, 120_000]);
    expect(r.calls).toHaveLength(3);
  });
  it('gives up after six backoffs, and says so rather than answering empty', async () => {
    const r = rig([{ status: 429, body: 'slow down' }]);
    const a = await r.http.get('https://x.test/a', { policy: GDELT, key: 'gdelt' });
    expect(a).toEqual({ ok: false, status: 429, error: 'HTTP 429' });
    expect(r.calls).toHaveLength(7);
    expect(r.waits.filter((w) => w >= 60_000)).toEqual([
      60_000, 120_000, 240_000, 480_000, 960_000, 1_920_000,
    ]);
    expect(await readdir(dir)).toHaveLength(0);
  });
  it('treats a 200 that is not the answer (GDELT’s plain-text throttle) as an error', async () => {
    const r = rig([
      { status: 200, body: 'Please limit requests to one every 5 seconds' },
      { status: 200, body: '{"timeline":[]}' },
    ]);
    const a = await r.http.get('https://x.test/a', {
      policy: GDELT,
      key: 'gdelt',
      validate: (b) => b.startsWith('{'),
    });
    expect(a).toMatchObject({ ok: true, body: '{"timeline":[]}' });
    expect(r.waits).toContain(60_000);
  });
  it('does not wait on a query GDELT refuses with a 200 and a line of text', async () => {
    const r = rig([{ status: 200, body: 'The specified phrase is too short.\n' }]);
    const a = await r.http.get('https://x.test/a', {
      policy: GDELT,
      key: 'gdelt',
      validate: (b) => b.startsWith('{'),
      refused: (b) => b.startsWith('The specified'),
    });
    expect(a).toEqual({
      ok: false,
      status: 200,
      error: 'refused: The specified phrase is too short.',
      final: true,
    });
    expect(r.calls).toHaveLength(1);
    expect(r.waits.every((w) => w < 60_000)).toBe(true);
    expect(await readdir(dir)).toHaveLength(0);
  });
  it('does not wait on an error that waiting will not fix', async () => {
    const r = rig([{ status: 400, body: 'bad' }]);
    const a = await r.http.get('https://x.test/a', { policy: GDELT, key: 'gdelt' });
    expect(a).toMatchObject({ ok: false, status: 400 });
    expect(r.calls).toHaveLength(1);
  });
});

describe('what GDELT refuses', () => {
  it('is a query it will not run, not a throttle and not an answer', () => {
    expect(gdeltRefused('The specified phrase is too short.\n')).toBe(true);
    expect(gdeltRefused('The specified phrase is too common.')).toBe(true);
    expect(gdeltRefused('{"timeline":[]}')).toBe(false);
    expect(gdeltRefused('Please limit requests to one every 5 seconds')).toBe(false);
    expect(gdeltRefused('')).toBe(false);
  });
});
