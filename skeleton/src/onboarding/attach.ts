import { showAnswer } from './examples.js';
import type { Example } from './examples.js';
import { installOnboardingCss } from './css.js';
import { liveSteps, runTour } from './tour.js';
import type { DriverFactory, RunningTour, TourStep } from './tour.js';

type Store = Pick<Storage, 'getItem' | 'setItem'>;

export interface AttachOptions {
  /** Names the board in storage: omens:tour:<board>. */
  board: string;
  root: HTMLElement;
  steps: () => TourStep[];
  examples: () => Example[];
  storage?: Store | null;
  /** location.search and location.hash, passed in so a test can set them. */
  search?: string;
  hash?: string;
  /** Start by itself on a first visit. On unless a test turns it off. */
  auto?: boolean;
  create?: DriverFactory;
  /** Which elements count as on the screen; a test with no layout says all of them. */
  shown?: (el: Element | null) => boolean;
  /** Something to keep hidden until the tour reaches a step. */
  hold?: { className: string; releaseAt: string };
}

export interface Attached {
  button: HTMLButtonElement;
  start: () => RunningTour | null;
  openPanel: () => void;
  closePanel: () => void;
  panel: HTMLElement;
}

/** Links that name a place on the board: the tour does not start by itself on one. */
const DEEP_LINK = /(?:wallet|tell|market|case)=/;

function safeStore(): Store | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const read = (s: Store | null, key: string): boolean => {
  try {
    return s?.getItem(key) !== null && s?.getItem(key) !== undefined;
  } catch {
    return false;
  }
};
const write = (s: Store | null, key: string): void => {
  try {
    s?.setItem(key, '1');
  } catch {
    // storage may be refused; the tour then runs on every visit, which is harmless
  }
};

/**
 * Give a board its tour: a Tour button in the top bar, a first-visit start, the
 * `?tour=1` start, and the "Try this" panel after the last step.
 */
export function attachOnboarding(o: AttachOptions): Attached {
  const doc = o.root.ownerDocument;
  const store = o.storage === undefined ? safeStore() : o.storage;
  const tourKey = `omens:tour:${o.board}`;
  const tryKey = `omens:try:${o.board}`;
  installOnboardingCss(doc);

  const bar = o.root.querySelector('.tick') ?? o.root;
  const button = doc.createElement('button');
  button.type = 'button';
  button.className = 'tour-btn';
  button.textContent = 'Tour';
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-label', 'Tour: how to read this board');
  bar.appendChild(button);

  const panel = doc.createElement('div');
  panel.className = 'tour-panel';
  panel.id = `tour-panel-${o.board}`;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Tour and examples');
  panel.hidden = true;
  doc.body.appendChild(panel);
  button.setAttribute('aria-controls', panel.id);

  let running: RunningTour | null = null;

  const closePanel = (): void => {
    if (panel.hidden) return;
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
  };

  const start = (): RunningTour | null => {
    closePanel();
    if (running !== null) return running;
    write(store, tourKey);
    const t = runTour({
      steps: o.steps(),
      returnFocus: button,
      ...(o.create !== undefined ? { create: o.create } : {}),
      doc,
      ...(o.shown !== undefined ? { shown: o.shown } : {}),
      ...(o.hold !== undefined ? { hold: o.hold } : {}),
      onEnd: ({ completed }) => {
        running = null;
        // "Try this" is shown once, at the end of the tour.
        if (completed && !read(store, tryKey)) {
          write(store, tryKey);
          openPanel(true);
        }
      },
    });
    running = t;
    return t;
  };

  const build = (): void => {
    panel.textContent = '';
    const go = doc.createElement('button');
    go.type = 'button';
    go.className = 'tour-go';
    const n = liveSteps(o.steps(), doc, o.shown).length;
    go.textContent = `Take the tour (${n.toString()} steps)`;
    go.addEventListener('click', () => start());
    const h = doc.createElement('h2');
    h.textContent = 'Try this';
    const list = doc.createElement('ul');
    for (const ex of o.examples()) {
      const li = doc.createElement('li');
      const b = doc.createElement('button');
      b.type = 'button';
      b.dataset['example'] = ex.id;
      b.textContent = ex.question;
      b.addEventListener('click', () => {
        closePanel();
        void showAnswer(ex, {
          doc,
          returnFocus: button,
          ...(o.create !== undefined ? { create: o.create } : {}),
        });
      });
      li.appendChild(b);
      list.appendChild(li);
    }
    panel.append(go, h, list);
  };

  function openPanel(focusFirstExample = false): void {
    build();
    panel.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    const r = button.getBoundingClientRect();
    const w = Math.min(340, window.innerWidth - 24);
    panel.style.top = `${(r.bottom + 8).toString()}px`;
    panel.style.left = `${Math.max(12, Math.min(r.right - w, window.innerWidth - w - 12)).toString()}px`;
    const first = focusFirstExample
      ? panel.querySelector<HTMLElement>('[data-example]')
      : panel.querySelector<HTMLElement>('.tour-go');
    first?.focus();
  }

  button.addEventListener('click', () => {
    if (panel.hidden) openPanel();
    else {
      closePanel();
    }
  });
  doc.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.hidden) {
      closePanel();
      button.focus();
    }
  });
  doc.addEventListener('click', (e) => {
    if (
      !panel.hidden &&
      e.target instanceof Node &&
      !panel.contains(e.target) &&
      !button.contains(e.target)
    )
      closePanel();
  });

  const search = o.search ?? window.location.search;
  const hash = o.hash ?? window.location.hash;
  const asked = /(?:^|[?&])tour=1(?:&|$)/.test(search);
  const first = (o.auto ?? true) && !read(store, tourKey) && !DEEP_LINK.test(hash);
  if (asked || first) {
    // After the board has been laid out.
    const win = doc.defaultView ?? window;
    win.requestAnimationFrame(() => win.requestAnimationFrame(() => void start()));
  }
  return { button, start, openPanel, closePanel, panel };
}
