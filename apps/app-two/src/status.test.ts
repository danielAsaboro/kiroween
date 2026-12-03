import { describe, expect, it } from 'vitest';
import { buildAppTwoTree } from './seed.js';
import { LAYOFFS, LAYOFFS_LINK, UNGRADED_NOTE, waitingLine, waitingOf } from './status.js';

describe('Layoffs status', () => {
  it('writes the counts once and reads them everywhere', () => {
    expect(UNGRADED_NOTE).toBe(
      `${LAYOFFS.settled.toString()} settled · floor ${LAYOFFS.floor.toString()}`,
    );
    expect(LAYOFFS_LINK).toBe(
      'Second board: Layoffs, collecting (12 of 30 settled markets needed)',
    );
  });

  it('says, per question, what it is waiting for, from its own sources', () => {
    const tree = buildAppTwoTree();
    const of = waitingOf(tree);
    expect(of('msft')).toBe(
      'Waiting for WARN filings, EDGAR 8-K Item 2.05 and Job boards to collect history, and for 12 of 30 settled layoff markets.',
    );
    expect(of('meta')).toBe(
      'Waiting for WARN filings and Job boards to collect history, and for 12 of 30 settled layoff markets.',
    );
    expect(of('msft.warn')).toBeNull();
    expect(waitingLine({ id: 'x', kind: 'question', name: 'X', v: 0 })).toBe(
      'Waiting for 12 of 30 settled layoff markets before any score.',
    );
  });
});
