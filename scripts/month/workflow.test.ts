import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const file = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../.github/workflows/month-refresh.yml',
);
const text = readFileSync(file, 'utf8');

describe('the month-refresh workflow', () => {
  it('runs only when someone starts it: workflow_dispatch, no schedule, no push', () => {
    const on = /^on:\n((?: {2}.*\n|\n)+)/m.exec(text)?.[1] ?? '';
    expect(on).toMatch(/^ {2}workflow_dispatch:/m);
    expect(on).not.toMatch(/schedule|push|pull_request|cron/);
    expect(text).not.toMatch(/\bcron\b/);
  });
  it('opens a pull request on its own branch and never pushes to main', () => {
    expect(text).toContain('peter-evans/create-pull-request@');
    expect(text).toMatch(/branch: month-refresh\//);
    expect(text).not.toMatch(/git push/);
    expect(text).not.toMatch(/branch: main/);
  });
  it('passes its inputs through the environment, not into the command line text', () => {
    expect(text).toMatch(/env:\n\s+DAYS: \$\{\{ inputs\.days \}\}/);
    expect(text).not.toMatch(/run:.*\$\{\{ inputs\./);
  });
  it('keeps the raw answers in the cache, not in the pull request', () => {
    expect(text).toContain('path: .cache/month');
    expect(text).toContain('add-paths: fixtures/omens/month.json');
  });
});
