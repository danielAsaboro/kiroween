// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { frameOf, screenRect } from './camera.js';
import { layoutTree } from './layout.js';
import { mountBoard } from './mount.js';
import type { BoardNode } from './types.js';

const tree: BoardNode = {
  id: 'all',
  kind: 'page',
  name: 'Front page',
  v: 0,
  children: [
    {
      id: 'geo',
      kind: 'section',
      name: 'Geo',
      v: 0,
      children: [
        {
          id: 'q',
          kind: 'question',
          name: 'Lead question',
          v: 0,
          children: [
            {
              id: 'q.s',
              kind: 'source',
              name: 'Tankers',
              v: 0,
              children: [{ id: 'q.s.n', kind: 'node', name: 'adsb', v: 1 }],
            },
          ],
        },
        { id: 'r', kind: 'question', name: 'Other', v: 0.5 },
      ],
    },
  ],
};

describe('front page fills the board', () => {
  it('the framed front page projects to exactly the viewport', () => {
    const layout = layoutTree(tree);
    const r = screenRect(layout, frameOf(layout), 848, 768);
    expect(r.sx).toBeCloseTo(0, 6);
    expect(r.sy).toBeCloseTo(0, 6);
    expect(r.sw).toBeCloseTo(848, 6);
    expect(r.sh).toBeCloseTo(768, 6);
  });

  it('the front page and its sections add no padding frame', () => {
    const layout = layoutTree(tree);
    const section = layout.children[0];
    expect(layout.paddingTop).toBe(0);
    expect(section?.x0).toBe(layout.x0);
    expect(section?.x1).toBe(layout.x1);
    expect(section?.y0).toBe(layout.y0);
    expect(section?.y1).toBe(layout.y1);
    const kids = section?.children ?? [];
    expect(Math.min(...kids.map((k) => k.x0))).toBe(layout.x0);
    expect(Math.max(...kids.map((k) => k.x1))).toBe(layout.x1);
  });

  it('a parent cell reports its header strip, a leaf its whole cell', () => {
    const layout = layoutTree(tree);
    const view = frameOf(layout);
    const q = layout.children[0]?.children[0];
    expect(q).toBeDefined();
    if (q === undefined) return;
    const r = screenRect(q, view, 800, 800);
    expect(r.hh).toBeLessThan(r.sh);
    const leaf = layout.children[0]?.children[1];
    if (leaf === undefined) return;
    const lr = screenRect(leaf, view, 800, 800);
    expect(lr.hh).toBeCloseTo(lr.sh, 6);
  });
});

describe('mountBoard picks tiers from on-screen size', () => {
  const size = { w: 900, h: 700 };
  beforeEach(() => {
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
      configurable: true,
      get: () => size.w,
    });
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
      configurable: true,
      get: () => size.h,
    });
    document.body.innerHTML = '<div id="app"></div>';
  });
  afterEach(() => {
    Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth');
    Reflect.deleteProperty(HTMLElement.prototype, 'clientHeight');
  });

  const mount = (): void => {
    mountBoard({
      root: document.getElementById('app') as HTMLElement,
      title: 'T',
      tree,
      notes: [],
      leadId: 'q',
      valOf: () => ({ gap: 'Collecting', tells: '—', market: '—', lit: false }),
      replayStart: '2026-02-20T00:00:00+00:00',
      initialPlayhead: 0,
    });
  };

  it('gives visible cells a tier by size, not by kind', () => {
    mount();
    const tiers = new Map(
      [...document.querySelectorAll<HTMLElement>('.cell[data-id]')].map((c) => [
        c.dataset['id'],
        c.dataset['tier'],
      ]),
    );
    // The question has the room for a full header; the front page and section have no header.
    expect(tiers.get('q')).toBe('full');
    expect(tiers.get('all')).toBe('tile');
    expect(tiers.get('geo')).toBe('tile');
    // A source and a question are different kinds but both depend on their own size.
    expect(tiers.get('q.s')).not.toBe('tile');
  });

  it('draws the replay bar with a UTC time, speeds and a play button', () => {
    mount();
    expect(document.querySelector('.when')?.textContent).toBe('Feb 20, 00:00 UTC');
    expect([...document.querySelectorAll('.scrub .seg button')].map((b) => b.textContent)).toEqual([
      '1×',
      '5×',
      '20×',
    ]);
    expect(document.querySelector('.play')).not.toBeNull();
  });

  it('draws the top bar controls and the notes filter', () => {
    mount();
    expect([...document.querySelectorAll('.tctl .seg button')].map((b) => b.textContent)).toEqual([
      '12 h',
      '33 h',
      '3 d',
      'Week',
    ]);
    expect((document.querySelector('.tctl .btn:last-child') as HTMLElement).hidden).toBe(true);
    expect([...document.querySelectorAll('.mbar .seg button')].map((b) => b.textContent)).toEqual([
      'All',
      'Press',
      'Your AI',
    ]);
  });
});
