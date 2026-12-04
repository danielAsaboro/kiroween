import { describe, expect, it, vi } from 'vitest';
import { buildCommands, filterCommands } from './commands.js';
import type { CommandContext } from './commands.js';
import { frameQuestion, hourAtX, isUnder, leaves } from './desk-model.js';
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
      name: 'Geopolitics',
      v: 0,
      children: [
        {
          id: 'iran',
          kind: 'question',
          name: 'US strikes Iran',
          v: 0,
          children: [
            {
              id: 'iran.wallets',
              kind: 'source',
              name: 'Fresh wallets',
              v: 0,
              children: [{ id: 'iran.wallets.poly', kind: 'node', name: 'Polymarket', v: 1 }],
            },
          ],
        },
        { id: 'hormuz', kind: 'question', name: 'Hormuz closure', v: 1 },
      ],
    },
  ],
};

function ctx(over: Partial<CommandContext> = {}): CommandContext {
  return {
    tree,
    flyTo: vi.fn(),
    setTab: vi.fn(),
    setWindow: vi.fn(),
    setFeed: vi.fn(),
    setSpeed: vi.fn(),
    seek: vi.fn(),
    togglePlay: vi.fn(),
    playing: false,
    tabs: ['event', 'wire', 'rec', 'forward'],
    maxGapAt: 183,
    whenOf: (p) => `hour ${p.toString()}`,
    settled: 200,
    settledLabel: 'Feb 28, 06:15 UTC',
    ...over,
  };
}

describe('buildCommands', () => {
  it('has every node, tab, window, feed, speed and jump with the right codes', () => {
    const cmds = buildCommands(ctx());
    const codes = (c: string): number => cmds.filter((x) => x.code === c).length;
    expect(codes('GO')).toBe(6);
    expect([codes('EVT'), codes('WIRE'), codes('REC'), codes('FWD')]).toEqual([1, 1, 1, 1]);
    expect(codes('WIN')).toBe(4);
    expect(codes('NOTE')).toBe(3);
    expect(codes('SPD')).toBe(3);
    for (const c of ['MAX', 'SET', 'T0', 'PLAY']) expect(codes(c)).toBe(1);
  });

  it('runs the matching action', () => {
    const c = ctx();
    const cmds = buildCommands(c);
    const by = (title: string) => cmds.find((x) => x.title === title);
    by('Hormuz closure')?.run();
    expect(c.flyTo).toHaveBeenCalledWith('hormuz');
    by('Wire')?.run();
    expect(c.setTab).toHaveBeenCalledWith('wire');
    by('Window 3 d')?.run();
    expect(c.setWindow).toHaveBeenCalledWith(72);
    by('Press notes')?.run();
    expect(c.setFeed).toHaveBeenCalledWith('press');
    by('Speed 20×')?.run();
    expect(c.setSpeed).toHaveBeenCalledWith(20);
    by('Jump to the biggest disagreement')?.run();
    expect(c.seek).toHaveBeenCalledWith(183);
    by('Jump to the settle')?.run();
    expect(c.seek).toHaveBeenCalledWith(200);
    by('Jump to the start')?.run();
    expect(c.seek).toHaveBeenCalledWith(0);
    by('Play')?.run();
    expect(c.togglePlay).toHaveBeenCalled();
  });

  it('shows the node path as the subtitle and the jump times', () => {
    const cmds = buildCommands(ctx());
    expect(cmds.find((x) => x.title === 'Polymarket')?.sub).toBe(
      'Geopolitics › US strikes Iran › Fresh wallets',
    );
    expect(cmds.find((x) => x.code === 'MAX')?.sub).toBe('hour 183');
    expect(cmds.find((x) => x.code === 'SET')?.sub).toBe('Feb 28, 06:15 UTC');
  });

  it('offers Pause while playing and no MAX without a replay', () => {
    const cmds = buildCommands(ctx({ playing: true, maxGapAt: undefined }));
    expect(cmds.find((x) => x.code === 'PLAY')?.title).toBe('Pause');
    expect(cmds.some((x) => x.code === 'MAX')).toBe(false);
  });
});

describe('filterCommands', () => {
  const cmds = buildCommands(ctx());

  it('returns the first ten for an empty query', () => {
    expect(filterCommands(cmds, '')).toHaveLength(10);
  });

  it('ranks an exact code first', () => {
    expect(filterCommands(cmds, 'wire')[0]?.code).toBe('WIRE');
    expect(filterCommands(cmds, 'max')[0]?.code).toBe('MAX');
  });

  it('ranks a title prefix above a substring', () => {
    const r = filterCommands(cmds, 'fresh');
    expect(r[0]?.title).toBe('Fresh wallets');
    const r2 = filterCommands(cmds, 'wallets').map((x) => x.title);
    expect(r2[0]).toBe('Fresh wallets');
  });

  it('matches the subtitle and the code prefix, ignoring case', () => {
    expect(filterCommands(cmds, 'GEOPOLITICS').map((x) => x.title)).toContain('Polymarket');
    expect(filterCommands(cmds, 'sp').some((x) => x.code === 'SPD')).toBe(true);
  });

  it('returns nothing for a query that matches nothing', () => {
    expect(filterCommands(cmds, 'zzzz')).toEqual([]);
  });
});

describe('desk-model', () => {
  it('frameQuestion follows the framed node up to its question', () => {
    expect(frameQuestion(tree, 'iran.wallets.poly', 'iran').id).toBe('iran');
    expect(frameQuestion(tree, 'hormuz', 'iran').id).toBe('hormuz');
  });

  it('frameQuestion falls back to the lead on a section or the front page', () => {
    expect(frameQuestion(tree, 'all', 'iran').id).toBe('iran');
    expect(frameQuestion(tree, 'geo', 'iran').id).toBe('iran');
  });

  it('isUnder and leaves', () => {
    expect(isUnder(tree, 'iran', 'iran.wallets.poly')).toBe(true);
    expect(isUnder(tree, 'iran', 'hormuz')).toBe(false);
    expect(isUnder(tree, 'iran', 'iran')).toBe(true);
    expect(leaves(tree).map((n) => n.id)).toEqual(['iran.wallets.poly']);
  });

  it('hourAtX maps a pointer to a replay hour and clamps', () => {
    expect(hourAtX(16, 16, 800, 200, 198)).toBe(0);
    expect(hourAtX(416, 16, 800, 200, 198)).toBe(100);
    expect(hourAtX(5000, 16, 800, 200, 198)).toBe(198);
    expect(hourAtX(-50, 16, 800, 200, 198)).toBe(0);
  });
});
