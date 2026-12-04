// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { ADVICE, BANNED, liveSteps } from '@kiroween/skeleton';
import { firstQuestion, layoffsExamples, layoffsSteps } from './onboarding.js';
import { buildAppTwoTree } from './seed.js';
import { LAYOFFS, UNGRADED_NOTE, waitingLine } from './status.js';

/** The parts of the rendered board the tour reads (jsdom has no layout, so the board draws no cells). */
const BOARD = `
<div id="app">
  <main class="board"><div class="vp"><div class="cell">
    <div class="cell-hd cell-hd--full"><div class="cell-title cell-title--q">Microsoft 2026 layoffs</div>
      <span class="cell-slot-value ghost-state">Ungraded</span>
      <p class="cell-waiting">Waiting for WARN filings.</p></div>
    <div class="cell cell--dim"><div class="cell-hd cell-hd--card"><div class="cell-title cell-title--nm">WARN filings</div></div></div>
  </div></div></main>
  <section class="asserts"><span class="rd">4 / 4</span></section>
  <section class="score"><div class="sc"><div class="hl">${UNGRADED_NOTE}</div><div class="srcs"><button class="sr">WARN filings</button></div></div></section>
</div>`;

const tree = buildAppTwoTree();
const root = (): HTMLElement => document.getElementById('app') as HTMLElement;

beforeEach(() => {
  document.body.innerHTML = BOARD;
});

describe('the Layoffs tour', () => {
  it('has six steps, each pointing at something on the board', () => {
    const steps = layoffsSteps(root(), tree);
    expect(steps.map((s) => s.id)).toEqual([
      'question',
      'ungraded',
      'waiting',
      'omens',
      'score',
      'asserts',
    ]);
    expect(liveSteps(steps, document, (e) => e !== null).map((s) => s.id)).toEqual(
      steps.map((s) => s.id),
    );
  });

  it('says what Ungraded means and why: 12 of the 30 settled markets a grade needs', () => {
    const text = layoffsSteps(root(), tree)[1]?.text();
    expect(text).toContain('No score yet: there are too few settled markets to grade it.');
    expect(text).toContain(
      `only ${LAYOFFS.settled.toString()} of the ${LAYOFFS.floor.toString()} settled layoff markets`,
    );
    expect(text).toContain('12 of the 30');
  });

  it('says what will grade it, from the question’s own sources', () => {
    const q = firstQuestion(tree);
    const text = layoffsSteps(root(), tree)[2]?.text();
    expect(q).toBeDefined();
    expect(text).toBe(waitingLine(q as never));
    expect(text).toBe(
      'Waiting for WARN filings, EDGAR 8-K Item 2.05 and Job boards to collect history, and for 12 of 30 settled layoff markets.',
    );
  });

  it('names the omens that are being collected, in the glossary’s words', () => {
    const text = layoffsSteps(root(), tree)[3]?.text();
    expect(text).toContain('WARN filings, EDGAR 8-K Item 2.05 and Job boards are the omens here');
    expect(text).toContain('Still gathering readings or settled markets');
  });

  it('reads the scorecard line and the asserts from the screen', () => {
    const steps = layoffsSteps(root(), tree);
    expect(steps[4]?.text()).toBe(
      '12 settled · floor 30: the scorecard shows how many of the 30 settled markets are in.',
    );
    expect(steps[5]?.text()).toContain('4 / 4 pass');
  });

  it('holds no advice word and no banned word', () => {
    for (const s of layoffsSteps(root(), tree)) {
      expect(ADVICE.test(`${s.title} ${s.text()}`), s.id).toBe(false);
      expect(BANNED.test(`${s.title} ${s.text()}`), s.id).toBe(false);
    }
  });
});

describe('the Layoffs examples', () => {
  it('are three questions, answered from the board’s own counts and sources', () => {
    const ex = layoffsExamples(tree);
    expect(ex.map((e) => e.question)).toEqual([
      'Why isn’t this graded yet?',
      'What will grade it?',
      'Which omens are being collected?',
    ]);
    expect(ex[0]?.answer).toBe(
      'Only 12 of the 30 settled layoff markets a grade needs have settled, and the floor is 30.',
    );
    expect(ex[1]?.answer).toBe(waitingLine(firstQuestion(tree) as never));
    expect(ex[2]?.answer).toBe(
      'WARN filings, EDGAR 8-K Item 2.05 and Job boards: 3 omens, all Collecting.',
    );
  });

  it('highlight an element that is on the board', () => {
    for (const e of layoffsExamples(tree))
      expect(document.querySelector(e.highlight), e.id).not.toBeNull();
  });

  it('hold no advice word and no banned word', () => {
    for (const e of layoffsExamples(tree)) {
      expect(ADVICE.test(`${e.question} ${e.answer}`), e.id).toBe(false);
      expect(BANNED.test(`${e.question} ${e.answer}`), e.id).toBe(false);
    }
  });
});
