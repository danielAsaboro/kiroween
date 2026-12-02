import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { chipMode, chooseTier, fitsTier, wrapLines } from './fit.js';
import type { FitContent, Measure } from './fit.js';
import { tierRank } from './tier.js';

/** Fixed-width measurer: every glyph is 0.5 em wide. */
const measure: Measure = (text, font) => {
  const px = Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 12);
  return text.length * px * 0.5;
};

const content = (over: Partial<FitContent> = {}): FitContent => ({
  serif: true,
  headline: 'US strikes Iran by February 28, 2026?',
  name: 'Fresh wallets',
  primary: '25.5%',
  a: '27.6%',
  b: '25.5%',
  c: '+2.1 pts',
  rec: 'Brier 0.226 board · 0.198 market · n = 96 settled markets',
  ...over,
});

describe('wrapLines', () => {
  it('counts wrapped lines greedily', () => {
    expect(wrapLines('aaaa bbbb', '10px x', 100, measure)).toBe(1);
    expect(wrapLines('aaaa bbbb', '10px x', 30, measure)).toBe(2);
  });
  it('reports a word wider than the box as unfit', () => {
    expect(wrapLines('abcdefghij', '10px x', 20, measure)).toBe(99);
  });
});

describe('chipMode', () => {
  it('uses a row when name and state fit side by side', () => {
    expect(chipMode(content(), 400, 30, measure)).toBe('row');
  });
  it('stacks when tall enough and the row does not fit', () => {
    expect(chipMode(content({ c: 'Collecting' }), 140, 60, measure)).toBe('stack');
  });
  it('drops the state rather than clip it', () => {
    expect(chipMode(content({ c: 'Collecting' }), 140, 30, measure)).toBe('name');
  });
  it('returns null when even the name does not fit', () => {
    expect(chipMode(content(), 60, 30, measure)).toBeNull();
  });
});

describe('chooseTier (tier from on-screen size)', () => {
  it('gives a roomy header the full tier', () => {
    expect(chooseTier(500, 300, content(), measure, false).tier).toBe('full');
  });

  it('drops to card when the full slots would not fit the width', () => {
    // 3 slots at 20 px need well over 80 px each; the card needs far less.
    expect(
      chooseTier(300, 200, content({ a: '27.6%', b: '25.5%', c: 'Collecting' }), measure, false)
        .tier,
    ).not.toBe('full');
  });

  it('drops a tier when the headline wraps past two lines', () => {
    const long = content({ headline: 'word '.repeat(40).trim() });
    expect(fitsTier('card', long, 200, 200, measure)).toBe(false);
  });

  it('shrinks the chip to the name only when the state does not fit', () => {
    const c = content({ c: 'Collecting' });
    const choice = chooseTier(140, 30, c, measure, true);
    expect(choice).toMatchObject({ tier: 'chip', chipMode: 'name' });
  });

  it('never picks a text tier whose text does not fit', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 900 }),
        fc.integer({ min: 0, max: 700 }),
        fc.constantFrom('Killed', 'Pending', 'Collecting', '+2.1 pts', 'Ungraded'),
        (sw, hh, state) => {
          const c = content({ c: state });
          const t = chooseTier(sw, hh, c, measure, true);
          if (t.tier === 'card') return fitsTier(t.tier, c, sw, hh, measure);
          if (t.tier === 'full') {
            return t.rec === true
              ? fitsTier('full', c, sw, hh, measure)
              : fitsTier('full', c, sw, hh, measure, false) &&
                  !fitsTier('full', c, sw, hh, measure);
          }
          if (t.tier === 'chip') return chipMode(c, sw, hh, measure) === t.chipMode;
          return true;
        },
      ),
    );
  });

  it('gets a dot when only a small square is left, and a tile when the header is flat', () => {
    expect(chooseTier(40, 16, content(), measure, true).tier).toBe('dot');
    expect(chooseTier(300, 0, content(), measure, false).tier).toBe('tile');
    expect(tierRank(chooseTier(5, 5, content(), measure, true).tier)).toBe(tierRank('tile'));
  });

  it('keeps the full tier, without its record line, when only the record does not fit', () => {
    const c = content({
      rec: 'a long record line that wraps onto several lines of text '.repeat(4),
    });
    // Tall enough for the title, trio and strip, not for the record.
    const choice = chooseTier(340, 200, c, measure, false);
    expect(choice.tier).toBe('full');
    expect(choice.rec).toBe(false);
    expect(fitsTier('full', c, 340, 200, measure)).toBe(false);
    expect(fitsTier('full', c, 340, 200, measure, false)).toBe(true);
  });

  it('shows the record when it fits', () => {
    expect(chooseTier(500, 400, content(), measure, false)).toMatchObject({
      tier: 'full',
      rec: true,
    });
  });

  it('marks only large leaves as lg', () => {
    expect(chooseTier(800, 600, content(), measure, true).lg).toBe(true);
    expect(chooseTier(800, 600, content(), measure, false).lg).toBe(false);
    expect(chooseTier(400, 300, content(), measure, true).lg).toBe(false);
  });
});
