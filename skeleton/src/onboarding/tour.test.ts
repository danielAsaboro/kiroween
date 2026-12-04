// @vitest-environment jsdom
import type { Config } from 'driver.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ADVICE } from '../grader/desk.js';
import { BANNED } from '../month/trades.js';
import { blockBoardKeys, isShown, liveSteps, runTour } from './tour.js';
import type { DriverFactory, TourStep } from './tour.js';

const step = (id: string, target: string, text = `text of ${id}`): TourStep => ({
  id,
  target,
  title: `Title ${id}`,
  text: () => text,
});

beforeEach(() => {
  document.body.innerHTML =
    '<div id="a"></div><div id="b" hidden></div><div id="c"><i id="d"></i></div>';
});
afterEach(() => {
  document.body.innerHTML = '';
});

const all = (): boolean => true;

describe('liveSteps', () => {
  const steps = [step('a', '#a'), step('gone', '#nope'), step('c', '#d'), step('bad', ':::')];
  it('keeps a step whose element is there, and leaves out one with nothing to point at', () => {
    expect(liveSteps(steps, document, (e) => e !== null).map((s) => s.id)).toEqual(['a', 'c']);
  });
  it('leaves out a selector the browser does not understand, instead of throwing', () => {
    expect(() => liveSteps([step('bad', ':::')], document, all)).not.toThrow();
  });
  it('counts an element as shown only when it is in the page, not hidden, and has a size', () => {
    expect(isShown(null)).toBe(false);
    const a = document.getElementById('a') as HTMLElement;
    // jsdom has no layout: every element is 0 by 0, so none counts as shown.
    expect(isShown(a)).toBe(false);
    a.getBoundingClientRect = () => ({ width: 10, height: 10 }) as DOMRect;
    expect(isShown(a)).toBe(true);
    const b = document.getElementById('b') as HTMLElement;
    b.getBoundingClientRect = () => ({ width: 10, height: 10 }) as DOMRect;
    expect(isShown(b)).toBe(false);
  });
});

describe('blockBoardKeys', () => {
  const key = (k: string, target: EventTarget = document.body): boolean => {
    const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true });
    target.dispatchEvent(e);
    return e.defaultPrevented;
  };
  it('keeps the arrows, Escape, Space and the board letters from the board while a tour is open', () => {
    const seen = vi.fn();
    document.addEventListener('keydown', seen);
    const stop = blockBoardKeys(window);
    for (const k of ['ArrowLeft', 'ArrowRight', 'Escape', ' ', 's']) key(k);
    expect(seen).not.toHaveBeenCalled();
    key('Tab');
    key('Enter');
    expect(seen).toHaveBeenCalledTimes(2);
    stop();
    key('ArrowLeft');
    expect(seen).toHaveBeenCalledTimes(3);
    document.removeEventListener('keydown', seen);
  });
  it('lets a key through to a field that is being typed in', () => {
    document.body.innerHTML = '<input id="q" />';
    const seen = vi.fn();
    document.addEventListener('keydown', seen);
    const stop = blockBoardKeys(window);
    key('s', document.getElementById('q') as HTMLElement);
    expect(seen).toHaveBeenCalledTimes(1);
    stop();
    document.removeEventListener('keydown', seen);
  });
});

/** A driver that records what it is given and does nothing else. */
function fake() {
  const box: { config?: Config; drove: number[]; destroyed: number } = { drove: [], destroyed: 0 };
  let last = false;
  let at = 0;
  const create: DriverFactory = (config) => {
    box.config = config;
    return {
      moveNext: () => {
        at++;
        config.onHighlightStarted?.(undefined, {}, {} as never);
      },
      movePrevious: () => {
        at--;
        config.onHighlightStarted?.(undefined, {}, {} as never);
      },
      hasNextStep: () => at < (config.steps?.length ?? 0) - 1,
      hasPreviousStep: () => at > 0,
      getActiveIndex: () => at,
      drive: (i?: number) => {
        box.drove.push(i ?? 0);
        at = i ?? 0;
        config.onHighlightStarted?.(undefined, {}, {} as never);
      },
      destroy: () => {
        box.destroyed++;
        config.onDestroyed?.(undefined, {}, {} as never);
      },
      isLastStep: () => last,
      highlight: () => undefined,
    };
  };
  return {
    box,
    create,
    setLast: (v: boolean) => (last = v),
    goTo: (i: number) => {
      at = i;
      box.config?.onHighlightStarted?.(undefined, {}, {} as never);
    },
  };
}

/** A popover with the parts runTour touches. */
function popover() {
  const mk = (tag: string): HTMLElement => document.createElement(tag);
  const wrapper = mk('div');
  const footer = mk('div');
  const nextButton = mk('button');
  footer.appendChild(nextButton);
  const p = {
    wrapper,
    title: mk('div'),
    description: mk('div'),
    footer,
    nextButton,
    closeButton: mk('button'),
  };
  document.body.appendChild(wrapper);
  wrapper.appendChild(footer);
  return p;
}

describe('runTour', () => {
  it('starts on the live steps only, in driver.js, with the board’s own class', () => {
    const f = fake();
    const t = runTour({
      steps: [step('a', '#a'), step('gone', '#nope'), step('c', '#d')],
      create: f.create,
      shown: (e) => e !== null,
    });
    expect(t?.steps.map((s) => s.id)).toEqual(['a', 'c']);
    expect(f.box.drove).toEqual([0]);
    const c = f.box.config as Config;
    expect(c.steps?.map((s) => s.element)).toEqual(['#a', '#d']);
    expect(c.popoverClass).toBe('omens-tour');
    // The keys are ours: driver.js would never see them past the board's block.
    expect(c.allowKeyboardControl).toBe(false);
    expect(c.allowClose).toBe(true);
    expect(c.showProgress).toBe(true);
    expect(c.overlayColor).toBe('#0c0912');
    t?.stop();
  });
  it('does nothing when no step has an element', () => {
    const f = fake();
    expect(
      runTour({ steps: [step('x', '#nope')], create: f.create, shown: (e) => e !== null }),
    ).toBeNull();
    expect(f.box.config).toBeUndefined();
  });
  it('writes a step’s words as text, read when the step is shown, never as markup', () => {
    const f = fake();
    let n = 25;
    const s: TourStep = {
      id: 'a',
      target: '#a',
      title: 'Price <b>now</b>',
      text: () => `The market says ${n}% <img src=x>`,
    };
    const t = runTour({ steps: [s], create: f.create, shown: all });
    const p = popover();
    n = 31;
    (f.box.config as Config).onPopoverRender?.(
      p as never,
      { config: {}, state: { activeIndex: 0 }, driver: {} } as never,
    );
    expect(p.title.textContent).toBe('Price <b>now</b>');
    expect(p.description.textContent).toBe('The market says 31% <img src=x>');
    expect(p.description.querySelector('img')).toBeNull();
    expect(p.title.querySelector('b')).toBeNull();
    t?.stop();
  });
  it('adds a Skip button once, and Skip ends the tour', () => {
    const f = fake();
    const onEnd = vi.fn();
    runTour({ steps: [step('a', '#a')], create: f.create, shown: all, onEnd });
    const p = popover();
    const render = (): void =>
      (f.box.config as Config).onPopoverRender?.(
        p as never,
        { config: {}, state: { activeIndex: 0 }, driver: {} } as never,
      );
    render();
    render();
    const skips = p.footer.querySelectorAll('.tour-skip');
    expect(skips).toHaveLength(1);
    expect(skips[0]?.textContent).toBe('Skip');
    (skips[0] as HTMLElement).click();
    expect(f.box.destroyed).toBe(1);
    expect(onEnd).toHaveBeenCalledWith({ completed: false });
  });
  it('says it completed only when it ended on the last step, and gives focus back', () => {
    const f = fake();
    const back = document.createElement('button');
    document.body.appendChild(back);
    const onEnd = vi.fn();
    runTour({
      steps: [step('a', '#a'), step('c', '#d')],
      create: f.create,
      shown: all,
      returnFocus: back,
      onEnd,
    });
    f.setLast(true);
    (f.box.config as Config).onHighlightStarted?.(undefined, {}, {} as never);
    (f.box.config as Config).onDestroyed?.(undefined, {}, {} as never);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(onEnd).toHaveBeenCalledWith({ completed: true });
    expect(document.activeElement).toBe(back);
    // A second end is ignored.
    (f.box.config as Config).onDestroyed?.(undefined, {}, {} as never);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
  it('keeps the board’s keys quiet while it runs, and lets them back after', () => {
    const f = fake();
    const seen = vi.fn();
    document.addEventListener('keydown', seen);
    const t = runTour({ steps: [step('a', '#a')], create: f.create, shown: all });
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(seen).not.toHaveBeenCalled();
    t?.stop();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(seen).toHaveBeenCalledTimes(1);
    document.removeEventListener('keydown', seen);
  });
  it('keeps a held class on the page until its step, puts it back when going back, and takes it off at the end', () => {
    const f = fake();
    const steps = [step('a', '#a'), step('b', '#d'), step('c', '#c')];
    const t = runTour({
      steps,
      create: f.create,
      shown: all,
      hold: { className: 'hold-b', releaseAt: 'b' },
    });
    expect(document.body.classList.contains('hold-b')).toBe(true);
    f.goTo(1);
    expect(document.body.classList.contains('hold-b')).toBe(false);
    f.goTo(2);
    expect(document.body.classList.contains('hold-b')).toBe(false);
    f.goTo(0);
    expect(document.body.classList.contains('hold-b')).toBe(true);
    // Skipped before the step: it is shown as usual.
    t?.stop();
    expect(document.body.classList.contains('hold-b')).toBe(false);
  });
  it('holds nothing when the step to wait for is not live, or is the first', () => {
    const f = fake();
    runTour({
      steps: [step('a', '#a')],
      create: f.create,
      shown: all,
      hold: { className: 'hold-x', releaseAt: 'missing' },
    })?.stop();
    expect(document.body.classList.contains('hold-x')).toBe(false);
    const g = fake();
    runTour({
      steps: [step('a', '#a')],
      create: g.create,
      shown: all,
      hold: { className: 'hold-x', releaseAt: 'a' },
    })?.stop();
    expect(g.box.config).toBeDefined();
    expect(document.body.classList.contains('hold-x')).toBe(false);
  });
  it('hides the call card by its class, in the stylesheet', () => {
    const f = fake();
    runTour({ steps: [step('a', '#a')], create: f.create, shown: all })?.stop();
    expect(document.getElementById('omens-onboarding')?.textContent).toContain(
      '.tour-hold-call .call { display: none !important; }',
    );
  });
  it('moves on the arrow keys and closes on Esc, without the board seeing any of them', () => {
    const f = fake();
    const seen = vi.fn();
    document.addEventListener('keydown', seen);
    const onEnd = vi.fn();
    runTour({
      steps: [step('a', '#a'), step('b', '#d'), step('c', '#c')],
      create: f.create,
      shown: all,
      onEnd,
    });
    const key = (k: string): void =>
      void document.body.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
    key('ArrowRight');
    key('ArrowRight');
    key('ArrowRight');
    expect(f.box.config?.onHighlightStarted).toBeDefined();
    key('ArrowLeft');
    key('ArrowLeft');
    key('ArrowLeft');
    key('ArrowRight');
    expect(seen).not.toHaveBeenCalled();
    key('Escape');
    expect(onEnd).toHaveBeenCalledWith({ completed: false });
    expect(f.box.destroyed).toBe(1);
    document.removeEventListener('keydown', seen);
  });

  it('puts the stylesheet in the page once', () => {
    const f = fake();
    runTour({ steps: [step('a', '#a')], create: f.create, shown: all })?.stop();
    runTour({ steps: [step('a', '#a')], create: f.create, shown: all })?.stop();
    expect(document.querySelectorAll('#omens-onboarding')).toHaveLength(1);
    expect(document.getElementById('omens-onboarding')?.textContent).toContain('.omens-tour');
  });
  it('is styled from the board’s palette, with no glow', () => {
    const css = document.getElementById('omens-onboarding')?.textContent ?? '';
    for (const hex of ['#FF7518', '#231b2d', '#efe7da'])
      expect(css.toLowerCase()).toContain(hex.toLowerCase());
    expect(css).not.toMatch(/shadow: [^n]/);
    expect(ADVICE.test(css) && BANNED.test(css)).toBe(false);
  });
});
