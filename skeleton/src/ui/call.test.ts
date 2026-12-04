import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseBoardData } from '../grader/parse.js';
import {
  CALL_KEY,
  callCounts,
  callLink,
  callPrompt,
  callVerdict,
  readStoredCall,
  storeCall,
} from './call.js';
import { keeperLine } from './keeper.js';
import { SETTLED } from './replay.js';

const raw: unknown = JSON.parse(
  readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), '../../../fixtures/omens/board-data.json'),
    'utf8',
  ),
);
const data = parseBoardData(raw);
const rows = data.walkForward.rows;

/** Recount the tanker record from the raw rows, without the code under test. */
function recount(): { fired: number; hits: number; falseAlarms: number; weeks: number } {
  const line = data.walkForward.fireLines?.['tankers'] as { atLeast: number };
  const fired = rows.filter((r) => r.T !== null && r.T !== undefined && r.T >= line.atLeast);
  return {
    fired: fired.length,
    hits: fired.filter((r) => r.y === 1).length,
    falseAlarms: fired.filter((r) => r.y === 0).length,
    weeks: new Set(fired.map((r) => r.t)).size,
  };
}

describe('callPrompt', () => {
  it('reads the aircraft and the price at the first replay hour', () => {
    const first = data.replay?.hours[0];
    expect(callPrompt(data, 'Will the US strike Iran')).toBe(
      `Feb 20. Tankers are surging: ${first?.tankers_day} aircraft, well above normal. The market says ${Math.round((first?.market ?? 0) * 100)}%. Will the US strike Iran by Feb 28?`,
    );
  });

  it('follows the data, and asks nothing when the tankers were not over their line', () => {
    const edited = structuredClone(data);
    const h = edited.replay?.hours[0];
    if (h !== undefined) {
      h.tankers_day = 31;
      h.market = 0.06;
    }
    expect(callPrompt(edited, 'Q')).toContain('31 aircraft');
    expect(callPrompt(edited, 'Q')).toContain('The market says 6%.');
    if (h !== undefined) h.tanker_T = 0.4;
    expect(callPrompt(edited, 'Q')).toBeNull();
  });
});

describe('callVerdict', () => {
  it('counts the record from the rows', () => {
    const r = recount();
    expect(callCounts(data)).toEqual(r);
    expect(r.hits + r.falseAlarms).toBe(r.fired);
    expect(r.weeks).toBeLessThan(r.fired);
  });

  it('answers a yes and a no, for a strike and for none, with the recounted numbers', () => {
    const { fired, hits, falseAlarms, weeks } = recount();
    const across = `Across all ${fired} tanker surges (on ${weeks} separate weeks)`;
    expect(data.replay?.settled.outcome).toBe('YES');
    expect(callVerdict(data, 'yes')).toBe(
      `You said yes. This time the tankers were right. ${across}, a strike followed ${hits} times.`,
    );
    expect(callVerdict(data, 'no')).toBe(
      `You said no. This time it came. ${across}, saying no would have been right ${falseAlarms} times.`,
    );
    const none = structuredClone(data);
    if (none.replay !== undefined) none.replay.settled.outcome = 'NO';
    expect(callVerdict(none, 'yes')).toContain('You said yes. This time it did not come.');
    expect(callVerdict(none, 'no')).toContain('You said no. This time the tankers were routine.');
  });

  it('changes with the rows it is given', () => {
    const edited = structuredClone(data);
    for (const r of edited.walkForward.rows) if (r.y === 0 && (r.T ?? 0) >= 2) r.y = 1;
    expect(callVerdict(edited, 'no')).toContain('would have been right 0 times');
  });

  it('is the Keeper’s last caption, and only when there is a call', () => {
    expect(keeperLine({ data, playhead: SETTLED, call: 'yes' })).toBe(callVerdict(data, 'yes'));
    expect(keeperLine({ data, playhead: SETTLED })).toContain('omens graded');
    expect(keeperLine({ data, playhead: 10, call: 'yes' })).not.toContain('You said');
  });

  it('links to the false alarms', () => {
    expect(callLink(data)).toBe(`See the ${recount().falseAlarms} times it wasn't`);
  });
});

describe('the session', () => {
  const store = (): Storage => {
    const m = new Map<string, string>();
    return {
      getItem: (k) => m.get(k) ?? null,
      setItem: (k, v) => void m.set(k, v),
    } as Storage;
  };
  it('remembers a call, and nothing else', () => {
    const s = store();
    expect(readStoredCall(s)).toBeNull();
    storeCall(s, 'yes');
    expect(readStoredCall(s)).toBe('yes');
    s.setItem(CALL_KEY, 'maybe');
    expect(readStoredCall(s)).toBeNull();
    expect(readStoredCall(undefined)).toBeNull();
  });
  it('does not fail when storage refuses', () => {
    const bad = {
      getItem: () => {
        throw new Error('no');
      },
      setItem: () => {
        throw new Error('no');
      },
    };
    expect(readStoredCall(bad)).toBeNull();
    expect(() => storeCall(bad, 'no')).not.toThrow();
  });
});
