import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseBoardData } from '@kiroween/skeleton';
import {
  deltasAppOne,
  hydrateAppOne,
  recordsAppOne,
  seriesAppOne,
  signaturesAppOne,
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

  it('tankers cells show the T reading against the T ≥ 2 line, and the verdict Killed', () => {
    for (const id of ['iran.tankers', 'iran.tankers.adsb']) {
      expect(valOf(id, 0)).toEqual({ gap: 'Killed', tells: 'T 13', market: 'T ≥ 2', lit: false });
      expect(valOf(id, 30).tells).toBe('T 1');
      expect(valOf(id, 100).tells).toBe('T −1.2');
      expect(valOf(id, 150).tells).toBe('T 4.6');
      expect(valOf(id, 150).gap).not.toBe('Pending');
    }
  });

  it('wallet cells are still Killed and never lit', () => {
    expect(valOf('iran.wallets.poly', 0)).toMatchObject({ gap: 'Killed', lit: false });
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
    expect(rec('iran')).toBe('Brier 0.226 board · 0.198 market · n = 96 settled markets');
  });
  it('tankers is killed with its n and ΔBrier from the file', () => {
    expect(rec('iran.tankers')).toBe(
      'Killed · adds no skill at 1 week (ΔBrier +0.000 vs the market with a base-rate shift) · 318 rows · 96 markets',
    );
  });
});
