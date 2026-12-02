# Board — Tasks

## Task 0 — Dependencies

Add `d3-hierarchy`, `d3-interpolate` and `@types/d3-hierarchy`, `@types/d3-interpolate` to `skeleton/package.json` (workspace dependencies of skeleton).

## Task 1 — types.ts

`BoardNode`, `LayoutRect`, `CameraView`, `NoteEntry`, `IndexRow`, `IslandMode`, `NoteKind`.

Acceptance: `tsc -b` clean.

## Task 2 — layout.ts

`layoutTree(root)` with d3-hierarchy treemap, squarify ratio 1.25, padding rules.
Acceptance:
- Deterministic: `layoutTree(t)` twice → identical.
- Property: children nest strictly inside parent's body.

## Task 3 — camera.ts

`frameOf`, `interpolateCamera` (using `d3-interpolate` `interpolateZoom`), `animDuration`.
Acceptance: unit tests for frame and duration clamps.

## Task 4 — index.ts (pure)

`indexRows`, `indexState`.
Acceptance: unit test — frame row is `cur`, ancestors are `path`, frame-descendant rows are `inFrame`.

## Task 5 — island.ts (pure)

`islandState` with lead/elsewhere/settled modes.
Acceptance: unit tests for the three modes.

## Task 6 — notes.ts (pure)

`filterNotes` with scope, playhead cutoff, kind filter.
Acceptance: unit tests.

## Task 7 — replay.ts

`LASTH`, `SETTLED`, `STEP_MS`, `tickInterval(speed)`.
Acceptance: `tickInterval(1)` ≈ 120 ms.

## Task 8 — look.ts

Design tokens (CSS custom properties) matching R8.

## Task 9 — board.ts (DOM orchestration)

`BoardUI` class wiring: cell click/Enter → fly, Esc → out, breadcrumb, Out button (hidden at front page), index click → fly, island click → fly to lead, replay controls (play/pause/step/speeds/keys), strip-window segmented control, notes margin with filters and note-open behaviour. rAF-batched playhead updates.

Acceptance: class compiles; constructor builds the DOM skeleton; no free pan/zoom handlers.

## Task 10 — index.ts

Re-export public API.

## Task 11 — Tests

`board.test.ts` — property tests (determinism, nesting) + unit tests for camera, index, island, notes, replay.

## Task 12 — Green CI

`pnpm test`, `pnpm lint`, `pnpm typecheck` all pass. Report counts.

## Fidelity pass (against hackathon/omens-board.html)

- [x] F1 — Cell tier comes from the cell's on-screen size after the camera. `board/fit.ts` (`chooseTier`, `chipMode`, `wrapLines`) runs the text-fit check with an injected measurer; `BoardUI` reports every visible cell through `onPlace` using the pure `screenRect`. A tier that would clip text drops to a smaller one (full → card → chip → name only → dot). The dot needs a 14 px header, so a section with no header strip stays a tile.
- [x] F2 — Full and card cells draw the strip chart (`board/strip.ts`): market line off-white, tells amber, gap band, strip window shaded, playhead. Only hours up to the playhead are drawn. Large leaves (full tier, at least 560 × 420 px) get the `lg` treatment.
- [x] F3 — The front page has no header and no padding frame. `layoutTree` gives the front page and sections no outer padding, `frameOf` frames the front page at exactly 1× (other frames keep 1.02×), and the camera's vertical scale no longer adds a second 1.02. Deviation from the original design note "paddingOuter = 0.025 × min(w, h)": that now applies from depth 2 down.
- [x] F4 — Replay bar: amber play/pause, step, scrubber with a tick per note, 1× 5× 20× control, time as "Feb 27, 06:00 UTC" and "Settled" at the end (`ui/when.ts`).
- [x] F5 — Top bar: breadcrumb, Island in the centre, strip window control (12 h, 33 h, 3 d, Week), Out with Esc (hidden at the front page).
- [x] F6 — Notes margin: All / Press / Your AI filter on top; each note shows its time and the node it belongs to.
- [x] F7 — Index: the framed row has the amber rule; section rows are bold.
- [x] F8 — Tests: `when.test.ts`, `fit.test.ts`, `strip.test.ts`, `fidelity.test.ts` (screen projection, no padding frame, tiers after camera, chrome).

Cell content stays on the existing `renderCell` class names; the card tier now shows one value and the state (as the board-cell spec says) inside `.cell-slots--card`.
