/** Layout and cell styles for the board shell (tokens live in look.ts). */
export const SHELL_CSS = `
.omens-app {
  height: 100%; min-height: 560px;
  display: grid;
  grid-template-columns: 240px minmax(0, 1fr) 320px;
  grid-template-rows: auto auto auto minmax(0, 1fr) auto;
  grid-template-areas: "top top top" "banner banner banner" "nav nav nav" "index board notes" "scrub scrub scrub";
}
.omens-app > .top { grid-area: top; display: flex; align-items: center; gap: 16px; padding: 12px 16px; border-bottom: 1px solid var(--hair); }
.omens-app > .banner { grid-area: banner; margin: 0; padding: 8px 16px; background: var(--amber-wash); color: var(--amber); border-bottom: 1px solid var(--amber-dim); font-size: 13px; }
.omens-app > .navbar { grid-area: nav; display: flex; align-items: center; gap: 8px; padding: 8px 16px; }
.omens-app > .index { grid-area: index; background: var(--rail); border-right: 1px solid var(--hair); overflow: auto; display: flex; flex-direction: column; }
.omens-app > .board { grid-area: board; position: relative; overflow: hidden; background: var(--page); margin: 16px; }
.omens-app > .notes { grid-area: notes; border-left: 1px solid var(--hair); overflow: auto; padding: 12px; display: grid; gap: 4px; align-content: start; }
.omens-app > .scrub { grid-area: scrub; display: flex; align-items: center; gap: 12px; padding: 8px 16px; border-top: 1px solid var(--hair); }
.scrub input { flex: 1; accent-color: var(--amber); }
.scrub output { min-width: 72px; color: var(--fg2); }
.title { font-size: 16px; font-weight: 600; margin: 0; flex: 1; }
.island { display: inline-flex; align-items: center; height: 34px; border-radius: 999px; background: #0a0a0b; border: 1px solid var(--hair2); color: var(--fg2); font-size: 13px; white-space: nowrap; }
.island.away { cursor: pointer; }
.island-in { padding: 0 16px; display: inline-flex; gap: 10px; align-items: center; }
.island b { color: var(--fg); font-weight: 600; }
.island .g { color: var(--amber); font-weight: 600; }
.island .q { color: var(--fg3); }
.crumbs { display: flex; align-items: center; gap: 2px; font-size: 13px; color: var(--fg3); }
.crumbs button, .out, .index button, .note { all: unset; cursor: pointer; box-sizing: border-box; }
.crumbs button { padding: 4px 8px; border-radius: 6px; color: var(--fg2); }
.crumbs button[aria-current] { color: var(--fg); font-weight: 600; cursor: default; }
.out { padding: 4px 12px; border: 1px solid var(--hair2); border-radius: 6px; font-size: 13px; }
.out[hidden] { display: none; }
.index button { display: flex; justify-content: space-between; gap: 8px; padding: 8px 16px; font-size: 13px; color: var(--fg2); }
.index button.sect { color: var(--fg3); font-size: 11px; text-transform: uppercase; letter-spacing: .06em; }
.index button.cur { background: var(--raised); color: var(--fg); }
.index .g { color: var(--fg3); }
.index .g.lit { color: var(--amber); }
.note { display: block; padding: 8px 12px; border-radius: 8px; background: var(--card); font-size: 13px; }
.note .ts { display: flex; gap: 8px; color: var(--fg3); font-size: 11px; }
.note p { margin: 4px 0 0; color: var(--fg2); }
.quiet { color: var(--fg3); font-size: 13px; margin: 0; }
.cell { position: absolute; left: 0; top: 0; border: 1px solid var(--hair); border-radius: 10px; background: var(--card); overflow: hidden; }
.cell[hidden] { display: none; }
.cell[data-kind="page"] { background: transparent; border-color: transparent; }
.cell--lit { border-color: rgba(255, 178, 62, .45); }
.cell--dim .cell-hd { opacity: .6; }
.cell-hd { padding: 6px 10px; }
.cell-title { font-size: 13px; font-weight: 600; }
.cell[data-tier="chip"] .cell-title { display: none; }
.cell-chip-row { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; color: var(--fg2); }
.cell-chip-value { color: var(--fg); }
.cell-slots { display: flex; gap: 16px; margin-top: 4px; }
.cell-slot { display: flex; flex-direction: column; font-size: 12px; }
.cell-slot-label { color: var(--fg3); font-size: 11px; }
.cell-slot-value { color: var(--fg); font-weight: 600; }
.cell-slot--lit .cell-slot-value { color: var(--amber); }
.cell-strip { display: none; }
@media (max-width: 800px) {
  .omens-app { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto auto auto 480px auto auto auto; grid-template-areas: "top" "banner" "nav" "board" "notes" "scrub" "index"; }
}
`.trim();
