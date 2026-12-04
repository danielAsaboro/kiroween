# Onboarding — Design

## Modules (skeleton/src/onboarding/)

- `glossary.ts`: `TERMS` (id, label, pattern, one-sentence definition), `define(id)`, `findTerm(text)`, `annotate(scope)` (wraps the first appearance of each term in each scope in `span.gl`), `glossary(root, scopes)` (a MutationObserver that re-annotates after a repaint, and one tooltip for hover, focus and tap).
- `tour.ts`: `TourStep` (`id`, `target` selector, `title`, `text()` read when the step is shown), `liveSteps(steps, doc)` (drops a step whose target is absent or hidden), `runTour(...)` over driver.js, `blockBoardKeys()` (keeps the board's own shortcuts quiet while the tour is open).
- `examples.ts`: `Example` (`id`, `question`, `answer`, `run()`, `highlight` selector) and `showAnswer(example)` (runs it, then highlights the answer element with one driver.js step).
- `panel.ts`: the Tour button and its small menu ("Take the tour", the three examples).
- `attach.ts`: `attachOnboarding({ root, board, steps, examples })`: puts the Tour button in `.tick`, starts the tour on a first visit and on `?tour=1`, remembers it in `localStorage` (`omens:tour:<board>`), shows the panel once after the last step.
- `css.ts`: driver.js and glossary styling from `COLORS`.
- `geopolitics.ts`, `month.ts` (in skeleton/src/month/), `apps/app-two/src/onboarding.ts`: the steps and examples of each board. Pure builders take the parsed data and return text; the DOM is only read for the number that depends on the playhead.
- `skeleton/src/landing/boards.ts`: the one line for each board link, from the data.

## Why driver.js can be styled

It exposes `popoverClass`, `overlayColor`, `stagePadding`, `stageRadius`, hooks (`onPopoverRender`) and class names (`driver-popover-*`) for every part. The base stylesheet is kept for layout, and `css.ts` overrides colours, type, radii and the buttons. Skip is a button added in `onPopoverRender`.

## Keys and focus

driver.js listens on `window` for Escape and the arrows on keyup. The board listens on `document` for keydown. `blockBoardKeys()` adds one capture listener on `window` before the tour starts and stops those keydowns while it is open. Focus moves to the popover's Next button on each step and goes back to the Tour button when the tour ends.

## Where it is attached

Only `main.ts` of each app calls `attachOnboarding`. `mountAppOne`, `mountAppTwo` and `mountAppThree` are unchanged, so the boards' own tests do not see a tour.

## The glossary on the boards

Scopes: `.cell`, `.card`, `.sc`, `.kpis`, `.evx-dlg`, `.month-market`, `.month-notable`, `.month-record`, `.month-summary`. A text node is wrapped only inside these, never inside a button's label or a form control.
