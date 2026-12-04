import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseBoardData } from '../src/grader/parse.js';
import { landingFigures } from '../src/landing/figures.js';
import {
  caseFile,
  evidenceRows,
  evidenceTells,
  firingLines,
  KINDS,
} from '../src/evidence/evidence.js';
import { leadStory } from '../src/evidence/lead.js';
import { shareText } from '../src/evidence/share.js';
import { whyItDied } from '../src/evidence/why.js';
import { epitaph } from '../src/ui/haunt.js';
import { keeperLine } from '../src/ui/keeper.js';
import { SETTLED } from '../src/ui/replay.js';
import { quietRelays } from '../src/nostr/forward.js';
import { foundLine, ruleLines } from '../src/month/lines.js';
import { parseMonth } from '../src/month/parse.js';
import { BANNED, notable, walletHeader, walletsOf } from '../src/month/trades.js';
import { findAdvice } from './no-advice.js';

const raw: unknown = JSON.parse(
  readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), '../../fixtures/omens/board-data.json'),
    'utf8',
  ),
);
const data = parseBoardData(raw);

describe('the words the board writes about itself', () => {
  it('hold no advice: epitaphs, the verdict, the Keeper and the relay message', () => {
    const texts: string[] = [];
    for (const [tell, t] of Object.entries(data.tells)) {
      const e = epitaph({ tell, ...t });
      if (e !== null) texts.push(e);
    }
    const v = landingFigures(raw).verdict;
    texts.push(
      v.sentence,
      v.brier.plain,
      `${v.brier.skill} ${v.brier.interval}`,
      ...v.rows.flatMap((r) => [`${r.label} ${r.state} ${r.detail}`, r.headline, r.body, r.stats]),
    );
    for (let p = 0; p <= SETTLED; p += 1) {
      const line = keeperLine({ data, playhead: p });
      if (line !== null) texts.push(line);
    }
    for (const tell of Object.keys(data.tells)) {
      const why = whyItDied(data, tell);
      if (why !== null) texts.push(why);
      const share = shareText(data, tell, 'https://example.test/');
      if (share !== null) texts.push(share);
    }
    for (const tell of evidenceTells(data)) {
      for (const k of KINDS) for (const r of evidenceRows(data, tell, k)) texts.push(r.question);
    }
    for (const tell of ['fresh-wallets', 'tankers']) {
      const l = leadStory(data, tell);
      if (l !== null) texts.push(l.headline, l.detail, l.verdictLine, l.shareLine ?? '');
    }
    for (const m of data.walkForward.markets) {
      const c = caseFile(data, m.id);
      if (c !== undefined) texts.push(c.line, ...firingLines(c));
    }
    texts.push(quietRelays(undefined, 0), quietRelays(10_000, 0));
    expect(texts.length).toBeGreaterThan(200);
    for (const t of texts) expect(findAdvice(t), t).toBeUndefined();
  });
});

describe('the words about wallets on the month board', () => {
  const dir = join(dirname(fileURLToPath(import.meta.url)), '../../fixtures/omens');
  // The file the board shows now, and the hand-picked one it replaced, which stays tested.
  for (const file of ['month.json', 'month.hand-picked.json']) {
    it(`no line about a fill or a wallet in ${file} says what the wallet is or knew, or tells anyone what to do`, () => {
      const month = parseMonth(JSON.parse(readFileSync(join(dir, file), 'utf8')) as unknown);
      const texts = [
        month.rules.freshTrades ?? '',
        ...ruleLines(month),
        foundLine(month) ?? '',
        ...month.stories.flatMap((s) => notable(s, month).map((n) => n.text)),
        ...walletsOf(month).map((w) => walletHeader(month, w) ?? ''),
      ];
      if (file === 'month.hand-picked.json') expect(texts.length).toBeGreaterThan(50);
      for (const t of texts) {
        expect(findAdvice(t), t).toBeUndefined();
        expect(BANNED.test(t), t).toBe(false);
      }
    });
  }
});

describe('the Omens power', () => {
  it('holds no advice in any of its files', () => {
    const root = join(dirname(fileURLToPath(import.meta.url)), '../../power/omens');
    const walk = (d: string): string[] =>
      readdirSync(d).flatMap((f) => {
        const p = join(d, f);
        return statSync(p).isDirectory() ? walk(p) : [p];
      });
    const files = walk(root);
    expect(files.length).toBeGreaterThan(5);
    for (const f of files) expect(findAdvice(readFileSync(f, 'utf8')), f).toBeUndefined();
  });
});

describe('no stale lead-lag figure is left in the repository', () => {
  it('the older run’s "reverse p=0.47" appears only in the fixtures it came from', () => {
    const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
    const skip = new Set(['node_modules', 'dist', 'dist-site', '.git', 'hackathon', 'fixtures']);
    const hits: string[] = [];
    const walk = (d: string): void => {
      for (const f of readdirSync(d)) {
        if (skip.has(f)) continue;
        const p = join(d, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(ts|md|html|css|json|png)$/.test(f) && !f.endsWith('.png')) {
          const text = readFileSync(p, 'utf8');
          // lead.test.ts names the old string to prove it is not what is shown.
          if (/reverse p\s*=\s*0\.47/.test(text) && !/(story-text|lead)\.test\.ts$/.test(p))
            hits.push(p);
        }
      }
    };
    walk(root);
    expect(hits).toEqual([]);
  });
});
