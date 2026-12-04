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

/** At least this far from each side of the screen. */
export const EDGE = 12;

/** Keep a popover inside the screen, EDGE pixels from each side. driver.js places it; this only nudges. */
export function keepInside(el: HTMLElement, win: Window = window): void {
  const r = el.getBoundingClientRect();
  const vw = win.innerWidth;
  if (r.width === 0) return;
  let left = r.left;
  if (r.right > vw - EDGE) left -= r.right - (vw - EDGE);
  if (left < EDGE) left = EDGE;
  if (left !== r.left) {
    el.style.left = `${left.toString()}px`;
    el.style.right = 'auto';
  }
}

/** What the tour does with a key it keeps from the board. */
export interface TourKeys {
  next?: () => void;
  back?: () => void;
  close?: () => void;
}

/**
 * Stop the board's own shortcuts from seeing a key while the tour is open, and
 * act on the tour's own keys here (Esc, and the arrows), because a key the
 * board never sees cannot reach driver.js's listeners either. Returns the way
 * to stop doing so.
 */
export function blockBoardKeys(win: Window = window, keys: TourKeys = {}): () => void {
  const onKey = (e: Event): void => {
    const k = e as KeyboardEvent;
    if (!BOARD_KEYS.has(k.key) || typing(k.target)) return;
    k.stopImmediatePropagation();
    if (k.repeat) return;
    if (k.key === 'ArrowRight') keys.next?.();
    else if (k.key === 'ArrowLeft') keys.back?.();
    else if (k.key === 'Escape') {
      k.preventDefault();
      keys.close?.();
    }
  };
  win.addEventListener('keydown', onKey, true);
  return () => win.removeEventListener('keydown', onKey, true);
}

/** What the tour needs from a driver. A test supplies its own. */
export type DriverFactory = (
  config: Config,
) => Pick<
  Driver,
  | 'drive'
  | 'destroy'
  | 'isLastStep'
  | 'highlight'
  | 'getActiveIndex'
  | 'moveNext'
  | 'movePrevious'
  | 'hasNextStep'
  | 'hasPreviousStep'
>;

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
  /**
   * Something on the board that stays hidden until the tour reaches a step: the
   * class is on the body (the stylesheet hides what it names) before that step,
   * and off from it on, and when the tour ends however it ends.
   */
  hold?: { className: string; releaseAt: string };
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
  let onLast = false;
  let ended = false;
  const holdAt = o.hold === undefined ? -1 : steps.findIndex((s) => s.id === o.hold?.releaseAt);
  const hold = (on: boolean): void => {
    if (o.hold !== undefined) doc.body.classList.toggle(o.hold.className, on);
  };

  const end = (): void => {
    if (ended) return;
    ended = true;
    hold(false);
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
    // The keys are handled in blockBoardKeys, which keeps them from the board.
    allowKeyboardControl: false,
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
      // Held until its step: going back to an earlier step hides it again.
      if (holdAt > 0) hold((d.getActiveIndex() ?? 0) < holdAt);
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
    onPopoverPositioned: (popover) => keepInside(popover.wrapper, doc.defaultView ?? window),
    onDestroyed: end,
  };
  const d = (o.create ?? driver)(config);
  const unblock = blockBoardKeys(doc.defaultView ?? window, {
    next: () => {
      if (d.hasNextStep()) d.moveNext();
    },
    back: () => {
      if (d.hasPreviousStep()) d.movePrevious();
    },
    close: () => {
      onLast = false;
      d.destroy();
    },
  });
  if (holdAt > 0) hold(true);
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
  let unblock = (): void => undefined;
  const d = (o.create ?? driver)({
    allowClose: true,
    allowKeyboardControl: false,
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
    onPopoverPositioned: (popover) => keepInside(popover.wrapper, doc.defaultView ?? window),
    onDestroyed: () => {
      unblock();
      o.returnFocus?.focus();
    },
  });
  unblock = blockBoardKeys(doc.defaultView ?? window, { close: () => d.destroy() });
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
