/**
 * The guided tour, on driver.js (MIT, no dependencies). This file owns what is
 * ours: which steps are live, what a step says when it is shown, which keys the
 * board must not see while a step is open, and where focus goes.
 */
import { driver } from 'driver.js';
import type { Config, Driver } from 'driver.js';
import 'driver.js/dist/driver.css';
import { OVERLAY, installOnboardingCss } from './css.js';

export interface TourStep {
  id: string;
  /** A selector for the real element on the screen. */
  target: string;
  title: string;
  /** What the step says, read when it is shown, so a number is the one on the screen then. */
  text: () => string;
  side?: 'top' | 'bottom' | 'left' | 'right';
}

/** A step is live when its element is on the screen: in the document, not hidden, with a size. */
export function isShown(el: Element | null): el is HTMLElement {
  if (el === null || !el.isConnected) return false;
  if (el.closest('[hidden], [inert]') !== null) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

/** The steps whose element is there. A step is never shown with nothing to point at. */
export function liveSteps(
  steps: readonly TourStep[],
  doc: Document = document,
  shown: (el: Element | null) => boolean = isShown,
): TourStep[] {
  return steps.filter((s) => {
    try {
      return shown(doc.querySelector(s.target));
    } catch {
      // A selector this browser does not understand is a step with nothing to point at.
      return false;
    }
  });
}

/** The keys the board answers to: while a tour is open they must reach the tour only. */
const BOARD_KEYS = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Escape',
  ' ',
  's',
  'S',
  'k',
  'K',
]);

const typing = (t: EventTarget | null): boolean =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/** Stop the board's own shortcuts from seeing a key while the tour is open. Returns the way to stop doing so. */
export function blockBoardKeys(win: Window = window): () => void {
  const onKey = (e: Event): void => {
    const k = e as KeyboardEvent;
    if (BOARD_KEYS.has(k.key) && !typing(k.target)) k.stopImmediatePropagation();
  };
  win.addEventListener('keydown', onKey, true);
  return () => win.removeEventListener('keydown', onKey, true);
}

/** What the tour needs from a driver. A test supplies its own. */
export type DriverFactory = (
  config: Config,
) => Pick<Driver, 'drive' | 'destroy' | 'isLastStep' | 'highlight'>;

export interface TourOptions {
  steps: readonly TourStep[];
  /** Where focus goes when the tour ends. */
  returnFocus?: HTMLElement | null;
  /** Called once when the tour ends; `completed` is true when it ended on the last step. */
  onEnd?: (e: { completed: boolean }) => void;
  create?: DriverFactory;
  doc?: Document;
  /** Which elements count as on the screen; a test with no layout says all of them. */
  shown?: (el: Element | null) => boolean;
}

export interface RunningTour {
  steps: TourStep[];
  stop: () => void;
}

/** Start the tour on the steps that are live. Null when none is. */
export function runTour(o: TourOptions): RunningTour | null {
  const doc = o.doc ?? document;
  const steps = liveSteps(o.steps, doc, o.shown);
  if (steps.length === 0) return null;
  installOnboardingCss(doc);
  const unblock = blockBoardKeys(doc.defaultView ?? window);
  let onLast = false;
  let ended = false;

  const end = (): void => {
    if (ended) return;
    ended = true;
    unblock();
    o.returnFocus?.focus();
    o.onEnd?.({ completed: onLast });
  };

  const config: Config = {
    showProgress: true,
    progressText: '{{current}} of {{total}}',
    nextBtnText: 'Next',
    prevBtnText: 'Back',
    doneBtnText: 'Done',
    closeBtnLabel: 'Close the tour',
    allowClose: true,
    allowKeyboardControl: true,
    overlayColor: OVERLAY.color,
    overlayOpacity: OVERLAY.opacity,
    stagePadding: 6,
    stageRadius: 10,
    popoverClass: 'omens-tour',
    smoothScroll: false,
    animate: false,
    steps: steps.map((s) => ({
      element: s.target,
      popover: { title: s.title, description: '…', side: s.side ?? 'bottom', align: 'start' },
    })),
    onHighlightStarted: () => {
      onLast = d.isLastStep();
    },
    onPopoverRender: (popover, { state }) => {
      const step = steps[state.activeIndex ?? 0];
      if (step === undefined) return;
      // Text is set as text, never as markup, and read now.
      popover.title.textContent = step.title;
      popover.description.textContent = step.text();
      if (popover.footer.querySelector('.tour-skip') === null) {
        const skip = doc.createElement('button');
        skip.type = 'button';
        skip.className = 'driver-popover-footer-btn tour-skip';
        skip.textContent = 'Skip';
        skip.addEventListener('click', () => {
          onLast = false;
          d.destroy();
        });
        popover.footer.insertBefore(skip, popover.footer.firstChild);
      }
      popover.nextButton.focus({ preventScroll: true });
    },
    onDestroyed: end,
  };
  const d = (o.create ?? driver)(config);
  d.drive(0);
  return {
    steps,
    stop: () => {
      onLast = false;
      d.destroy();
    },
  };
}

export interface HighlightOptions {
  element: Element;
  title: string;
  text: string;
  returnFocus?: HTMLElement | null;
  create?: DriverFactory;
  doc?: Document;
}

/** Show one answer: the element, and one line about it. */
export function highlightAnswer(o: HighlightOptions): void {
  const doc = o.doc ?? document;
  installOnboardingCss(doc);
  const unblock = blockBoardKeys(doc.defaultView ?? window);
  const d = (o.create ?? driver)({
    allowClose: true,
    showButtons: ['close'],
    showProgress: false,
    closeBtnLabel: 'Close',
    overlayColor: OVERLAY.color,
    overlayOpacity: OVERLAY.opacity,
    stagePadding: 6,
    stageRadius: 10,
    popoverClass: 'omens-tour',
    smoothScroll: false,
    animate: false,
    onPopoverRender: (popover) => {
      popover.title.textContent = o.title;
      popover.description.textContent = o.text;
      popover.closeButton.focus({ preventScroll: true });
    },
    onDestroyed: () => {
      unblock();
      o.returnFocus?.focus();
    },
  });
  d.highlight({
    element: o.element,
    popover: {
      title: o.title,
      description: '…',
      side: 'bottom',
      align: 'start',
      // highlight() starts with no buttons; the close button is the way out.
      showButtons: ['close'],
    },
  });
}
