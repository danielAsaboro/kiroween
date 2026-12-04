/** Command bar: the command list and its filter. Pure. */
import { pathTo } from './desk-model.js';
import type { BoardNode, NoteKind } from './types.js';

export type CommandCode =
  'GO' | 'EVT' | 'WIRE' | 'REC' | 'FWD' | 'WIN' | 'NOTE' | 'SPD' | 'MAX' | 'SET' | 'T0' | 'PLAY';

export interface Command {
  title: string;
  sub?: string;
  code: CommandCode;
  run: () => void;
}

export type DeskTab = 'event' | 'wire' | 'rec' | 'forward';

export interface CommandContext {
  tree: BoardNode;
  flyTo: (id: string) => void;
  setTab: (t: DeskTab) => void;
  setWindow: (hours: number) => void;
  setFeed: (k: NoteKind) => void;
  setSpeed: (s: 1 | 5 | 20) => void;
  seek: (p: number) => void;
  togglePlay: () => void;
  playing: boolean;
  /** Tabs the board has. A board with no replay has none, and no tab commands. */
  tabs: DeskTab[];
  /** Replay position of the largest gap, when the board has a replay. */
  maxGapAt: number | undefined;
  /** Label for a replay position ("Feb 22, 12:00 UTC"). */
  whenOf: (p: number) => string;
  /** Replay position of the settle. */
  settled: number;
  settledLabel: string;
}

export function buildCommands(c: CommandContext): Command[] {
  const out: Command[] = [];
  (function walk(n: BoardNode): void {
    const sub = pathTo(c.tree, n.id)
      .slice(1, -1)
      .map((a) => a.name)
      .join(' › ');
    out.push({
      title: n.name,
      ...(sub !== '' ? { sub } : {}),
      code: 'GO',
      run: () => c.flyTo(n.id),
    });
    for (const k of n.children ?? []) walk(k);
  })(c.tree);

  const tabs: Array<[string, CommandCode, DeskTab]> = [
    ['Event chart', 'EVT', 'event'],
    ['Wire', 'WIRE', 'wire'],
    ['Record', 'REC', 'rec'],
    ['Forward test', 'FWD', 'forward'],
  ];
  for (const [title, code, tab] of tabs.filter(([, , t]) => c.tabs.includes(t)))
    out.push({ title, code, run: () => c.setTab(tab) });

  const wins: Array<[string, number]> = [
    ['12 h', 12],
    ['33 h', 33],
    ['3 d', 72],
    ['Week', 201],
  ];
  for (const [t, h] of wins)
    out.push({ title: `Window ${t}`, code: 'WIN', run: () => c.setWindow(h) });

  const feeds: Array<[string, NoteKind]> = [
    ['All notes', 'all'],
    ['Press notes', 'press'],
    ["Your AI's notes", 'ai'],
  ];
  for (const [title, k] of feeds) out.push({ title, code: 'NOTE', run: () => c.setFeed(k) });

  for (const s of [1, 5, 20] as const) {
    out.push({ title: `Speed ${s.toString()}×`, code: 'SPD', run: () => c.setSpeed(s) });
  }

  if (c.maxGapAt !== undefined) {
    const at = c.maxGapAt;
    out.push({
      title: 'Jump to the biggest disagreement',
      sub: c.whenOf(at),
      code: 'MAX',
      run: () => c.seek(at),
    });
  }
  out.push(
    { title: 'Jump to the settle', sub: c.settledLabel, code: 'SET', run: () => c.seek(c.settled) },
    { title: 'Jump to the start', sub: c.whenOf(0), code: 'T0', run: () => c.seek(0) },
    { title: c.playing ? 'Pause' : 'Play', code: 'PLAY', run: () => c.togglePlay() },
  );
  return out;
}

function score(c: Command, q: string): number {
  if (q === '') return 1;
  const t = c.title.toLowerCase();
  const code = c.code.toLowerCase();
  if (code === q) return 4;
  if (t.startsWith(q)) return 3;
  if (t.includes(q)) return 2;
  if ((c.sub ?? '').toLowerCase().includes(q) || code.startsWith(q)) return 1;
  return 0;
}

/** Rank commands against a query: exact code, title prefix, title, then sub or code prefix. */
export function filterCommands(cmds: readonly Command[], query: string, limit = 10): Command[] {
  const q = query.trim().toLowerCase();
  return cmds
    .map((c, i) => ({ c, i, s: score(c, q) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.c);
}
