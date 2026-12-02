import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

interface Hook {
  name: string;
  trigger: string;
  matcher: string;
  action: { command: string };
}

function load(name: string): Hook {
  const path = fileURLToPath(new URL(`../../.kiro/hooks/${name}.json`, import.meta.url));
  const file = JSON.parse(readFileSync(path, 'utf8')) as { version: string; hooks: Hook[] };
  expect(file.version).toBe('v1');
  const hook = file.hooks[0];
  if (hook === undefined) throw new Error(`${name} has no hook`);
  return hook;
}

// The docs do not say whether a file hook sees a relative or an absolute path,
// so a matcher must work for both.
const ABS = '/Users/me/development/kiroween/';

describe('file-hook matchers work on relative and absolute paths', () => {
  it('grade-new-tell matches tell adapters and nothing else', () => {
    const hook = load('grade-new-tell');
    expect(hook.trigger).toBe('PostFileSave');
    expect(hook.matcher.startsWith('^')).toBe(false);
    const re = new RegExp(hook.matcher);
    for (const name of ['fresh-wallets', 'tankers', 'pizza', 'new-thing-2']) {
      expect(re.test(`skeleton/src/tells/${name}.ts`)).toBe(true);
      expect(re.test(`${ABS}skeleton/src/tells/${name}.ts`)).toBe(true);
    }
    for (const no of [
      'skeleton/src/tells/tells.test.ts',
      'skeleton/src/tells/sub/x.ts',
      'skeleton/src/tells/fresh-wallets.json',
      'skeleton/src/grader/card.ts',
      'apps/app-one/src/main.ts',
      `${ABS}skeleton/src/ui/desk.ts`,
    ]) {
      expect(re.test(no)).toBe(false);
    }
  });

  it('grader-tests-on-save matches grader source and tell specs, relative or absolute', () => {
    const hook = load('grader-tests-on-save');
    expect(hook.matcher.startsWith('^')).toBe(false);
    const re = new RegExp(hook.matcher);
    for (const p of [
      'skeleton/src/grader/desk.ts',
      `${ABS}skeleton/src/grader/card.ts`,
      '.kiro/specs/tell-tankers/requirements.md',
      `${ABS}.kiro/specs/tell-pizza/tasks.md`,
    ]) {
      expect(re.test(p)).toBe(true);
    }
    for (const p of ['skeleton/src/ui/desk.ts', '.kiro/specs/desk/tasks.md', 'README.md']) {
      expect(re.test(p)).toBe(false);
    }
  });

  it('the no-advice hook still matches the write tool by name', () => {
    const re = new RegExp(load('no-advice').matcher);
    expect(re.test('fs_write')).toBe(true);
    expect(re.test('write')).toBe(true);
    expect(re.test('fs_read')).toBe(false);
  });
});
