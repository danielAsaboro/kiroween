// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ADVICE } from '../grader/desk.js';
import { BANNED } from '../month/trades.js';
import { TERMS, annotate, define, findTerm, glossary } from './glossary.js';

const html = (s: string): HTMLElement => {
  document.body.innerHTML = `<div id="root">${s}</div>`;
  return document.getElementById('root') as HTMLElement;
};
const terms = (root: Element): string[] =>
  Array.from(root.querySelectorAll('.gl')).map((g) => g.getAttribute('data-term') ?? '');

beforeEach(() => {
  document.body.innerHTML = '';
});
afterEach(() => {
  document.body.innerHTML = '';
});

describe('the definitions', () => {
  it('name the terms the boards use', () => {
    expect(TERMS.map((t) => t.id)).toEqual([
      'fresh-wallet',
      'fill',
      'toward',
      'anchor',
      'base-rate',
      'brier',
      'killed',
      'survives',
      'collecting',
      'sd',
      'unusual',
      'ungraded',
    ]);
  });
  it('are one sentence each, with no figure in them', () => {
    for (const t of TERMS) {
      expect(t.definition.endsWith('.'), t.id).toBe(true);
      expect(t.definition.slice(0, -1).includes('. '), t.id).toBe(false);
      // Only the unusual rule quotes figures, and they are its two constants.
      if (t.id !== 'unusual') expect(/\d/.test(t.definition), t.id).toBe(false);
    }
  });
  it('name both conditions for unusual, from the constants the verdict uses', () => {
    expect(define('unusual')).toBe(
      "Unusual for this market means new-wallet money in the 72 hours before beat at least 95% of the market's earlier 72-hour windows and came to at least $10k.",
    );
    expect(findTerm('Ordinary. Unusual for this market.')?.id).toBe('unusual');
    expect(findTerm('too small to call unusual')?.id).toBe('unusual');
  });
  it('say "omen", never "tell"', () => {
    for (const t of TERMS) {
      expect(/\btells?\b/i.test(t.definition), t.id).toBe(false);
      expect(/\btells?\b/i.test(t.label), t.id).toBe(false);
    }
  });
  it('hold no advice word and none of the six banned words', () => {
    for (const t of TERMS) {
      expect(ADVICE.test(t.definition), t.id).toBe(false);
      expect(BANNED.test(t.definition), t.id).toBe(false);
      expect(ADVICE.test(t.label), t.id).toBe(false);
    }
  });
  it('are what the tour quotes: define() gives the same sentence', () => {
    expect(define('killed')).toBe(TERMS.find((t) => t.id === 'killed')?.definition);
    expect(define('killed')).toMatch(
      /^Killed means it added nothing the market didn’t already know/,
    );
    expect(() => define('nope' as never)).toThrow();
  });
});

describe('findTerm', () => {
  it('finds the earliest term, and skips one already seen', () => {
    expect(findTerm('The Killed omen beat the base rate')).toMatchObject({
      id: 'killed',
      index: 4,
    });
    expect(findTerm('The Killed omen beat the base rate', new Set(['killed']))).toMatchObject({
      id: 'base-rate',
    });
    expect(findTerm('nothing to explain here')).toBeNull();
  });
  it('knows each way the boards say it', () => {
    const id = (s: string): string | undefined => findTerm(s)?.id;
    expect(id('new-wallet fills')).toBe('fresh-wallet');
    expect(id('Fresh wallets 72 h')).toBe('fresh-wallet');
    expect(id('$25k toward YES')).toBe('toward');
    expect(id('P(YES | fired) base-rate shift')).toBe('base-rate');
    expect(id('Brier skill')).toBe('brier');
    expect(id('Ungraded')).toBe('ungraded');
    expect(id('Collecting')).toBe('collecting');
    expect(id('Survives')).toBe('survives');
    expect(id('the anchor time')).toBe('anchor');
    expect(id('126 fills')).toBe('fill');
    expect(id('13.0 sd above normal')).toBe('sd');
    expect(id('13 standard deviations')).toBe('sd');
  });
});

describe('annotate', () => {
  it('underlines the first appearance of each term in a scope, and no more', () => {
    const root = html(
      '<div class="cell"><p>Killed once, then Killed again. Brier and Brier.</p></div>',
    );
    const n = annotate(root.querySelector('.cell') as Element);
    expect(n).toBe(2);
    expect(terms(root)).toEqual(['killed', 'brier']);
    expect(root.textContent).toBe('Killed once, then Killed again. Brier and Brier.');
  });
  it('does it again for the next scope', () => {
    const root = html('<div class="cell"><p>Killed</p></div><div class="cell"><p>Killed</p></div>');
    for (const c of Array.from(root.querySelectorAll('.cell'))) annotate(c);
    expect(terms(root)).toEqual(['killed', 'killed']);
  });
  it('does not wrap twice, and keeps the text as it was', () => {
    const root = html(
      '<div class="cell"><span>new-wallet fills moved $25k toward YES</span></div>',
    );
    const scope = root.querySelector('.cell') as Element;
    expect(annotate(scope)).toBe(3);
    expect(annotate(scope)).toBe(0);
    expect(terms(root)).toEqual(['fresh-wallet', 'fill', 'toward']);
    expect(root.textContent).toBe('new-wallet fills moved $25k toward YES');
  });
  it('makes each underlined term reachable by keyboard', () => {
    const root = html('<div class="cell"><p>Ungraded</p></div>');
    annotate(root.querySelector('.cell') as Element);
    const g = root.querySelector('.gl') as HTMLElement;
    expect(g.tabIndex).toBe(0);
    expect(g.getAttribute('data-term')).toBe('ungraded');
  });
  it('leaves a button, a link, a diagram and a form control alone', () => {
    const root = html(
      '<div class="cell"><button>Killed</button><a href="#">Brier</a><svg><text>Collecting</text></svg><input value="Ungraded" /></div>',
    );
    expect(annotate(root.querySelector('.cell') as Element)).toBe(0);
  });
  it('wraps a term that sits beside an icon in a chip', () => {
    const root = html('<div class="cell"><span class="chip"><i></i>Killed</span></div>');
    annotate(root.querySelector('.cell') as Element);
    expect(root.querySelector('.chip .gl')?.textContent).toBe('Killed');
  });
});

describe('glossary on a board', () => {
  it('underlines what is there, and again after the board repaints', async () => {
    const root = html('<div class="cell"><p>Killed</p></div>');
    const stop = glossary(root);
    expect(terms(root)).toEqual(['killed']);
    // A repaint replaces the text.
    (root.querySelector('.cell') as Element).innerHTML = '<p>Ungraded and Collecting</p>';
    await new Promise((r) => setTimeout(r, 60));
    expect(terms(root)).toEqual(['ungraded', 'collecting']);
    stop();
  });
  it('shows the definition on focus, on a tap, and hides it on Escape', () => {
    const root = html('<div class="cell"><p>Brier score</p></div>');
    const stop = glossary(root);
    const g = root.querySelector('.gl') as HTMLElement;
    const pop = document.querySelector('.gl-pop') as HTMLElement;
    expect(pop.hidden).toBe(true);
    g.focus();
    g.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(pop.hidden).toBe(false);
    expect(pop.textContent).toBe(define('brier'));
    expect(pop.getAttribute('role')).toBe('tooltip');
    expect(g.getAttribute('aria-describedby')).toBe(pop.id);
    g.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(pop.hidden).toBe(true);
    expect(g.hasAttribute('aria-describedby')).toBe(false);
    // A tap opens it, and a second tap closes it.
    g.click();
    expect(pop.hidden).toBe(false);
    g.click();
    expect(pop.hidden).toBe(true);
    // Hover works too.
    g.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    expect(pop.hidden).toBe(false);
    g.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
    expect(pop.hidden).toBe(true);
    stop();
    expect(document.querySelector('.gl-pop')).toBeNull();
  });
  it('closes when the page is tapped elsewhere', () => {
    const root = html('<div class="cell"><p>Brier</p></div><p id="x">elsewhere</p>');
    const stop = glossary(root);
    (root.querySelector('.gl') as HTMLElement).click();
    const pop = document.querySelector('.gl-pop') as HTMLElement;
    expect(pop.hidden).toBe(false);
    (document.getElementById('x') as HTMLElement).click();
    expect(pop.hidden).toBe(true);
    stop();
  });
});
