# Evidence — Design

## Modules

```
skeleton/src/evidence/
  evidence.ts    pure: fireLine, fired, evidenceRows, caseFile, shortQuestion
  why.ts         pure: whyItDied
  share.ts       pure: shareText, hash parse and build
skeleton/src/ui/
  evidence-ui.ts the drawer and the case file: DOM, focus trap, hash, Copy verdict
```

`skeleton/src/grader/types.ts` gains `WalkForwardRow.T`, `.wUsd` and `BoardData.walkForward.fireLines`. `parseBoardData` validates them.

## Rows

```ts
type Kind = 'hit' | 'falseAlarm' | 'miss';
interface EvidenceRow {
  t: string; market: string; question: string; short: string;
  reading: number | null; line: number; field: 'T' | 'wUsd';
  pMarket: number; ours: number; y: 0 | 1; closer: 'market' | 'ours' | 'level';
}
```

"Ours" in a tell's drawer is the forecast with that tell added to the market (`m2t` for tankers, `m2w` for fresh wallets), so the drawer answers "did adding this tell help?". In the case file, "ours" is the model in use (`m2`). The headers say which.

Closer is the smaller squared error against the outcome; equal errors are `level`.

## Case file

`caseFile(data, id)` returns the weekly rows of one market with both Briers, the weeks each tell fired, the counts of weeks each side was closer, and the verdict line. The chart is inline SVG: market line, our line, a mark per fired week per tell.

## Dialogs

`createEvidence({ data, host })` owns a stack of dialogs inside the board root. Each dialog is `role="dialog" aria-modal="true"` with a labelled heading and a close button. Keydown inside a dialog stops at the dialog, so the board's shortcuts do not run. Tab cycles inside. Closing restores focus to the opener (or, when opened from the hash, the tell's card). The hash is written with `history.replaceState` and read on load and on `hashchange`.

## Why and share

`whyItDied` and `shareText` read only the tell's record and the provenance. Their numbers are formatted from the data, never typed. Both are covered by the no-advice test.

## Cells

A tell cell shows the three buttons on its full tier only when the fit check finds a line for them (the same mechanism as the epitaph). On the front page the small cells keep their chart; the buttons appear when the cell is opened.

## Layoffs

The layoff counts live in `apps/app-two/src/status.ts`. board-data.json holds no layoff data, so this module is the one place the counts are written, with their source. The landing link and app-two's lines read it.
