/**
 * pnpm grade <tell>
 *
 * Runs the grader for one tell and writes fixtures/omens/cards/<tell>.json.
 * A tell with no settled history gets verdict `ungraded` and weight 0.
 *
 * Hook mode (`pnpm grade --from-hook`): the tell is taken from the saved file's
 * path (JSON on stdin, or $KIRO_FILE_PATH). Files that are not an adapter exit 0
 * silently.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { leadsPriceText } from '../src/evidence/lead.js';
import { tellCard } from '../src/grader/card.js';
import { loadBoardData } from '../src/grader/load.js';
import type { TellCard } from '../src/grader/types.js';
import type { TellAdapter } from '../src/tells/types.js';

const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** Helper modules in tells/ that are not adapters. */
const NOT_ADAPTERS = new Set(['index', 'types']);

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

/** Tell name for a saved file path, or undefined when the file is not an adapter. */
export function tellFromPath(path: string): string | undefined {
  const m = /(?:^|\/)skeleton\/src\/tells\/([a-z0-9-]+)\.ts$/.exec(path.replace(/\\/g, '/'));
  const name = m?.[1];
  if (name === undefined || NOT_ADAPTERS.has(name) || !NAME.test(name)) return undefined;
  return name;
}

/** Find the saved file's path in a hook's stdin JSON (or a bare path). */
export function pathFromHookInput(raw: string): string | undefined {
  const text = raw.trim();
  if (text === '') return undefined;
  let obj: unknown;
  try {
    obj = JSON.parse(text);
  } catch {
    return text.split('\n')[0];
  }
  const keys = ['path', 'file_path', 'filePath', 'file', 'filename'];
  const seek = (o: unknown, depth: number): string | undefined => {
    if (typeof o !== 'object' || o === null || depth > 3) return undefined;
    const rec = o as Record<string, unknown>;
    for (const k of keys) if (typeof rec[k] === 'string') return rec[k];
    for (const v of Object.values(rec)) {
      const f = seek(v, depth + 1);
      if (f !== undefined) return f;
    }
    return undefined;
  };
  return seek(obj, 0);
}

/** Load the adapter in skeleton/src/tells/<name>.ts (it must export `adapter`). */
export async function loadAdapter(name: string, root: string = REPO_ROOT): Promise<TellAdapter> {
  if (!NAME.test(name)) throw new Error(`bad tell name: ${name}`);
  const file = join(root, 'skeleton/src/tells', `${name}.ts`);
  let mod: { adapter?: TellAdapter };
  try {
    mod = (await import(pathToFileURL(file).href)) as { adapter?: TellAdapter };
  } catch (e) {
    throw new Error(`no adapter for "${name}": expected ${file} (${String(e)})`, { cause: e });
  }
  if (mod.adapter === undefined || mod.adapter.name !== name) {
    throw new Error(`${file} must export \`adapter\` with name "${name}"`);
  }
  return mod.adapter;
}

/** Grade one tell and write its card. */
export async function grade(name: string, root: string = REPO_ROOT): Promise<TellCard> {
  const adapter = await loadAdapter(name, root);
  const data = loadBoardData(join(root, 'fixtures/omens/board-data.json'));
  const card = tellCard(adapter, data);
  const dir = join(root, 'fixtures/omens/cards');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${name}.json`), `${JSON.stringify(card, null, 2)}\n`);
  return card;
}

const f2 = (v: number): string => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(2)}`;
const f3 = (v: number): string => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(3)}`;

/** Plain-text score card for the terminal. */
export function formatCard(c: TellCard, leads: string | null = null): string {
  const lines = [
    `${c.tell} · ${c.state} · verdict ${c.verdict} · weight ${c.weight.toString()}`,
    c.rows === null
      ? `n = ${c.n.toString()} settled markets scored${c.lowN ? ' (low n)' : ''}`
      : `${c.rows.toString()} rows · ${c.n.toString()} markets${c.lowN ? ' (low n)' : ''}`,
    `readings ${c.readings.toString()}, fired ${c.fired.toString()}`,
  ];
  if (c.n > 0) {
    lines.push(
      `${c.hits.toString()} hits · ${c.falseAlarms.toString()} false alarms · ${c.misses.toString()} misses`,
    );
    if (c.rows !== null)
      lines.push(`fired on ${c.firedRows.toString()} of ${c.rows.toString()} rows`);
    if (c.pYesGivenFired !== null && c.baseRate !== null) {
      lines.push(
        `P(YES | fired) ${c.pYesGivenFired.toFixed(2)} vs base rate ${c.baseRate.toFixed(2)}`,
      );
    }
    if (c.shrunkWeight !== null) {
      const [w, lo, hi] = c.shrunkWeight;
      lines.push(`shrunk weight ${f2(w)} [${f2(lo)}, ${f2(hi)}]`);
    }
    if (c.deltaBrier !== null) {
      const [d, lo, hi] = c.deltaBrier;
      lines.push(`ΔBrier ${f3(d)} [${f3(lo)}, ${f3(hi)}] vs the market with a base-rate shift`);
    }
    // The line comes from the lead-lag numbers, not from the card's stored string.
    if (leads !== null) lines.push(`leads the price: ${leads}`);
  }
  if (c.verdict === 'ungraded') lines.push('ungraded: no settled history, weight stays 0');
  if (c.verdict === 'killed')
    lines.push('killed under the preregistered kill rule: weight forced to 0');
  return lines.join('\n');
}

async function readStdin(timeoutMs: number): Promise<string> {
  if (process.stdin.isTTY) return '';
  return new Promise((done) => {
    let buf = '';
    const t = setTimeout(() => {
      done(buf);
    }, timeoutMs);
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (d: string) => {
      buf += d;
    });
    process.stdin.on('end', () => {
      clearTimeout(t);
      done(buf);
    });
  });
}

async function main(argv: string[]): Promise<number> {
  let name: string | undefined;
  if (argv.includes('--from-hook')) {
    const path = pathFromHookInput(await readStdin(1000)) ?? process.env['KIRO_FILE_PATH'];
    name = path === undefined ? undefined : tellFromPath(path);
    if (name === undefined) return 0; // not an adapter file: nothing to grade
  } else {
    name = argv.find((a) => !a.startsWith('-'));
  }
  if (name === undefined) {
    process.stderr.write('usage: pnpm grade <tell>\n');
    return 1;
  }
  try {
    const card = await grade(name);
    const data = loadBoardData(join(REPO_ROOT, 'fixtures/omens/board-data.json'));
    process.stdout.write(
      `${formatCard(card, leadsPriceText(data, name))}\nwrote fixtures/omens/cards/${name}.json\n`,
    );
    return 0;
  } catch (e) {
    process.stderr.write(`${e instanceof Error ? e.message : String(e)}\n`);
    return 1;
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main(process.argv.slice(2)).then((code) => {
    process.exit(code);
  });
}
