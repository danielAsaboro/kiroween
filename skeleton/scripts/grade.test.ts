import {
  mkdtempSync,
  mkdirSync,
  copyFileSync,
  readFileSync,
  writeFileSync,
  existsSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPO_ROOT, formatCard, grade, pathFromHookInput, tellFromPath } from './grade.js';
import { parseTellCard } from '../src/grader/card.js';

describe('tellFromPath', () => {
  it('finds the tell for an adapter file', () => {
    expect(tellFromPath('skeleton/src/tells/fresh-wallets.ts')).toBe('fresh-wallets');
    expect(tellFromPath('/Users/me/kiroween/skeleton/src/tells/pizza.ts')).toBe('pizza');
    expect(tellFromPath('C:\\repo\\skeleton\\src\\tells\\tankers.ts')).toBe('tankers');
  });
  it('ignores helpers, tests and other folders', () => {
    for (const p of [
      'skeleton/src/tells/index.ts',
      'skeleton/src/tells/types.ts',
      'skeleton/src/tells/tells.test.ts',
      'skeleton/src/tells/sub/x.ts',
      'skeleton/src/grader/card.ts',
      'skeleton/src/tells/Bad_Name.ts',
    ]) {
      expect(tellFromPath(p)).toBeUndefined();
    }
  });
});

describe('pathFromHookInput', () => {
  it('reads a path from nested hook JSON, flat JSON or a bare path', () => {
    expect(pathFromHookInput('{"tool_input":{"path":"a/b.ts"}}')).toBe('a/b.ts');
    expect(pathFromHookInput('{"file_path":"c.ts"}')).toBe('c.ts');
    expect(pathFromHookInput('skeleton/src/tells/pizza.ts\n')).toBe('skeleton/src/tells/pizza.ts');
    expect(pathFromHookInput('')).toBeUndefined();
    expect(pathFromHookInput('{"x":1}')).toBeUndefined();
  });
});

/** A throwaway repo root holding the real fixture and one adapter file. */
function scratch(adapterSource: string, name: string): string {
  const root = mkdtempSync(join(tmpdir(), 'omens-grade-'));
  mkdirSync(join(root, 'fixtures/omens'), { recursive: true });
  copyFileSync(
    join(REPO_ROOT, 'fixtures/omens/board-data.json'),
    join(root, 'fixtures/omens/board-data.json'),
  );
  mkdirSync(join(root, 'skeleton/src/tells'), { recursive: true });
  writeFileSync(join(root, 'skeleton/src/tells', `${name}.ts`), adapterSource);
  return root;
}

describe('grade', () => {
  it('a brand-new adapter with no history gets ungraded, weight 0, and a card file', async () => {
    const root = scratch(
      `export const adapter = { name: 'new-thing', state: 'Collecting', line: undefined, readings: () => [] };`,
      'new-thing',
    );
    const card = await grade('new-thing', root);
    expect(card).toMatchObject({ verdict: 'ungraded', weight: 0, n: 0, lowN: true });
    const file = join(root, 'fixtures/omens/cards/new-thing.json');
    expect(existsSync(file)).toBe(true);
    expect(parseTellCard(JSON.parse(readFileSync(file, 'utf8')))).toEqual(card);
  });

  it('refuses a missing adapter, a bad name and a mismatched name', async () => {
    const root = scratch(`export const adapter = { name: 'other' };`, 'wrong');
    await expect(grade('missing', root)).rejects.toThrow(/no adapter/);
    await expect(grade('../etc/passwd', root)).rejects.toThrow(/bad tell name/);
    await expect(grade('wrong', root)).rejects.toThrow(/must export/);
  });

  it('grades the real adapters to the committed cards', async () => {
    for (const name of ['fresh-wallets', 'tankers', 'pizza']) {
      const card = await grade(name, scratchFor(name));
      const committed = JSON.parse(
        readFileSync(join(REPO_ROOT, 'fixtures/omens/cards', `${name}.json`), 'utf8'),
      ) as unknown;
      expect(card).toEqual(committed);
    }
  });

  it('prints a card with n, the verdict and the weight', async () => {
    const root = scratch(
      `export const adapter = { name: 'new-thing', state: 'Collecting', line: undefined, readings: () => [] };`,
      'new-thing',
    );
    const text = formatCard(await grade('new-thing', root));
    expect(text).toContain('verdict ungraded');
    expect(text).toContain('weight 0');
    expect(text).toContain('n = 0');
    expect(text).toContain('low n');
  });

  it('prints a graded card as rows and markets, with the counts unchanged', async () => {
    const text = formatCard(await grade('tankers', scratchFor('tankers')));
    expect(text).toContain('318 rows · 96 markets');
    expect(text).not.toContain('n = 145');
    expect(text).toContain('14 hits · 47 false alarms · 84 misses');
    expect(text).toContain('fired on 61 of 318 rows');
  });
});

/** A scratch root that reuses the real adapter source (copied, so the real cards are untouched). */
function scratchFor(name: string): string {
  const root = mkdtempSync(join(tmpdir(), 'omens-real-'));
  mkdirSync(join(root, 'fixtures/omens'), { recursive: true });
  copyFileSync(
    join(REPO_ROOT, 'fixtures/omens/board-data.json'),
    join(root, 'fixtures/omens/board-data.json'),
  );
  // Re-export the real adapter so its relative imports keep working.
  mkdirSync(join(root, 'skeleton/src/tells'), { recursive: true });
  writeFileSync(
    join(root, 'skeleton/src/tells', `${name}.ts`),
    `export { adapter } from ${JSON.stringify(join(REPO_ROOT, 'skeleton/src/tells', `${name}.ts`))};`,
  );
  return root;
}
