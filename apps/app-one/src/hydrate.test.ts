import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseBoardData } from '@kiroween/skeleton';
import {
  countsAppOne,
  deltasAppOne,
  epitaphsAppOne,
  hydrateAppOne,
  recordsAppOne,
  seriesAppOne,
  signaturesAppOne,
  sourceLinesAppOne,
} from './hydrate.js';

const data = parseBoardData(
  JSON.parse(
    readFileSync(new URL('../../../fixtures/omens/board-data.json', import.meta.url), 'utf8'),
  ) as unknown,
);
const valOf = hydrateAppOne(data);
const hours = data.replay?.hours ?? [];

describe('hydrateAppOne (re-graded fixture)', () => {
  it('the lead question is never lit: no hour reaches the 5-point line', () => {
    for (let p = 0; p <= hours.length; p++) expect(valOf('iran', p).lit).toBe(false);
  });

  it('the lead question reads M2 from the replay', () => {
    const h = hours[0];
    expect(valOf('iran', 0)).toMatchObject({
      tells: `${((h?.fused ?? 0) * 100).toFixed(1)}%`,
      market: `${((h?.market ?? 0) * 100).toFixed(1)}%`,
    });
  });

  it('tankers cells read in words, against the line, and only the tell’s own cell says Killed', () => {
    expect(valOf('iran.tankers', 0)).toEqual({
      gap: 'Killed',
      tells: '13.0 sd above normal',
      market: '2 sd',
      lit: false,
    });
    // The source cell repeats the value but not the verdict.
    expect(valOf('iran.tankers.adsb', 0)).toEqual({
      gap: '',
      tells: '13.0 sd above normal',
      market: '2 sd',
      lit: false,
    });
    for (const id of ['iran.tankers', 'iran.tankers.adsb']) {
      expect(valOf(id, 30).tells).toBe('1.0 sd above normal');
      expect(valOf(id, 100).tells).toBe('1.2 sd below normal');
      expect(valOf(id, 150).tells).toBe('4.6 sd above normal');
      expect(valOf(id, 150).gap).not.toBe('Pending');
    }
  });

  it('wallet cells read in words, are never lit, and the source cell does not repeat Killed', () => {
    expect(valOf('iran.wallets', 0)).toMatchObject({ gap: 'Killed', lit: false });
    expect(valOf('iran.wallets.poly', 0)).toMatchObject({ gap: '', lit: false });
    expect(valOf('iran.wallets', 0).tells).toBe('$224k from new wallets, 72 h');
    expect(valOf('iran.wallets', 0).short).toBe('$224k, 72 h');
    expect(valOf('iran.wallets', 0).market).toBe('$10k');
  });

  it('a source cell says what the source is, from the tell’s own definition', () => {
    const line = sourceLinesAppOne();
    expect(line('iran.wallets.poly')).toBe(
      'Polymarket trades: wallet age, size and timing. No addresses.',
    );
    expect(line('iran.tankers.adsb')).toBe(
      'adsb.lol daily ADS-B archive: KC-135 and KC-46 in a Europe and Middle East box.',
    );
    expect(line('iran.pizza.pizzint')).toBe('pizzint.watch: no history yet.');
    // The tell's own cell says nothing of the kind, and carries no source line.
    expect(line('iran.tankers')).toBeNull();
    expect(line('hormuz')).toBeNull();
    expect(epitaphsAppOne(data)('iran.tankers.adsb')).toBeNull();
    expect(epitaphsAppOne(data)('iran.tankers')).toContain('Here lies Tankers');
    expect(countsAppOne(data)('iran.wallets.poly')).toBeNull();
    expect(countsAppOne(data)('iran.wallets')).not.toBeNull();
  });

  it('pizza stays Collecting; other questions stay Ungraded', () => {
    expect(valOf('iran.pizza', 0).gap).toBe('Collecting');
    expect(valOf('hormuz', 0).gap).toBe('Ungraded');
    expect(valOf('hormuz.tankers', 0).gap).toBe('Ungraded');
  });
});

describe('app-one live fields for tankers', () => {
  it('has a strip series with the fire line at 0.5', () => {
    const s = seriesAppOne(data)('iran.tankers');
    expect(s?.tells).toHaveLength(hours.length);
    expect(new Set(s?.market)).toEqual(new Set([0.5]));
    expect(s?.tells[0]).toBeGreaterThan(0.5);
    expect(s?.tells[30]).toBeLessThan(0.5);
    expect(seriesAppOne(data)('iran.pizza')).toBeUndefined();
  });

  it('shows the six-hour change in T and flashes on a fire', () => {
    expect(deltasAppOne(data)('iran.tankers', 24).a).toEqual({
      direction: -1,
      display: '▼ 12 T',
    });
    const sig = signaturesAppOne(data);
    expect(sig('iran.tankers', 0)).not.toBe(sig('iran.tankers', 30));
    expect(sig('iran.tankers', 30)).toBe(sig('iran.tankers', 31));
  });
});

describe('records', () => {
  const rec = recordsAppOne(data);
  it('the lead record quotes the model in use against the market', () => {
    expect(rec('iran')).toBe(
      'On 96 settled markets the market alone was closer (Brier 0.198 vs 0.226, lower is better).',
    );
  });
  it('says so when the board beats the market, or ties it', () => {
    const better = structuredClone(data);
    for (const m of better.models ?? []) {
      if (m.inUse === true) m.brier = 0.19;
    }
    expect(recordsAppOne(better)('iran')).toBe(
      'On 96 settled markets the board was closer (Brier 0.190 vs 0.198, lower is better).',
    );
    const tie = structuredClone(data);
    for (const m of tie.models ?? []) {
      if (m.inUse === true) m.brier = tie.models?.find((x) => x.key === 'M0')?.brier ?? 0;
    }
    expect(recordsAppOne(tie)('iran')).toBe(
      'On 96 settled markets the board and the market scored the same (Brier 0.198, lower is better).',
    );
  });
  it('tankers is killed with its n and ΔBrier from the file', () => {
    expect(rec('iran.tankers')).toBe(
      'Killed · adds no skill at 1 week (ΔBrier +0.000 vs the market with a base-rate shift) · 318 rows · 96 markets',
    );
  });
});
