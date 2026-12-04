import { highlightAnswer, isShown } from './tour.js';
import type { DriverFactory } from './tour.js';

/**
 * A question a real user would ask, with one click that does it: the hash is
 * set, a drawer opens or the replay starts, the answer is highlighted, and one
 * line from the data says it.
 */
export interface Example {
  id: string;
  question: string;
  /** One line, built from the data when the board is mounted. */
  answer: string;
  /** What the click does. */
  run: () => void;
  /** The element that holds the answer on the screen afterwards. */
  highlight: string;
}

const frame = (win: Window): Promise<void> =>
  new Promise((r) => win.requestAnimationFrame(() => r()));

export interface ShowOptions {
  doc?: Document;
  returnFocus?: HTMLElement | null;
  create?: DriverFactory;
}

/**
 * Do the example, then highlight its answer. When the answer's element is not
 * on the screen the line is shown against the Tour button, so it is never lost.
 * Returns the element that was highlighted.
 */
export async function showAnswer(ex: Example, o: ShowOptions = {}): Promise<Element | null> {
  const doc = o.doc ?? document;
  const win = doc.defaultView ?? window;
  ex.run();
  // The board repaints on its own schedule; give it two frames before looking.
  await frame(win);
  await frame(win);
  const found = doc.querySelector(ex.highlight);
  const element = isShown(found) ? found : (o.returnFocus ?? doc.querySelector('.tour-btn'));
  if (element === null) return null;
  // An example that opened a drawer leaves the board behind it inert: focus goes back into the drawer, not to the Tour button.
  const drawer = doc.querySelector<HTMLElement>('.evx-dlg');
  const back =
    drawer !== null
      ? (drawer.querySelector<HTMLElement>('.evx-close') ?? drawer)
      : (o.returnFocus ?? null);
  highlightAnswer({
    element,
    title: ex.question,
    text: ex.answer,
    returnFocus: back,
    ...(o.create !== undefined ? { create: o.create } : {}),
    doc,
  });
  return element;
}
