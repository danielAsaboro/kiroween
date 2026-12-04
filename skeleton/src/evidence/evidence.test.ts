import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { parseBoardData } from '../grader/parse.js';
import type { BoardData, WalkForwardRow } from '../grader/types.js';
import type { Kind } from './evidence.js';
import {
  KINDS,
  caseFile,
  caseLine,
  evidenceCounts,
  evidenceRows,
  distinctWeeks,
  evidenceTells,
  firingLines,
  readingIsShared,
  weekCounts,
  weekGroups,
  weekLabel,
  formatLine,
  formatReading,
  kindOf,
  shortQuestion,
} from './evidence.js';
import { hashFor, parseHash, shareText } from './share.js';
import { whyItDied } from './why.js';

const raw: unknown = JSON.parse(
  readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), '../../../fixtures/omens/board-data.json'),
    'utf8',
  ),
);
const data: BoardData = parseBoardData(raw);
const rows = data.walkForward.rows;

describe('evidenceRows on the fixture', () => {
  it('recounts exactly the cards: 16/18/82 and 14/47/84', () => {
    for (const tell of ['fresh-wallets', 'tankers']) {
      const t = data.tells[tell];
      const c = evidenceCounts(data, tell);
      expect([c.hit, c.falseAlarm, c.miss], tell).toEqual([t?.hits, t?.falseAlarms, t?.misses]);
      for (const k of KINDS) expect(evidenceRows(data, tell, k)).toHaveLength(c[k]);
    }
    expect(evidenceCounts(data, 'fresh-wallets')).toEqual({ hit: 16, falseAlarm: 18, miss: 82 });
    expect(evidenceCounts(data, 'tankers')).toEqual({ hit: 14, falseAlarm: 47, miss: 84 });
  });

  it('lists a graded tell only', () => {
    expect(evidenceTells(data)).toEqual(['fresh-wallets', 'tankers']);
    expect(evidenceRows(data, 'pizza', 'hit')).toEqual([]);
  });

  it('puts the tell reading, line, prices and the closer on every row, newest first', () => {
    const hits = evidenceRows(data, 'tankers', 'hit');
    expect(hits).toHaveLength(14);
    for (const r of hits) {
      expect(r.field).toBe('T');
      expect(r.line).toBe(2);
      expect(r.reading).not.toBeNull();
      expect(r.reading as number).toBeGreaterThanOrEqual(2);
      expect(r.y).toBe(1);
      expect(['market', 'ours', 'level']).toContain(r.closer);
      expect(r.short.length).toBeLessThanOrEqual(56);
    }
    for (let i = 1; i < hits.length; i++) {
      expect((hits[i - 1] as { t: string }).t >= (hits[i] as { t: string }).t).toBe(true);
    }
    const misses = evidenceRows(data, 'fresh-wallets', 'miss');
    expect(misses.every((r) => (r.reading as number) < 10000 && r.y === 1)).toBe(true);
  });

  it('the forecast with a tell is that tell’s own column', () => {
    const r = evidenceRows(data, 'tankers', 'hit')[0];
    const row = rows.find((x) => x.t === r?.t && x.market === r?.market) as WalkForwardRow;
    expect(r?.ours).toBe(row.m2t);
    const w = evidenceRows(data, 'fresh-wallets', 'hit')[0];
    const wrow = rows.find((x) => x.t === w?.t && x.market === w?.market) as WalkForwardRow;
    expect(w?.ours).toBe(wrow.m2w);
  });
});

/** Random walk-forward data: any readings, any outcomes, any fire lines. */
const dataArb = fc
  .record({
    rows: fc.uniqueArray(
      fc.record({
        market: fc.constantFrom('a', 'b', 'c'),
        day: fc.integer({ min: 1, max: 28 }),
        y: fc.constantFrom<0 | 1>(0, 1),
        T: fc.option(fc.double({ min: -5, max: 8, noNaN: true }), { nil: null }),
        wUsd: fc.double({ min: 0, max: 50_000, noNaN: true }),
        p: fc.double({ min: 0, max: 1, noNaN: true }),
      }),
      { maxLength: 60, selector: (r) => `${r.market}|${r.day.toString()}` },
    ),
    tLine: fc.double({ min: 0, max: 4, noNaN: true }),
    wLine: fc.double({ min: 0, max: 30_000, noNaN: true }),
  })
  .map(({ rows: rs, tLine, wLine }): BoardData => {
    const base = structuredClone(data);
    base.walkForward = {
      markets: ['a', 'b', 'c'].map((id) => ({ id, question: `Question ${id}?`, outcome: 1 })),
      rows: rs.map((r) => ({
        t: `2025-01-${r.day.toString().padStart(2, '0')}`,
        market: r.market,
        pMarket: r.p,
        m1: r.p,
        m2w: r.p,
        m2: r.p,
        m2t: r.p,
        y: r.y,
        T: r.T,
        wUsd: r.wUsd,
      })),
      fireLines: {
        'fresh-wallets': { field: 'wUsd', atLeast: wLine },
        tankers: { field: 'T', atLeast: tLine },
      },
    };
    return base;
  });

describe('evidenceRows properties', () => {
  it('the three kinds partition the rows that fired or resolved YES', () => {
    fc.assert(
      fc.property(dataArb, fc.constantFrom('fresh-wallets', 'tankers'), (d, tell) => {
        const line = d.walkForward.fireLines?.[tell];
        if (line === undefined) return false;
        const expected = d.walkForward.rows.filter((r) => kindOf(r, line) !== null).length;
        const all = KINDS.flatMap((k) => evidenceRows(d, tell, k));
        return all.length === expected;
      }),
    );
  });

  it('no row appears in two kinds', () => {
    fc.assert(
      fc.property(dataArb, fc.constantFrom('fresh-wallets', 'tankers'), (d, tell) => {
        const key = (r: { t: string; market: string }): string => `${r.t}|${r.market}`;
        const sets = KINDS.map((k) => new Set(evidenceRows(d, tell, k).map(key)));
        const sizes = sets.map((s) => s.size);
        const union = new Set(sets.flatMap((s) => [...s]));
        return (
          sizes.reduce((a, b) => a + b, 0) === union.size &&
          sizes.every((n, i) => n === evidenceRows(d, tell, KINDS[i] as 'hit').length)
        );
      }),
    );
  });

  it('hits and false alarms fired, misses did not; hits and misses are YES', () => {
    fc.assert(
      fc.property(dataArb, fc.constantFrom('fresh-wallets', 'tankers'), (d, tell) => {
        const line = d.walkForward.fireLines?.[tell];
        if (line === undefined) return false;
        const fired = (r: { reading: number | null }): boolean =>
          r.reading !== null && r.reading >= line.atLeast;
        return (
          evidenceRows(d, tell, 'hit').every((r) => fired(r) && r.y === 1) &&
          evidenceRows(d, tell, 'falseAlarm').every((r) => fired(r) && r.y === 0) &&
          evidenceRows(d, tell, 'miss').every((r) => !fired(r) && r.y === 1)
        );
      }),
    );
  });

  it('the counts equal the rows listed, and rows come newest first', () => {
    fc.assert(
      fc.property(dataArb, fc.constantFrom('fresh-wallets', 'tankers'), (d, tell) => {
        const c = evidenceCounts(d, tell);
        return KINDS.every((k) => {
          const list = evidenceRows(d, tell, k);
          return (
            list.length === c[k] &&
            list.every((r, i) => i === 0 || (list[i - 1] as { t: string }).t >= r.t)
          );
        });
      }),
    );
  });
});

describe('shortQuestion and formats', () => {
  it('drops the question mark and cuts long questions', () => {
    expect(shortQuestion('Will it happen?')).toBe('Will it happen');
    const long = shortQuestion('x'.repeat(100));
    expect(long.length).toBe(56);
    expect(long.endsWith('…')).toBe(true);
  });

  it('prints readings and lines the way the board does', () => {
    expect(formatReading('wUsd', 854.1)).toBe('$854');
    expect(formatReading('wUsd', 224456)).toBe('$224k');
    expect(formatReading('T', 2.345)).toBe('T 2.3');
    expect(formatReading('T', null)).toBe('—');
    expect(formatLine('wUsd', 10000)).toBe('≥ $10k');
    expect(formatLine('T', 2)).toBe('T ≥ 2');
  });
});

describe('caseFile', () => {
  it('has a week per scored row, both Briers, and a verdict line', () => {
    let total = 0;
    for (const m of data.walkForward.markets) {
      const c = caseFile(data, m.id);
      expect(c, m.id).toBeDefined();
      total += c?.weeks.length ?? 0;
      expect((c?.marketCloser ?? 0) + (c?.oursCloser ?? 0) + (c?.level ?? 0)).toBe(c?.weeks.length);
      expect(c?.outcome).toBe(m.outcome === 1 ? 'YES' : 'NO');
      for (const w of c?.weeks ?? []) {
        expect(w.brierMarket).toBeCloseTo((w.pMarket - (m.outcome as number)) ** 2, 12);
        expect(w.brierOurs).toBeCloseTo((w.ours - (m.outcome as number)) ** 2, 12);
      }
    }
    expect(total).toBe(rows.length);
  });

  it('marks the weeks a tell fired, using the fire lines', () => {
    const fired = data.walkForward.markets.flatMap((m) => caseFile(data, m.id)?.weeks ?? []);
    expect(fired.filter((w) => w.fired.includes('tankers'))).toHaveLength(61);
    expect(fired.filter((w) => w.fired.includes('fresh-wallets'))).toHaveLength(34);
  });

  it('writes the verdict line from the counts', () => {
    expect(caseLine(3, 1, 4)).toBe('The market was closer on 3 of 4 weeks.');
    expect(caseLine(0, 2, 3)).toBe('Ours was closer on 2 of 3 weeks.');
    expect(caseLine(1, 1, 3)).toBe('Ours and the market were each closer on 1 of 3 weeks.');
    expect(caseLine(0, 0, 1)).toBe('Ours and the market were level on all 1 week.');
    const first = caseFile(data, data.walkForward.markets[0]?.id ?? '');
    expect(first?.line).toMatch(/^(The market|Ours|Ours and the market) /);
  });

  it('is undefined for an unknown market', () => {
    expect(caseFile(data, 'nope')).toBeUndefined();
  });
});

describe('whyItDied', () => {
  it('says the wallets lead the price but the forecast has caught up, with the ΔBrier figure', () => {
    const w = whyItDied(data, 'fresh-wallets');
    expect(w).toBe(
      'The wallets move before the price (about 1 h, correlation 0.10 at its peak), but by the weekly forecast the price has already caught up, so adding them made forecasts worse by 0.007 (ΔBrier −0.007 vs the market with a base-rate shift).',
    );
  });

  it('counts the tankers firing, the false alarms and P(YES | fired) against the base rate', () => {
    expect(whyItDied(data, 'tankers')).toBe(
      'It fired 61 times on 14 separate weeks; 47 were false alarms: when it fired, YES came 0.24 of the time, below the 0.31 base rate.',
    );
  });

  it('follows the data: no below-base clause when it is not true, no lead claim without a lead', () => {
    const d = structuredClone(data);
    const t = d.tells['tankers'];
    if (t !== undefined) t.pYesGivenFired = 0.4;
    expect(whyItDied(d, 'tankers')).toBe(
      'It fired 61 times on 14 separate weeks; 47 were false alarms.',
    );
    // The data no longer says they lead: the Granger test now points the other way.
    const ll = d.leadLag?.['fresh-wallets'];
    if (ll !== undefined) ll.grangerPriceToWallet = 0.001;
    expect(whyItDied(d, 'fresh-wallets')).toMatch(
      /^It fired 34 times on 9 separate weeks; 18 were false alarms/,
    );
  });

  it('is null for a tell that is not killed', () => {
    expect(whyItDied(data, 'pizza')).toBeNull();
    expect(whyItDied(data, 'unknown')).toBeNull();
  });
});

describe('shareText', () => {
  it('reads the verdict out of the data', () => {
    expect(shareText(data, 'tankers', 'https://example.test/app-one/')).toBe(
      "Tankers as a strike omen: 14 hits, 47 false alarms (on 14 separate weeks), 84 misses on 96 settled Polymarket markets. Adding it didn't beat the market. https://example.test/app-one/#tell=tankers",
    );
    expect(shareText(data, 'fresh-wallets', 'https://x.test/')).toContain(
      '16 hits, 18 false alarms, 82 misses on 96 settled Polymarket markets',
    );
  });

  it('every number in it matches the rows: counts and separate weeks', () => {
    const text = shareText(data, 'tankers', 'https://x.test/') ?? '';
    const c = evidenceCounts(data, 'tankers');
    const w = new Set(evidenceRows(data, 'tankers', 'falseAlarm').map((r) => r.t)).size;
    expect(text).toContain(
      `${c.hit} hits, ${c.falseAlarm} false alarms (on ${w} separate weeks), ${c.miss} misses`,
    );
    expect(text).toContain(`on ${data.provenance?.nMarketsScored} settled Polymarket markets`);
    // Fresh wallets read one number per market, so they keep the plain counts.
    expect(shareText(data, 'fresh-wallets', 'https://x.test/')).not.toContain('separate weeks');
  });

  it('has nothing to share for a tell with no verdict', () => {
    expect(shareText(data, 'pizza', 'https://x.test/')).toBeNull();
    expect(shareText(data, 'unknown', 'https://x.test/')).toBeNull();
  });

  it('takes its numbers from the data it is given', () => {
    const d = structuredClone(data);
    const t = d.tells['tankers'];
    if (t !== undefined) t.hits = 3;
    if (d.provenance !== undefined) d.provenance.nMarketsScored = 7;
    const text = shareText(d, 'tankers', 'https://x.test/') ?? '';
    expect(text).toContain('3 hits, 47 false alarms');
    expect(text).toContain('on 7 settled Polymarket markets');
  });
});

describe('hash', () => {
  it('round-trips a tell and a market, and ignores anything unknown', () => {
    expect(hashFor({ tell: 'tankers' })).toBe('#tell=tankers');
    expect(hashFor({ tell: 'tankers', evidence: 'miss' })).toBe('#tell=tankers&kind=miss');
    expect(parseHash('#tell=tankers', data)).toEqual({
      kind: 'tell',
      tell: 'tankers',
      evidence: 'hit',
    });
    expect(parseHash('#tell=tankers&kind=falseAlarm', data)).toEqual({
      kind: 'tell',
      tell: 'tankers',
      evidence: 'falseAlarm',
    });
    const id = data.walkForward.markets[0]?.id ?? '';
    expect(parseHash(hashFor({ market: id }), data)).toEqual({ kind: 'market', id });
    expect(parseHash('#tell=pizza', data)).toBeNull();
    expect(parseHash('#market=nope', data)).toBeNull();
    expect(parseHash('', data)).toBeNull();
  });
});

describe('separate weeks', () => {
  /** Recount from the raw rows, without going through evidenceRows. */
  const recount = (tell: 'fresh-wallets' | 'tankers'): Record<Kind, number> => {
    const line = data.walkForward.fireLines?.[tell] as { field: 'T' | 'wUsd'; atLeast: number };
    const weeks: Record<Kind, Set<string>> = {
      hit: new Set(),
      falseAlarm: new Set(),
      miss: new Set(),
    };
    for (const r of rows) {
      const v = r[line.field];
      const fired = v !== null && v !== undefined && v >= line.atLeast;
      if (fired) weeks[r.y === 1 ? 'hit' : 'falseAlarm'].add(r.t);
      else if (r.y === 1) weeks.miss.add(r.t);
    }
    return { hit: weeks.hit.size, falseAlarm: weeks.falseAlarm.size, miss: weeks.miss.size };
  };

  it('distinctWeeks counts each date once', () => {
    expect(distinctWeeks([])).toBe(0);
    expect(distinctWeeks([{ t: 'a' }, { t: 'a' }, { t: 'b' }])).toBe(2);
  });

  it('gives each kind its weeks, recomputed from the rows', () => {
    for (const tell of ['tankers', 'fresh-wallets'] as const) {
      const expected = recount(tell);
      for (const k of KINDS) {
        expect(distinctWeeks(evidenceRows(data, tell, k)), `${tell} ${k}`).toBe(expected[k]);
        expect(weekCounts(data, tell)[k]).toBe(expected[k]);
        // Fewer weeks than rows: one surge is counted once per open market.
        expect(expected[k]).toBeLessThanOrEqual(evidenceRows(data, tell, k).length);
      }
    }
  });

  it("matches the reviewer's figures: tankers 6 and 14, fresh wallets 8 and 6 (hit weeks, false-alarm weeks)", () => {
    const t = recount('tankers');
    const w = recount('fresh-wallets');
    expect([t.hit, t.falseAlarm]).toEqual([6, 14]);
    expect([w.hit, w.falseAlarm]).toEqual([8, 6]);
    expect(weekCounts(data, 'tankers').fired).toBe(14);
  });

  it('counts the weeks a tell fired once, even when a hit and a false alarm share a week', () => {
    const w = weekCounts(data, 'fresh-wallets');
    expect(w.fired).toBeLessThanOrEqual(w.hit + w.falseAlarm);
    expect(w.fired).toBeGreaterThanOrEqual(Math.max(w.hit, w.falseAlarm));
  });

  it('weekGroups: one entry per week, newest first, markets and YES/NO counted from the rows', () => {
    for (const k of KINDS) {
      const groups = weekGroups(data, 'tankers', k);
      expect(groups).toHaveLength(weekCounts(data, 'tankers')[k]);
      expect(groups.reduce((n, g) => n + g.markets.length, 0)).toBe(
        evidenceRows(data, 'tankers', k).length,
      );
      for (const g of groups) {
        const open = rows.filter((r) => r.t === g.t);
        expect(g.open).toBe(open.length);
        expect(g.yes).toBe(open.filter((r) => r.y === 1).length);
        expect(g.yes + g.no).toBe(g.open);
        expect(g.reading.min).toBe(g.reading.max);
      }
      const dates = groups.map((g) => g.t);
      expect([...dates].sort().reverse()).toEqual(dates);
    }
  });

  it('knows that the tanker reading is one number per week and the wallet reading is not', () => {
    expect(readingIsShared(data, 'tankers')).toBe(true);
    expect(readingIsShared(data, 'fresh-wallets')).toBe(false);
  });

  it('writes a line for each week a tell fired in a case file', () => {
    const firedMarket = data.walkForward.markets.find((m) =>
      rows.some((r) => r.market === m.id && (r.T ?? 0) >= 2),
    );
    const c = caseFile(data, firedMarket?.id ?? '');
    const lines = firingLines(c as NonNullable<typeof c>);
    expect(lines.length).toBeGreaterThan(0);
    const w = c?.weeks.find((x) => x.firings.some((f) => f.tell === 'tankers'));
    const f = w?.firings.find((x) => x.tell === 'tankers');
    expect(lines).toContain(
      `${weekLabel(w?.t ?? '')}: tankers at T ${(f?.reading ?? 0).toFixed(1)} (line 2). The market said ${Math.round((w?.pMarket ?? 0) * 100).toString()}%. It settled ${c?.outcome ?? ''}.`,
    );
    expect(
      lines.every((l) =>
        /^[A-Z][a-z]{2} \d+: .+ at .+ \(line .+\)\. The market said \d+%\. It settled (YES|NO)\.$/.test(
          l,
        ),
      ),
    ).toBe(true);
    expect(weekLabel('2025-03-29')).toBe('Mar 29');
  });
});
