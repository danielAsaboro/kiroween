import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseBoardData } from '../grader/parse.js';
import {
  NO_LEAD_BELOW,
  SHORT_FRACTION,
  forecastHorizonHours,
  formatP,
  hasLead,
  leadHours,
  leadStory,
  leadsPriceText,
  peakOf,
} from './lead.js';
import { hashFor, parseHash, shareText } from './share.js';

const raw = JSON.parse(
  readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), '../../../fixtures/omens/board-data.json'),
    'utf8',
  ),
) as { scoreTable: { leadlag_T2: Record<string, any>; leadlag_T1: Record<string, any> } }; // eslint-disable-line @typescript-eslint/no-explicit-any
const data = parseBoardData(raw);
const T2 = raw.scoreTable.leadlag_T2;
const T1 = raw.scoreTable.leadlag_T1;

/** Recompute the peak straight from the raw lag table in the file. */
function rawPeak(): { lag: number; r: number } {
  let best = { lag: NaN, r: -Infinity };
  for (const [lag, r] of Object.entries(T2['xcorr'] as Record<string, number>)) {
    if (Number(lag) !== 0 && r > best.r) best = { lag: Number(lag), r };
  }
  return best;
}

describe('the lead-lag evidence in the file', () => {
  it('parses all 49 lags, in order, and both Granger p-values', () => {
    const w = data.leadLag?.['fresh-wallets'];
    expect(w?.xcorr).toHaveLength(49);
    expect(w?.xcorr[0]?.lag).toBe(-24);
    expect(w?.xcorr.at(-1)?.lag).toBe(24);
    expect(w?.markets).toBe(T2['markets']);
    expect(w?.hours).toBe(T2['hours']);
    expect(w?.grangerWalletToPrice).toBe(T2['granger_wallet_to_price_p']);
    expect(data.leadLag?.tankers).toEqual({
      n: T1['n'],
      forward: T1['corr_forward'],
      backward: T1['corr_backward'],
    });
  });

  it('the peak, recomputed from xcorr, is the one the file states', () => {
    const peak = peakOf(data.leadLag?.['fresh-wallets']?.xcorr ?? []);
    expect(peak).toEqual(rawPeak());
    expect(peak?.lag).toBe(T2['peak_lag_excl0']);
    expect(peak?.r).toBe(T2['peak_corr']);
  });
});

describe('leadStory for fresh wallets', () => {
  const story = leadStory(data, 'fresh-wallets');

  it('says who moves first, how strong and how sure, from the recomputed peak', () => {
    const peak = rawPeak();
    expect(story?.headline).toBe(
      `New-wallet money comes first, by about ${peak.lag} hour${peak.lag === 1 ? '' : 's'}. The link is real but weak: correlation ${peak.r.toFixed(2)} at its peak.`,
    );
    expect(story?.headline).toBe(
      'New-wallet money comes first, by about 1 hour. The link is real but weak: correlation 0.10 at its peak.',
    );
  });

  it('gives the sample and both Granger tests', () => {
    expect(story?.detail).toBe(
      `${T2['markets']} markets, ${(T2['hours'] as number).toLocaleString('en-US')} hours. Wallets → price: p < 1e-17. Price → wallets: p = 0.45.`,
    );
  });

  it('ties the lead to the grade through the forecast horizon and the verdict', () => {
    expect(forecastHorizonHours(data)).toBe(168);
    expect(data.tells['fresh-wallets']?.verdict).toBe('killed');
    expect(story?.verdictLine).toBe(
      "An hour's head start is too short for a weekly forecast, so it doesn't change the grade.",
    );
    const longer = structuredClone(data);
    const w = longer.leadLag?.['fresh-wallets'];
    if (w !== undefined) w.xcorr = w.xcorr.map((x) => (x.lag === 20 ? { ...x, r: 0.5 } : x));
    expect(leadStory(longer, 'fresh-wallets')?.verdictLine).toBe(
      'The grade rests on the settled record above, not on this.',
    );
  });

  it('has one bar per lag with the peak marked once', () => {
    expect(story?.bars).toHaveLength(49);
    expect(story?.bars.filter((b) => b.peak === true).map((b) => b.lag)).toEqual([rawPeak().lag]);
    expect(story?.bars.find((b) => b.lag === 0)?.label).toBe('0');
    expect(story?.bars[0]?.label).toBe('−24');
  });

  it('says "real" only when the leader passes and the other direction does not', () => {
    const edit = (g1: number, g2: number): string => {
      const d = structuredClone(data);
      const w = d.leadLag?.['fresh-wallets'];
      if (w !== undefined) {
        w.grangerWalletToPrice = g1;
        w.grangerPriceToWallet = g2;
      }
      return leadStory(d, 'fresh-wallets')?.headline ?? '';
    };
    expect(edit(0.001, 0.5)).toContain('The link is real but weak');
    expect(edit(0.02, 0.5)).toContain('do not settle whether the link is real');
    expect(edit(0.001, 0.03)).toContain('do not settle whether the link is real');
    expect(edit(0.001, 0.5)).not.toContain('do not settle');
  });

  it('follows the data: a price-first peak, a stronger link, other wording', () => {
    const d = structuredClone(data);
    const w = d.leadLag?.['fresh-wallets'];
    if (w !== undefined) {
      w.xcorr = w.xcorr.map((x) => (x.lag === -3 ? { ...x, r: 0.4 } : x));
      w.grangerPriceToWallet = 0.001;
      w.grangerWalletToPrice = 0.9;
    }
    const s = leadStory(d, 'fresh-wallets');
    expect(s?.headline).toBe(
      'The price comes first, by about 3 hours. The link is real and moderate: correlation 0.40 at its peak.',
    );
    expect(s?.shareLine).toBe('The price moves about 3 h before them (moderate, r 0.40).');
  });

  it('writes the share line from the story', () => {
    expect(story?.shareLine).toBe('They move about 1 h before the price (weak, r 0.10).');
    const text = shareText(data, 'fresh-wallets', 'https://x.test/') ?? '';
    expect(text).toContain(
      "Adding it didn't beat the market. They move about 1 h before the price (weak, r 0.10).",
    );
    expect(shareText(data, 'tankers', 'https://x.test/')).not.toContain('before the price');
  });

  it('formats p-values', () => {
    expect(formatP(1.74e-18)).toBe('p < 1e-17');
    expect(formatP(0.4459)).toBe('p = 0.45');
    expect(formatP(0.0004)).toBe('p < 1e-3');
    expect(formatP(0.03)).toBe('p = 0.03');
  });

  it('SHORT_FRACTION and the bands are named, not buried', () => {
    expect(SHORT_FRACTION).toBeGreaterThan(0);
    expect(NO_LEAD_BELOW).toBe(0.1);
  });
});

describe('leadStory for tankers', () => {
  it('says there is no lead, with the two lagged correlations as bars', () => {
    const s = leadStory(data, 'tankers');
    expect(s?.kind).toBe('pair');
    expect(s?.headline).toBe('No lead: tanker counts and the price move together or not at all.');
    expect(s?.detail).toBe(`n = ${T1['n']}. Forward: correlation −0.06. Back: correlation −0.08.`);
    expect(s?.bars.map((b) => [b.label, b.r])).toEqual([
      ['Forward', T1['corr_forward']],
      ['Back', T1['corr_backward']],
    ]);
    expect(s?.verdictLine).toBe('With no lead, the grade stands on the settled record above.');
  });

  it('uses that headline only when both correlations are under 0.1', () => {
    const d = structuredClone(data);
    if (d.leadLag?.tankers !== undefined) d.leadLag.tankers.forward = 0.25;
    const s = leadStory(d, 'tankers');
    expect(s?.headline).not.toContain('No lead');
    expect(s?.headline).toBe(
      'The data shows a link: tanker counts and the price line up at 0.25 forward and −0.08 back.',
    );
  });

  it('has nothing for a tell with no lead-lag data', () => {
    expect(leadStory(data, 'pizza')).toBeNull();
    const bare = structuredClone(data);
    delete bare.leadLag;
    expect(leadStory(bare, 'tankers')).toBeNull();
  });
});

describe('the "Leads the price" line', () => {
  const rawTells = raw as unknown as { tells: Record<string, { leadsPrice: string }> };

  it('is computed from the lead-lag numbers: the newest run, not the stored string', () => {
    const w = leadsPriceText(data, 'fresh-wallets');
    expect(w).toBe(
      `about ${T2['peak_lag_excl0']} h (Granger p<1e-17, reverse p=${(T2['granger_price_to_wallet_p'] as number).toFixed(2)})`,
    );
    expect(w).toBe('about 1 h (Granger p<1e-17, reverse p=0.45)');
    // The stored string is from an older run; it must not be what is shown.
    expect(rawTells.tells['fresh-wallets']?.leadsPrice).toContain('reverse p=0.47');
    expect(w).not.toBe(rawTells.tells['fresh-wallets']?.leadsPrice);
  });

  it('writes the tanker line in the stored format, from the correlations', () => {
    expect(leadsPriceText(data, 'tankers')).toBe(
      `no (lagged corr ${(T1['corr_forward'] as number).toFixed(2)} forward, ${(T1['corr_backward'] as number).toFixed(2)} back, n=${T1['n']})`,
    );
    expect(leadsPriceText(data, 'tankers')).toBe(rawTells.tells['tankers']?.leadsPrice);
  });

  it('follows the data, and is null when there is none', () => {
    const d = structuredClone(data);
    const w = d.leadLag?.['fresh-wallets'];
    if (w !== undefined) {
      w.grangerPriceToWallet = 0.2;
      w.xcorr = w.xcorr.map((x) => (x.lag === 3 ? { ...x, r: 0.3 } : x));
    }
    expect(leadsPriceText(d, 'fresh-wallets')).toBe('about 3 h (Granger p<1e-17, reverse p=0.20)');
    expect(leadHours(d, 'fresh-wallets')).toBe(3);
    if (w !== undefined) w.grangerPriceToWallet = 0.001;
    expect(leadsPriceText(d, 'fresh-wallets')).toMatch(
      /^no \(Granger p<1e-17, reverse p<1e-3, peak correlation 0\.30 at 3 h\)$/,
    );
    expect(hasLead(d, 'fresh-wallets')).toBe(false);
    expect(leadsPriceText(data, 'pizza')).toBeNull();
    const bare = structuredClone(data);
    delete bare.leadLag;
    expect(leadsPriceText(bare, 'tankers')).toBeNull();
  });

  it('a tanker correlation of 0.1 or more is not called "no"', () => {
    const d = structuredClone(data);
    if (d.leadLag?.tankers !== undefined) d.leadLag.tankers.forward = 0.2;
    expect(leadsPriceText(d, 'tankers')).toMatch(/^some \(lagged corr 0\.20 forward/);
  });
});

describe('the #view=lead hash', () => {
  it('round-trips, and is ignored for a tell with no evidence', () => {
    expect(hashFor({ tell: 'fresh-wallets', view: 'lead' })).toBe('#tell=fresh-wallets&view=lead');
    expect(parseHash('#tell=fresh-wallets&view=lead', data)).toEqual({
      kind: 'tell',
      tell: 'fresh-wallets',
      evidence: 'hit',
      view: 'lead',
    });
    expect(parseHash('#tell=tankers&view=lead', data)).toMatchObject({ view: 'lead' });
    expect(parseHash('#tell=fresh-wallets', data)).toEqual({
      kind: 'tell',
      tell: 'fresh-wallets',
      evidence: 'hit',
    });
  });
});
