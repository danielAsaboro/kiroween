// @vitest-environment jsdom
import type { Config } from 'driver.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attachOnboarding } from './attach.js';
import type { Example } from './examples.js';
import { showAnswer } from './examples.js';
import type { DriverFactory, TourStep } from './tour.js';

/** A storage in memory. */
const memory = (): Pick<Storage, 'getItem' | 'setItem'> & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
};

const steps: TourStep[] = [
  { id: 'one', target: '#one', title: 'One', text: () => 'first' },
  { id: 'two', target: '#two', title: 'Two', text: () => 'second' },
];

/** Every driver the tests start, so none is left holding the board's keys. */
const started: Config[] = [];

function setup() {
  document.body.innerHTML =
    '<div id="app"><header class="tick"></header><i id="one"></i><i id="two"></i><i id="answer"></i></div>';
  const root = document.getElementById('app') as HTMLElement;
  const configs: Config[] = [];
  const highlights: Array<{ element: unknown; popover: unknown }> = [];
  const state = { last: false };
  const create: DriverFactory = (config) => {
    configs.push(config);
    started.push(config);
    return {
      moveNext: () => undefined,
      movePrevious: () => undefined,
      hasNextStep: () => false,
      hasPreviousStep: () => false,
      getActiveIndex: () => 0,
      drive: () => config.onHighlightStarted?.(undefined, {}, {} as never),
      destroy: () => config.onDestroyed?.(undefined, {}, {} as never),
      isLastStep: () => state.last,
      highlight: (s) => void highlights.push(s as never),
    };
  };
  const ran: string[] = [];
  const examples = (): Example[] =>
    ['a', 'b', 'c'].map((id) => ({
      id,
      question: `Question ${id}?`,
      answer: `Answer ${id}.`,
      run: () => void ran.push(id),
      highlight: '#answer',
    }));
  return { root, configs, highlights, state, create, ran, examples };
}

const frames = async (n = 3): Promise<void> => {
  for (let i = 0; i < n; i++) await new Promise((r) => requestAnimationFrame(() => r(undefined)));
};

beforeEach(() => {
  document.body.innerHTML = '';
});
afterEach(() => {
  for (const c of started.splice(0)) c.onDestroyed?.(undefined, {}, {} as never);
  document.body.innerHTML = '';
});

describe('attachOnboarding', () => {
  it('puts a Tour button in the top bar, and nothing else on the screen until it is pressed', () => {
    const s = setup();
    const a = attachOnboarding({
      board: 't',
      root: s.root,
      steps: () => steps,
      examples: s.examples,
      storage: memory(),
      auto: false,
      search: '',
      hash: '',
      create: s.create,
      shown: () => true,
    });
    expect(s.root.querySelector('.tick > .tour-btn')).toBe(a.button);
    expect(a.button.textContent).toBe('Tour');
    expect(a.button.getAttribute('aria-expanded')).toBe('false');
    expect(a.panel.hidden).toBe(true);
    expect(s.configs).toHaveLength(0);
  });

  it('starts by itself on a first visit, remembers it, and does not start on the second', async () => {
    const store = memory();
    const s = setup();
    attachOnboarding({
      board: 't',
      root: s.root,
      steps: () => steps,
      examples: s.examples,
      storage: store,
      search: '',
      hash: '',
      create: s.create,
      shown: () => true,
    });
    await frames();
    expect(s.configs).toHaveLength(1);
    expect(store.data.get('omens:tour:t')).toBe('1');
    // The next visit.
    const s2 = setup();
    attachOnboarding({
      board: 't',
      root: s2.root,
      steps: () => steps,
      examples: s2.examples,
      storage: store,
      search: '',
      hash: '',
      create: s2.create,
      shown: () => true,
    });
    await frames();
    expect(s2.configs).toHaveLength(0);
  });

  it('starts on ?tour=1 even when it was seen, and not by itself on a link to a wallet', async () => {
    const store = memory();
    store.setItem('omens:tour:t', '1');
    const s = setup();
    attachOnboarding({
      board: 't',
      root: s.root,
      steps: () => steps,
      examples: s.examples,
      storage: store,
      search: '?x=1&tour=1',
      hash: '',
      create: s.create,
      shown: () => true,
    });
    await frames();
    expect(s.configs).toHaveLength(1);
    const s2 = setup();
    attachOnboarding({
      board: 'u',
      root: s2.root,
      steps: () => steps,
      examples: s2.examples,
      storage: memory(),
      search: '',
      hash: '#wallet=W73',
      create: s2.create,
      shown: () => true,
    });
    await frames();
    expect(s2.configs).toHaveLength(0);
    const s3 = setup();
    attachOnboarding({
      board: 'u',
      root: s3.root,
      steps: () => steps,
      examples: s3.examples,
      storage: memory(),
      search: '',
      hash: '#story=faa',
      create: s3.create,
      shown: () => true,
    });
    await frames();
    expect(s3.configs).toHaveLength(1);
  });

  it('does not start on ?tour=10 or tour=0', async () => {
    for (const search of ['?tour=10', '?tour=0', '?mytour=1']) {
      const s = setup();
      attachOnboarding({
        board: 't',
        root: s.root,
        steps: () => steps,
        examples: s.examples,
        storage: memory(),
        auto: false,
        search,
        hash: '',
        create: s.create,
        shown: () => true,
      });
      await frames();
      expect(s.configs, search).toHaveLength(0);
    }
  });

  it('runs when the storage is refused', async () => {
    const s = setup();
    const refusing = {
      getItem: () => {
        throw new Error('no');
      },
      setItem: () => {
        throw new Error('no');
      },
    };
    attachOnboarding({
      board: 't',
      root: s.root,
      steps: () => steps,
      examples: s.examples,
      storage: refusing,
      search: '',
      hash: '',
      create: s.create,
      shown: () => true,
    });
    await frames();
    expect(s.configs).toHaveLength(1);
  });

  it('opens the panel from the Tour button: take the tour, and three examples', () => {
    const s = setup();
    const a = attachOnboarding({
      board: 't',
      root: s.root,
      steps: () => steps,
      examples: s.examples,
      storage: memory(),
      auto: false,
      search: '',
      hash: '',
      create: s.create,
      shown: () => true,
    });
    a.button.click();
    expect(a.panel.hidden).toBe(false);
    expect(a.button.getAttribute('aria-expanded')).toBe('true');
    expect(a.panel.querySelector('.tour-go')?.textContent).toBe('Take the tour (2 steps)');
    expect(
      Array.from(a.panel.querySelectorAll('[data-example]')).map((b) => b.textContent),
    ).toEqual(['Question a?', 'Question b?', 'Question c?']);
    // Esc closes it and gives focus back; so does the button again.
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(a.panel.hidden).toBe(true);
    expect(document.activeElement).toBe(a.button);
    a.button.click();
    a.button.click();
    expect(a.panel.hidden).toBe(true);
  });

  it('"Take the tour" in the panel starts it, and an example does what it says', async () => {
    const s = setup();
    const a = attachOnboarding({
      board: 't',
      root: s.root,
      steps: () => steps,
      examples: s.examples,
      storage: memory(),
      auto: false,
      search: '',
      hash: '',
      create: s.create,
      shown: () => true,
    });
    a.button.click();
    (a.panel.querySelector('.tour-go') as HTMLElement).click();
    expect(s.configs).toHaveLength(1);
    expect(a.panel.hidden).toBe(true);
    s.configs[0]?.onDestroyed?.(undefined, {}, {} as never);
    a.button.click();
    (a.panel.querySelector('[data-example="b"]') as HTMLElement).click();
    await frames(4);
    expect(s.ran).toEqual(['b']);
  });

  it('shows "Try this" once, at the end of the tour, and only when it was finished', () => {
    const store = memory();
    const s = setup();
    const a = attachOnboarding({
      board: 't',
      root: s.root,
      steps: () => steps,
      examples: s.examples,
      storage: store,
      auto: false,
      search: '',
      hash: '',
      create: s.create,
      shown: () => true,
    });
    // Skipped: no panel.
    a.start();
    s.configs[0]?.onDestroyed?.(undefined, {}, {} as never);
    expect(a.panel.hidden).toBe(true);
    // Finished: the panel opens, with the first example in focus.
    a.start();
    s.state.last = true;
    s.configs[1]?.onHighlightStarted?.(undefined, {}, {} as never);
    s.configs[1]?.onDestroyed?.(undefined, {}, {} as never);
    expect(a.panel.hidden).toBe(false);
    expect(document.activeElement?.getAttribute('data-example')).toBe('a');
    expect(store.data.get('omens:try:t')).toBe('1');
    // Finished again: not shown a second time.
    a.closePanel();
    a.start();
    s.configs[2]?.onHighlightStarted?.(undefined, {}, {} as never);
    s.configs[2]?.onDestroyed?.(undefined, {}, {} as never);
    expect(a.panel.hidden).toBe(true);
  });
});

describe('showAnswer', () => {
  it('does the example, then highlights its answer with the question and the line', async () => {
    const s = setup();
    const answer = document.getElementById('answer') as HTMLElement;
    answer.getBoundingClientRect = () => ({ width: 5, height: 5 }) as DOMRect;
    const ex = s.examples()[0] as Example;
    const el = await showAnswer(ex, { create: s.create });
    expect(s.ran).toEqual(['a']);
    expect(el).toBe(answer);
    const cfg = s.configs[0] as Config;
    const p = document.createElement('div');
    const popover = {
      title: document.createElement('div'),
      description: document.createElement('div'),
      closeButton: document.createElement('button'),
    };
    cfg.onPopoverRender?.(
      { ...popover, wrapper: p } as never,
      { config: {}, state: {}, driver: {} } as never,
    );
    expect(popover.title.textContent).toBe('Question a?');
    expect(popover.description.textContent).toBe('Answer a.');
  });
  it('gives focus back into a drawer the example opened, not to the board behind it', async () => {
    const s = setup();
    document.body.insertAdjacentHTML(
      'beforeend',
      '<section class="evx-dlg"><button class="evx-close">x</button></section>',
    );
    (document.getElementById('answer') as HTMLElement).getBoundingClientRect = () =>
      ({ width: 5, height: 5 }) as DOMRect;
    await showAnswer(s.examples()[0] as Example, { create: s.create });
    (s.configs[0] as Config).onDestroyed?.(undefined, {}, {} as never);
    expect(document.activeElement?.className).toBe('evx-close');
  });
  it('says the answer against the Tour button when its element is not on the screen', async () => {
    const s = setup();
    const btn = document.createElement('button');
    btn.className = 'tour-btn';
    document.body.appendChild(btn);
    const el = await showAnswer(s.examples()[0] as Example, { create: s.create });
    expect(el).toBe(btn);
  });
});

void vi;
