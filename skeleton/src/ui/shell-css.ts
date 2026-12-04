/**
 * Layout and cell styles for the board shell (tokens live in look.ts).
 * Font sizes here must match the fonts the fit check measures (board/fit.ts).
 */
import { HAUNT_BODY, MEANING_OPACITY, COBWEB_OPACITY, svgUrl } from './haunt.js';
import { COLORS } from './look.js';

/** The carved jack-o'-lantern face on the play button, drawn in the button's dark ink. */
const JACK_FACE = svgUrl(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" fill="none" stroke="${COLORS.onPumpkin}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${HAUNT_BODY.jack.replaceAll('currentColor', COLORS.onPumpkin)}</svg>`,
);

export const SHELL_CSS = `
.omens-app {
  height: 100%; min-height: 560px;
  display: grid;
  grid-template-columns: 240px minmax(0, 1fr) 320px;
  grid-template-rows: 56px 48px auto minmax(0, 1fr) 196px 52px 30px;
  grid-template-areas: "tick tick tick" "left top right" "left banner right" "left board right" "left chart right" "left scrub right" "foot foot foot";
}
.omens-app > .chart { grid-area: chart; display: flex; flex-direction: column; border-top: 1px solid var(--hair); background: var(--page); min-height: 0; min-width: 0; }
.omens-app > .foot { grid-area: foot; }
.omens-app > .index { overflow: hidden; min-width: 0; grid-area: left; border-right: 1px solid var(--hair); display: flex; flex-direction: column; min-height: 0; background: var(--rail); }
.omens-app > .top { grid-area: top; display: flex; align-items: center; gap: 16px; padding: 0 16px; border-bottom: 1px solid var(--hair); min-width: 0; background: var(--rail); }
.omens-app > .banner { grid-area: banner; margin: 0; padding: 8px 16px; background: var(--pumpkin-wash); color: var(--pumpkin); border-bottom: 1px solid var(--pumpkin-dim); font-size: 13px; }
.omens-app > .board { grid-area: board; padding: 16px; min-height: 0; background: var(--page); }
.omens-app > .margin { grid-area: right; border-left: 1px solid var(--hair); display: flex; flex-direction: column; min-height: 0; background: var(--rail); }
.omens-app > .scrub { grid-area: scrub; display: flex; align-items: center; gap: 12px; padding: 0 16px; border-top: 1px solid var(--hair); background: var(--rail); }

/* controls */
.btn { all: unset; box-sizing: border-box; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; height: 30px; padding: 0 12px; border-radius: 8px; background: var(--sheen), var(--raised); border: 1px solid var(--hair2); box-shadow: inset 0 1px 0 color-mix(in srgb, var(--fg) 5%, transparent), 0 1px 2px rgba(0,0,0,.4); font-size: 13px; font-weight: 500; color: var(--fg); white-space: nowrap; }
.btn:hover { background-color: var(--hover); }
.btn[hidden] { display: none; }
kbd { font: 500 11px/1 var(--sans); color: var(--fg2); padding: 3px 5px; border-radius: 4px; background: color-mix(in srgb, var(--fg) 6%, transparent); border: 1px solid var(--hair); }
.seg { display: inline-flex; padding: 2px; gap: 2px; border-radius: 9px; background: var(--rail); border: 1px solid var(--hair); }
.seg button { all: unset; box-sizing: border-box; cursor: pointer; height: 26px; padding: 0 10px; border-radius: 7px; font-size: 12.5px; font-weight: 500; color: var(--fg2); display: inline-flex; align-items: center; white-space: nowrap; }
.seg button:hover { color: var(--fg); }
.seg button[aria-pressed="true"] { background: var(--sheen), var(--raised); color: var(--fg); box-shadow: inset 0 1px 0 color-mix(in srgb, var(--fg) 6%, transparent), 0 1px 2px rgba(0,0,0,.5); }

/* index */
.tick { grid-area: tick; display: flex; align-items: center; gap: 24px; padding-right: 16px; border-bottom: 1px solid var(--hair); background: var(--rail); min-width: 0; overflow: hidden; }
.brand { width: 240px; flex: none; align-self: stretch; display: flex; align-items: center; gap: 10px; padding: 0 20px; font-size: 15px; font-weight: 600; letter-spacing: -.02em; border-right: 1px solid var(--hair); white-space: nowrap; overflow: hidden; }
.brand span { overflow: hidden; text-overflow: ellipsis; }
.kpis { display: flex; gap: 28px; margin: 0; min-width: 0; flex: 1; overflow: hidden; }
.kpis div { flex: none; }
.kpis dt { font-size: 11px; font-weight: 500; color: var(--fg3); line-height: 1.35; }
.kpis dd { margin: 0; font-size: 15px; font-weight: 600; letter-spacing: -.01em; line-height: 1.35; white-space: nowrap; }
.kpis small { font-size: 11px; font-weight: 500; color: var(--fg3); margin-left: 6px; letter-spacing: 0; }
.kpis .lit dd { color: var(--pumpkin); }
.tree { flex: 1; min-height: 0; overflow-x: hidden; overflow-y: auto; padding: 12px; display: grid; gap: 2px; align-content: start; }
.tree button { all: unset; box-sizing: border-box; cursor: pointer; display: flex; justify-content: space-between; gap: 8px; align-items: center; height: 32px; padding: 0 10px; border-radius: 8px; color: var(--fg3); font-size: 13px; position: relative; }
.tree button.sub { padding-left: 22px; }
.tree button.sect { margin-top: 12px; font-weight: 700; color: var(--fg2); }
.tree button.sect:first-child { margin-top: 0; }
.tree button:hover { background: var(--card); color: var(--fg); }
.tree button.inframe { color: var(--fg2); }
.tree button.path { color: var(--fg); }
.tree button.cur { background: var(--sheen), var(--raised); color: var(--fg); box-shadow: inset 0 1px 0 color-mix(in srgb, var(--fg) 5%, transparent); }
.tree button.cur::before { content: ""; position: absolute; left: 0; top: 8px; bottom: 8px; width: 3px; border-radius: 0 3px 3px 0; background: var(--pumpkin); }
.tree .g { font-size: 12px; color: var(--fg3); flex: none; }
.tree .g.lit { color: var(--pumpkin); }
.tree .lbl { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

/* top bar */
.crumbs { display: flex; align-items: center; gap: 2px; min-width: 0; flex: 1 1 0; overflow: hidden; font-size: 13px; color: var(--fg3); white-space: nowrap; }
.crumbs button { all: unset; cursor: pointer; flex: none; padding: 4px 8px; border-radius: 6px; color: var(--fg2); }
.crumbs button:hover { background: var(--raised); color: var(--fg); }
.crumbs button[aria-current] { color: var(--fg); font-weight: 600; cursor: default; flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.crumbs .sep { color: var(--fg3); opacity: .7; }
.island { all: unset; cursor: default; flex: none; display: inline-flex; justify-content: center; align-items: center; height: 34px; border-radius: 999px; background: linear-gradient(180deg, var(--raised), var(--rail)); border: 1px solid var(--hair2); box-shadow: inset 0 1px 0 color-mix(in srgb, var(--fg) 7%, transparent), 0 4px 16px rgba(0,0,0,.5); overflow: hidden; white-space: nowrap; font-size: 13px; color: var(--fg2); }
.island.away { cursor: pointer; }
.island-in { padding: 0 16px; display: inline-flex; gap: 10px; align-items: center; flex: none; }
.island b { color: var(--fg); font-weight: 600; }
.island .g { color: var(--pumpkin); font-weight: 600; }
.island .q { color: var(--fg3); }
.tctl { flex: 1 1 0; display: flex; justify-content: flex-end; gap: 12px; align-items: center; }

/* board */
.vp { position: relative; width: 100%; height: 100%; overflow: hidden; }
.cell { position: absolute; left: 0; top: 0; border: 1px solid var(--hair); border-radius: 10px; background: var(--sheen), var(--card); box-shadow: inset 0 1px 0 color-mix(in srgb, var(--fg) 3.5%, transparent); overflow: hidden; cursor: zoom-in; }
.cell[hidden] { display: none; }
.cell:hover:not(.cell--focused) { border-color: var(--hair2); }
.cell[data-kind="page"], .cell[data-kind="section"] { background: transparent; border-color: transparent; box-shadow: none; cursor: default; }
.cell[data-depth="2"], .cell[data-depth="4"] { background: var(--sheen), var(--raised); }
.cell--lit:not([data-kind="page"]):not([data-kind="section"]) { border-color: color-mix(in srgb, var(--pumpkin) 45%, transparent); }
.cell--focused { cursor: default; }
.cell--dim:not(.cell--focused) .cell-hd { opacity: .45; }
.cell[data-tier="dot"] { border-radius: 6px; }
.cell--chg > .cell-hd { animation: chg 1.1s var(--ease); }
@keyframes chg { from { background-color: color-mix(in srgb, var(--pumpkin) 14%, transparent); } to { background-color: transparent; } }
@media (prefers-reduced-motion: reduce) { .cell--chg > .cell-hd { animation: none; } }

.cell-hd { position: absolute; left: 0; top: 0; right: 0; overflow: hidden; display: flex; flex-direction: column; min-width: 0; }
.cell-hd--full { padding: 20px 24px; gap: 12px; }
.cell-hd--card { padding: 12px; gap: 6px; }
.cell-hd--chip { padding: 0 12px; justify-content: center; }
.cell-title, .cell-slots, .cell-record { flex: none; }
.cell-title { color: var(--fg); overflow: hidden; text-wrap: balance; font-weight: 600; }
.cell-title--q { letter-spacing: -.02em; }
.cell-title--nm { letter-spacing: -.015em; }
.cell-hd--full .cell-title--q { font-size: 22px; line-height: 1.2; }
.cell-hd--full .cell-title--nm { font-size: 19px; line-height: 1.25; }
.cell-hd--card .cell-title--q { font-size: 14px; line-height: 1.3; }
.cell-hd--card .cell-title--nm { font-size: 13.5px; line-height: 1.3; }
.cell-slots { display: flex; gap: 28px; flex-wrap: wrap; }
.cell-slot { display: flex; flex-direction: column; gap: 2px; font: 600 20px/1.1 var(--sans); letter-spacing: -.02em; white-space: nowrap; }
.cell-slot-label { font: 500 12px/1.3 var(--sans); color: var(--fg3); letter-spacing: 0; }
.cell-slot-value { color: var(--fg); }
.cell-slot:nth-child(3) .cell-slot-value { color: var(--fg2); }
.cell-slot--lit .cell-slot-value { color: var(--pumpkin); }
.cell-slot-delta { font: 500 11px/1.3 var(--sans); color: var(--fg3); letter-spacing: 0; }
.cell-slots--card { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; font-weight: 500; color: var(--fg3); }
.cell-slots--card .cell-slot-value { font: 500 12px/1.3 var(--sans); color: var(--fg3); white-space: nowrap; }
.cell-slots--card .cell-slot--lit { color: var(--pumpkin); }
.cell-strip { flex: 1 1 0; min-height: 16px; position: relative; }
.cell-hd--full .cell-strip { min-height: 30px; max-height: 240px; }
.cell-strip canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.cell-record { margin: 0; font-size: 12px; line-height: 1.5; color: var(--fg3); }
.cell-chip-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 12.5px; min-width: 0; }
.cell-chip-row--stack { flex-direction: column; align-items: flex-start; justify-content: center; gap: 2px; }
.cell-chip-name { font-weight: 600; white-space: nowrap; }
.cell-chip-value { font: 500 12px/1.3 var(--sans); color: var(--fg3); flex: none; white-space: nowrap; }
.cell--lit .cell-chip-value { color: var(--pumpkin); }
.cell-dot { display: block; width: 8px; height: 8px; margin: 3px; border-radius: 50%; background: var(--fg3); opacity: .5; }
.cell--lit .cell-dot { background: var(--pumpkin); opacity: 1; }

/* killed and ungraded: ghost-lilac hairline and wash, the ungraded at half strength */
.cell.cell--killed:not([data-kind="page"]):not([data-kind="section"]) { border-color: color-mix(in srgb, var(--ghost) 40%, transparent); background: linear-gradient(var(--ghost-wash), var(--ghost-wash)), var(--sheen), var(--card); }
.cell.cell--ungraded:not([data-kind="page"]):not([data-kind="section"]) { border-color: color-mix(in srgb, var(--ghost) 20%, transparent); background: linear-gradient(color-mix(in srgb, var(--ghost) 2%, transparent), color-mix(in srgb, var(--ghost) 2%, transparent)), var(--sheen), var(--card); }
.cell--killed .ghost-state { color: var(--ghost); }
.cell--ungraded .ghost-state { color: color-mix(in srgb, var(--ghost) 75%, var(--fg3)); }
.ghost-ico { width: 14px; height: 14px; margin-right: 5px; vertical-align: -2px; flex: none; color: var(--ghost); }
.ghost-ico--half { opacity: .5; }
.card--killed { border-color: color-mix(in srgb, var(--ghost) 40%, transparent); background: linear-gradient(var(--ghost-wash), var(--ghost-wash)), var(--sheen), var(--card); }
.card--ungraded { border-color: color-mix(in srgb, var(--ghost) 20%, transparent); background: linear-gradient(color-mix(in srgb, var(--ghost) 2%, transparent), color-mix(in srgb, var(--ghost) 2%, transparent)), var(--sheen), var(--card); }
.card--killed .pill { color: var(--ghost); background: color-mix(in srgb, var(--ghost) 14%, transparent); }
.card--ungraded .pill { color: var(--ghost); background: color-mix(in srgb, var(--ghost) 7%, transparent); }

/* large leaf */
.cell--lg .cell-hd--full { padding: 48px 56px; gap: 16px; justify-content: center; }
.cell--lg .cell-title--q { font-size: 34px; }
.cell--lg .cell-title--nm { font-size: 30px; }
.cell--lg .cell-slots { gap: 40px; }
.cell--lg .cell-slot { font-size: 32px; }
.cell--lg .cell-slot-label { font-size: 13px; }
.cell--lg .cell-strip { flex: none; height: 240px; max-height: none; }
.cell--lg .cell-record { font-size: 13.5px; }

/* notes */
.mbar { height: 48px; flex: none; display: flex; align-items: center; padding: 0 16px; border-bottom: 1px solid var(--hair); }
.notes { flex: 1; overflow: auto; padding: 12px; display: grid; gap: 4px; align-content: start; }
.note { all: unset; box-sizing: border-box; cursor: pointer; display: grid; gap: 6px; padding: 12px; border-radius: 10px; border: 1px solid transparent; }
.note:hover { background: var(--card); border-color: var(--hair); }
.note .ts { font-size: 12px; color: var(--fg3); display: flex; align-items: center; gap: 8px; }
.note .ts .k { width: 6px; height: 6px; border-radius: 50%; background: var(--fg3); flex: none; }
.note.ai .ts .k { background: var(--pumpkin); }
.note .ts .at { margin-left: auto; color: var(--fg2); font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.note p { margin: 0; font-size: 13px; line-height: 1.5; color: var(--fg2); }
.note.new { background: var(--sheen), var(--card); border-color: var(--hair2); }
.note.new p { color: var(--fg); }
.quiet { font-size: 13px; color: var(--fg3); padding: 12px; margin: 0; }

/* replay */
.play { all: unset; cursor: pointer; width: 36px; height: 36px; border-radius: 50%; display: grid; place-items: center; flex: none; color: var(--on-pumpkin); background: linear-gradient(180deg, var(--pumpkin-light), var(--pumpkin) 55%, var(--pumpkin2)); box-shadow: inset 0 1px 0 color-mix(in srgb, var(--fg) 35%, transparent), 0 2px 6px rgba(0,0,0,.5); }
.play:hover { transform: scale(1.05); }
.ib { all: unset; box-sizing: border-box; cursor: pointer; width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; flex: none; color: var(--fg2); border: 1px solid var(--hair2); background: var(--sheen), var(--raised); }
.ib:hover { color: var(--fg); }
.track { position: relative; flex: 1; min-width: 0; height: 36px; display: flex; align-items: center; }
.track input { -webkit-appearance: none; appearance: none; width: 100%; height: 20px; margin: 0; background: transparent; position: relative; z-index: 1; cursor: pointer; }
.track input::-webkit-slider-runnable-track { height: 4px; border-radius: 4px; background: linear-gradient(90deg, var(--pumpkin2), var(--pumpkin)) 0 / var(--pct, 0%) 100% no-repeat, var(--raised); }
.track input::-moz-range-track { height: 4px; border-radius: 4px; background: var(--raised); }
.track input::-moz-range-progress { height: 4px; border-radius: 4px; background: linear-gradient(90deg, var(--pumpkin2), var(--pumpkin)); }
.track input::-webkit-slider-thumb { -webkit-appearance: none; width: 16px; height: 16px; margin-top: -6px; border-radius: 50%; background: var(--market-line); box-shadow: 0 1px 4px rgba(0,0,0,.6), 0 0 0 1px rgba(0,0,0,.2); }
.track input::-moz-range-thumb { width: 16px; height: 16px; border: 0; border-radius: 50%; background: var(--market-line); }
.ticks { position: absolute; left: 8px; right: 8px; top: 2px; height: 8px; pointer-events: none; }
.ticks i { position: absolute; top: 0; width: 2px; height: 6px; border-radius: 1px; background: var(--fg3); transform: translateX(-1px); }
.when { font-size: 13px; font-weight: 500; color: var(--fg); flex: none; min-width: 140px; text-align: right; }

/* a board with no replay has no evidence strip or replay bar */
.omens-app--noreplay { grid-template-rows: 56px 48px auto minmax(0, 1fr) 30px; grid-template-areas: "tick tick tick" "left top right" "left banner right" "left board right" "foot foot foot"; }
.fwd-gap td { color: var(--pumpkin); background: var(--pumpkin-wash); }

/* desk panels */
.ph { height: 36px; flex: none; display: flex; align-items: center; gap: 16px; padding: 0 16px; font-size: 12px; color: var(--fg3); border-bottom: 1px solid var(--hair); white-space: nowrap; overflow: hidden; }
.ph h2 { margin: 0; font-size: 12px; font-weight: 600; color: var(--fg); overflow: hidden; text-overflow: ellipsis; }
.ph .rd { display: flex; gap: 16px; margin-left: auto; font-weight: 500; color: var(--fg2); }
.rd .rq { max-width: 380px; overflow: hidden; text-overflow: ellipsis; color: var(--fg); }
.sw { display: inline-block; width: 10px; height: 2px; border-radius: 1px; vertical-align: middle; margin-right: 6px; }
.sw.m { background: var(--market-line); } .sw.t { background: var(--pumpkin); }
.sw.h, .sw.f, .sw.x, .sw.ob, .sw.mb { width: 8px; height: 8px; border-radius: 2px; }
.sw.h { background: var(--pumpkin); } .sw.f { background: color-mix(in srgb, var(--pumpkin) 35%, transparent); } .sw.x { background: var(--hover); }
.sw.ob { background: color-mix(in srgb, var(--pumpkin) 80%, transparent); } .sw.mb { background: var(--ghost); }
.sw.yd { width: 5px; height: 5px; border-radius: 50%; background: var(--market-line); }
.seg.sm { padding: 2px; }
.seg.sm button { height: 22px; padding: 0 9px; font-size: 12px; border-radius: 6px; }
.cv { flex: 1; position: relative; min-height: 0; cursor: crosshair; }
.cv canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.pane { flex: 1; min-height: 0; overflow: auto; }
.pane[hidden], .cv[hidden] { display: none; }
.wire { width: 100%; border-collapse: collapse; font-size: 12px; }
.wire th { position: sticky; top: 0; z-index: 1; background: var(--page); text-align: left; font-weight: 500; color: var(--fg3); height: 28px; padding: 0 12px; border-bottom: 1px solid var(--hair); white-space: nowrap; }
.wire td { height: 26px; padding: 0 12px; color: var(--fg2); white-space: nowrap; border-bottom: 1px solid color-mix(in srgb, var(--fg) 3.5%, transparent); max-width: 360px; overflow: hidden; text-overflow: ellipsis; }
.wire .r { text-align: right; }
.wire tbody tr { cursor: pointer; }
.wire tbody tr:hover td { background: var(--card); color: var(--fg); }
.wire td.n { font-weight: 600; color: var(--fg); }
.wire td.k { color: var(--fg3); }
.wire .lit { color: var(--pumpkin); }
.wire .ai td.k { color: var(--pumpkin); }
.pane.rec { display: flex; gap: 24px; padding: 12px 16px; }
.pane.rec[hidden] { display: none; }
.tape { flex: 1; min-width: 0; display: grid; grid-template-columns: repeat(24, minmax(0, 1fr)); gap: 4px; align-content: start; }
.tape button { all: unset; position: relative; aspect-ratio: 1; max-height: 26px; border-radius: 4px; background: var(--raised); }
.tape button.y::after { content: ""; position: absolute; right: 3px; top: 3px; width: 4px; height: 4px; border-radius: 50%; background: var(--market-line); }
.tape button:hover, .tape button:focus-visible { outline: 1.5px solid var(--fg); outline-offset: 1px; }
.pane.fwd { padding: 12px 16px; }
.pane.fwd[hidden] { display: none; }
.fwd-status { margin: 0 0 8px; font-size: 13px; color: var(--fg2); }
.fwd-unreachable { margin: 0; font-size: 13px; font-weight: 600; color: var(--pumpkin); }
.rel { width: 220px; flex: none; position: relative; }
.rel canvas { position: absolute; inset: 0; width: 100%; height: 100%; }

.moving, .asserts { flex: none; border-top: 1px solid var(--hair); }
.moving, .asserts { min-width: 0; overflow: hidden; }
.mvl { padding: 6px 8px 10px; display: grid; gap: 2px; }
.mv { all: unset; box-sizing: border-box; position: relative; cursor: pointer; display: flex; justify-content: space-between; align-items: center; gap: 8px; height: 32px; padding: 0 8px 3px; border-radius: 6px; font-size: 12.5px; color: var(--fg2); overflow: hidden; }
.mv i { position: absolute; left: 8px; right: 8px; bottom: 3px; height: 3px; border-radius: 2px; background: var(--fg3); opacity: .7; transform-origin: left center; transform: scaleX(var(--k, 0)); transition: transform .5s var(--ease); }
.mv.fire i { background: var(--pumpkin); opacity: 1; }
.mv span { position: relative; white-space: nowrap; }
.mv .v { font-weight: 600; color: var(--fg); }
.mv .v.dn { color: var(--fg2); }
.mv.q .v { color: var(--fg3); font-weight: 500; }
.mv:hover { background: var(--card); color: var(--fg); }
@media (prefers-reduced-motion: reduce) { .mv i { transition: none; } }
.al { list-style: none; margin: 0; padding: 6px 8px 10px; display: grid; }
.al li { display: flex; align-items: center; gap: 8px; height: 26px; padding: 0 8px; font-size: 12px; color: var(--fg2); white-space: nowrap; }
.al li span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.al li svg { flex: none; color: var(--fg3); }
.al li b { flex: none; margin-left: auto; font-weight: 500; color: var(--fg3); }
.al li.bad, .al li.bad svg { color: var(--pumpkin); }

.score { flex: none; max-height: 62%; overflow: auto; border-top: 1px solid var(--hair); }
.sc { padding: 12px 16px 16px; display: grid; gap: 16px; }
.lb { display: grid; gap: 4px; }
.lbh { display: flex; justify-content: space-between; padding: 0 8px; font-size: 11px; font-weight: 500; color: var(--fg3); }
.lbr { position: relative; display: flex; justify-content: space-between; align-items: center; height: 28px; padding: 0 8px; border-radius: 6px; font-size: 12.5px; color: var(--fg2); overflow: hidden; }
.lbr i { position: absolute; left: 0; top: 0; bottom: 0; width: var(--w); background: color-mix(in srgb, var(--fg) 5%, transparent); border-radius: 6px; }
.lbr span, .lbr b { position: relative; }
.lbr b { font-weight: 600; color: var(--fg); }
.lbr.best { color: var(--fg); }
.lbr em { font-style: normal; font-size: 10.5px; font-weight: 600; color: var(--pumpkin); margin-left: 6px; padding: 1px 6px; border-radius: 4px; background: var(--pumpkin-wash); }
.card { display: grid; gap: 12px; padding: 12px; border: 1px solid var(--hair); border-radius: 10px; background: var(--sheen), var(--card); }
.ch { display: flex; justify-content: space-between; align-items: center; font-size: 13px; }
.ch b { font-weight: 600; }
.pill { font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 999px; background: color-mix(in srgb, var(--fg) 7%, transparent); color: var(--fg2); }
.hb { display: flex; height: 8px; border-radius: 4px; overflow: hidden; gap: 2px; }
.hb i { display: block; } .hb .h { background: var(--pumpkin); } .hb .f { background: color-mix(in srgb, var(--pumpkin) 35%, transparent); } .hb .x { background: var(--hover); }
.hl { display: flex; gap: 12px; flex-wrap: wrap; font-size: 11.5px; color: var(--fg3); align-items: center; }
.hl span { display: inline-flex; align-items: center; }
.kv { display: grid; grid-template-columns: 96px 48px minmax(0, 1fr); align-items: center; gap: 10px; font-size: 12px; color: var(--fg3); }
.kv b { font-weight: 600; color: var(--fg); text-align: right; }
.ci { position: relative; height: 14px; }
.ci::before { content: ""; position: absolute; left: 0; right: 0; top: 7px; height: 1px; background: var(--hair2); }
.ci .z { position: absolute; top: 2px; height: 11px; width: 1px; background: var(--fg3); }
.ci .r { position: absolute; top: 5px; height: 5px; border-radius: 3px; background: color-mix(in srgb, var(--pumpkin) 40%, transparent); }
.ci .p { position: absolute; top: 3px; width: 9px; height: 9px; margin-left: -4.5px; border-radius: 50%; background: var(--pumpkin); }
.ci .bs { position: absolute; top: 1px; height: 13px; width: 2px; margin-left: -1px; border-radius: 1px; background: var(--market-line); }
.srcs { display: grid; gap: 2px; }
.sr { all: unset; box-sizing: border-box; cursor: pointer; display: flex; justify-content: space-between; gap: 8px; height: 28px; align-items: center; padding: 0 8px; border-radius: 6px; font-size: 12.5px; color: var(--fg2); }
.sr:hover, .sr.on { background: var(--card); color: var(--fg); }
.sr.on { box-shadow: inset 2px 0 0 var(--pumpkin); }
.sr span:last-child { color: var(--fg3); font-weight: 500; }

.foot { display: flex; align-items: center; gap: 16px; padding: 0 16px; border-top: 1px solid var(--hair); background: var(--rail); font-size: 11.5px; color: var(--fg3); white-space: nowrap; overflow: hidden; }
.foot b { font-weight: 500; color: var(--fg2); }
.foot .fg { display: inline-flex; align-items: baseline; gap: 8px; min-width: 0; }
.foot .fg + .fg { border-left: 1px solid var(--hair2); padding-left: 16px; }
.foot .fl { color: var(--fg3); }
.foot .sp { flex: 1; }
.foot kbd { margin-right: 4px; }

.pal { position: fixed; inset: 0; z-index: 50; background: rgba(0,0,0,.55); display: flex; justify-content: center; align-items: flex-start; padding-top: 14vh; }
.pal[hidden] { display: none; }
.palbox { width: min(560px, 92vw); border-radius: 14px; background: linear-gradient(180deg, var(--raised), var(--card)); border: 1px solid var(--hair2); box-shadow: 0 24px 64px rgba(0,0,0,.6), inset 0 1px 0 color-mix(in srgb, var(--fg) 6%, transparent); overflow: hidden; }
.palbox input { all: unset; box-sizing: border-box; width: 100%; height: 52px; padding: 0 20px; font-size: 16px; color: var(--fg); border-bottom: 1px solid var(--hair); }
.palbox input::placeholder { color: var(--fg3); }
.palbox ul { list-style: none; margin: 0; padding: 8px; max-height: 380px; overflow: auto; }
.palbox li { display: flex; align-items: center; gap: 12px; height: 40px; padding: 0 12px; border-radius: 8px; font-size: 13.5px; color: var(--fg2); cursor: pointer; min-width: 0; }
.palbox li.on { background: var(--raised); color: var(--fg); }
.palbox li span { flex: none; }
.palbox li small { color: var(--fg3); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.palbox li code { margin-left: auto; font: 600 11px var(--sans); color: var(--pumpkin); padding: 2px 6px; border-radius: 4px; background: var(--pumpkin-wash); flex: none; }
.cell-slot-primary { display: inline-flex; align-items: baseline; gap: 6px; }

/* the haunt: a faint wallpaper on the rail and page backgrounds only, never behind a card, chart or number */
.omens-app > .board, .tree, .notes { background-image: var(--wall-board); background-size: 480px 480px; }
.tree button { background-color: var(--rail); }
.note { background-color: var(--rail); }
.omens-app > .index { position: relative; }
.omens-app > .index > :not(.cobweb) { position: relative; z-index: 1; }
.cobweb { position: absolute; left: 0; top: 0; width: 76px; height: 76px; color: var(--fg); opacity: ${COBWEB_OPACITY}; pointer-events: none; z-index: 0; }
.cobweb svg, .cell-art svg, .card-art svg, .cell-omen svg, .spider svg { display: block; width: 100%; height: 100%; }

/* a shape that carries meaning sits behind the state word: tombstone, ghost, candle */
.cell { isolation: isolate; }
.cell-art { position: absolute; inset: 0; display: grid; place-items: center; z-index: -1; pointer-events: none; color: var(--fg); opacity: ${MEANING_OPACITY}; }
.cell-art svg { width: auto; height: min(62%, 150px); aspect-ratio: 1; }
.cell-art--chip { inset: 0 0 auto 0; height: 46%; }
.cell--killed .cell-art { color: var(--ghost); }
.cell-omen { position: absolute; top: 3px; right: 4px; width: 20px; height: 20px; color: var(--fg); opacity: .35; pointer-events: none; z-index: 1; }
.card { position: relative; isolation: isolate; }
.card-art { position: absolute; right: 14px; top: 50%; width: 56px; height: 56px; transform: translateY(-50%); z-index: -1; pointer-events: none; color: var(--fg); opacity: ${MEANING_OPACITY}; }
.card--killed .card-art { color: var(--ghost); }
.asserts { position: relative; }
.spider { position: absolute; left: 122px; top: 0; width: 30px; height: 30px; color: var(--fg); opacity: .3; pointer-events: none; }
.spider[hidden] { display: none; }

/* the lead chart's key, on its own line above the chart */
.cell-legend { flex: none; display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 2px 14px; font: 400 12px/18px var(--sans); letter-spacing: 0; color: var(--fg2); }
.cell-legend .lg::before { content: ""; display: inline-block; width: 14px; height: 2px; margin-right: 6px; vertical-align: middle; background: var(--fg3); }
.cell-legend .lg--market::before { background: var(--market-line); }
.cell-legend .lg--tells::before { background: var(--pumpkin); }
.cell-legend .lg--band::before { height: 8px; background: color-mix(in srgb, var(--pumpkin) 22%, transparent); }

/* a source cell: what the source is and what we take from it */
.cell-source { margin: 0; flex: 1 1 0; min-height: 16px; overflow: hidden; font: 400 11.5px/15px var(--sans); letter-spacing: 0; color: var(--fg2); }

/* an epitaph: small italic bone text under a tombstone */
.cell-epitaph, .epitaph { margin: 0; font: italic 400 11px/14px var(--sans); color: var(--fg2); flex: none; }
.epitaph { font-size: 12px; line-height: 1.4; }

/* the Keeper: the lead cell's last line, while the replay runs, with a small ghost before it */
.cell-keeper { margin: 0; flex: none; display: flex; gap: 8px; align-items: flex-start; font: 400 15px/21px var(--sans); letter-spacing: 0; color: var(--fg); }
.cell-keeper svg { flex: none; display: block; width: 18px; height: 18px; margin-top: 1.5px; color: var(--ghost); }
@media (prefers-reduced-motion: no-preference) {
  .cell-keeper svg { animation: bob 5s ease-in-out infinite; }
}
@keyframes bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }

/* the call: a small card over the lead cell's chart, asked before the replay */
.call { position: absolute; z-index: 6; box-sizing: border-box; padding: 14px 16px 12px; border-radius: 12px; background: var(--raised); border: 1px solid var(--hair2); box-shadow: 0 8px 28px rgba(0,0,0,.45); display: grid; grid-template-columns: 22px minmax(0, 1fr); column-gap: 10px; row-gap: 10px; }
.call-ghost { width: 20px; height: 20px; margin-top: 2px; color: var(--ghost); }
.call-ghost svg { display: block; width: 100%; height: 100%; }
.call-text { margin: 0; font: 400 15px/1.45 var(--sans); letter-spacing: 0; color: var(--fg); }
.call-actions { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; gap: 8px 10px; }
.call-btn { all: unset; box-sizing: border-box; cursor: pointer; height: 34px; padding: 0 16px; border-radius: 9px; font: 600 14px/34px var(--sans); color: var(--fg); background: var(--hover); border: 1px solid var(--hair2); }
.call-btn:hover { border-color: var(--pumpkin); }
.call-btn--yes { background: var(--pumpkin); color: var(--on-pumpkin); border-color: transparent; }
.call-btn--yes:hover { background: var(--pumpkin-light); }
.call-btn:focus-visible, .call-skip:focus-visible { outline: 2px solid var(--pumpkin); outline-offset: 2px; }
.call-skip { all: unset; box-sizing: border-box; cursor: pointer; margin-left: auto; padding: 0 4px; font: 400 13px/34px var(--sans); color: var(--fg2); text-decoration: underline; text-decoration-color: var(--hair2); text-underline-offset: 3px; }
.call-skip:hover { color: var(--fg); }
@media (prefers-reduced-motion: no-preference) { .call { animation: evx-pop .2s var(--ease); } }
.cell-keeper-wrap { flex: none; display: grid; gap: 3px; }
.cell-keeper-link { font: 500 13px/21px var(--sans); color: var(--fg2); margin-left: 26px; justify-self: start; }

/* the play button carves a jack-o'-lantern face when you hover it */
.play { position: relative; }
.play svg { position: relative; z-index: 1; }
.play::before { content: ""; position: absolute; inset: 3px; background: ${JACK_FACE} center / contain no-repeat; opacity: 0; transition: opacity .25s var(--ease); }
.play:hover::before, .play:focus-visible::before { opacity: .4; }

/* evidence: the drawer and the case file */
.evx { position: fixed; inset: 0; z-index: 60; }
/* The host stays after the last drawer closes; empty, it must not sit over the page. */
.evx:empty { display: none; }
.evx-back { position: absolute; inset: 0; display: flex; background: color-mix(in srgb, var(--rail) 72%, transparent); }
.evx-back--drawer { justify-content: flex-end; }
.evx-back--case { justify-content: center; align-items: center; padding: 24px; }
.evx-back[inert] { visibility: hidden; }
.evx-dlg { display: flex; flex-direction: column; min-height: 0; background: var(--page); color: var(--fg); border: 1px solid var(--hair2); }
.evx-dlg:focus { outline: none; }
.evx-dlg--drawer { width: min(960px, 100%); height: 100%; border-width: 0 0 0 1px; }
.evx-dlg--case { width: min(760px, 100%); max-height: 100%; border-radius: 12px; }
.evx-head { flex: none; display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 16px 20px; border-bottom: 1px solid var(--hair); }
.evx-head h2 { margin: 0; font-size: 17px; line-height: 1.3; font-weight: 600; letter-spacing: -.01em; }
.evx-close { all: unset; box-sizing: border-box; cursor: pointer; flex: none; height: 28px; padding: 0 12px; border-radius: 8px; font-size: 13px; font-weight: 500; line-height: 28px; color: var(--fg2); border: 1px solid var(--hair2); background: var(--raised); }
.evx-close:hover { color: var(--fg); background: var(--hover); }
.evx-body { flex: 1; min-height: 0; overflow: auto; padding: 16px 20px 24px; display: flex; flex-direction: column; gap: 12px; }
.evx-rule, .evx-count { margin: 0; font-size: 12.5px; line-height: 1.5; color: var(--fg2); }
.evx-line-verdict { margin: 0; font-size: 15px; font-weight: 600; color: var(--fg); }
.evx-seg { display: inline-flex; align-self: flex-start; flex-wrap: wrap; gap: 4px; }
.evx-seg button { all: unset; box-sizing: border-box; cursor: pointer; height: 28px; padding: 0 12px; border-radius: 8px; font-size: 12.5px; font-weight: 500; line-height: 28px; color: var(--fg2); border: 1px solid var(--hair); }
.evx-seg button[aria-pressed="true"] { color: var(--fg); background: var(--raised); border-color: var(--hair2); }
.evx-weeks { color: var(--fg); font-size: 13.5px; }
.evx-seg--view { margin-top: -4px; }
.evx-list { white-space: normal !important; min-width: 260px; }
.evx-list .evx-link { display: inline; max-width: none; }
.evx-fired-lines { margin: 0; padding: 0 0 0 18px; display: grid; gap: 4px; font-size: 13px; line-height: 1.45; color: var(--fg); }
.evx-fired-lines li::marker { color: var(--pumpkin); }
.weeks-line { font-size: 11.5px; color: var(--fg3); }
.evx-scroll { overflow: auto; min-height: 0; border: 1px solid var(--hair); border-radius: 8px; }
.evx-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
.evx-table th { position: sticky; top: 0; background: var(--card); text-align: left; font-weight: 500; color: var(--fg3); padding: 8px 10px; border-bottom: 1px solid var(--hair); white-space: nowrap; }
.evx-table td { padding: 7px 10px; border-bottom: 1px solid color-mix(in srgb, var(--fg) 4%, transparent); color: var(--fg2); white-space: nowrap; }
.evx-table .r { text-align: right; font-variant-numeric: tabular-nums; }
.evx-link { all: unset; box-sizing: border-box; cursor: pointer; max-width: 260px; overflow: hidden; text-overflow: ellipsis; display: block; color: var(--fg); text-decoration: underline; text-decoration-color: var(--hair2); text-underline-offset: 3px; }
.evx-link:hover { text-decoration-color: var(--pumpkin); }
.evx-closer--ours { color: var(--pumpkin); }
.evx-closer--market { color: var(--market-line); }
.evx-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.evx-chart { width: 100%; height: auto; max-height: 190px; display: block; }
.evx-line { stroke-width: 1.5; stroke-linejoin: round; }
.evx-line--market { stroke: var(--market-line); }
.evx-line--ours { stroke: var(--pumpkin); }
.evx-dot--market { fill: var(--market-line); }
.evx-dot--ours { fill: var(--pumpkin); }
.evx-outcome { stroke: var(--hair2); stroke-dasharray: 3 3; }
.evx-axis { fill: var(--fg3); font: 500 10px var(--sans); }
.evx-lead-headline { margin: 0; font: 600 16px/1.4 var(--sans); color: var(--fg); }
.evx-bar { fill: var(--fg3); }
.evx-bar--pair { fill: var(--ghost); }
.evx-bar--peak { fill: var(--pumpkin); }
.evx-zero { stroke: var(--hair2); stroke-width: 1; }
.evx-side { fill: var(--fg2); font-size: 11px; }
.evx-dlg--lead .evx-chart { max-height: 240px; }
.evx-verdict-line { color: var(--fg); }
.evx-fired--fresh-wallets { fill: var(--pumpkin); }
.evx-fired--tankers { fill: var(--ghost); }
.evx-legend { margin: 0; display: flex; flex-wrap: wrap; gap: 4px 16px; font-size: 12px; color: var(--fg2); }
.evx-key::before { content: ""; display: inline-block; width: 10px; height: 2px; margin-right: 6px; vertical-align: middle; background: var(--fg3); }
.evx-key--market::before { background: var(--market-line); }
.evx-key--ours::before { background: var(--pumpkin); }
.evx-key--fresh-wallets::before { background: var(--pumpkin); height: 8px; width: 8px; transform: rotate(45deg) scale(.8); }
.evx-key--tankers::before { background: var(--ghost); height: 8px; width: 8px; transform: rotate(45deg) scale(.8); }
@media (prefers-reduced-motion: no-preference) {
  .evx-dlg--drawer { animation: evx-in .22s var(--ease); }
  .evx-dlg--case { animation: evx-pop .18s var(--ease); }
}
@keyframes evx-in { from { transform: translateX(24px); opacity: 0; } to { transform: none; opacity: 1; } }
@keyframes evx-pop { from { transform: translateY(8px); opacity: 0; } to { transform: none; opacity: 1; } }

/* counts as buttons, on a score card and on a tell cell */
.ev-btn { all: unset; box-sizing: border-box; cursor: pointer; display: inline-flex; align-items: center; color: inherit; text-decoration: underline; text-decoration-color: var(--hair2); text-underline-offset: 3px; }
.ev-btn:hover { color: var(--fg); text-decoration-color: var(--pumpkin); }
.ev-btn:focus-visible { outline: 2px solid var(--pumpkin); outline-offset: 2px; border-radius: 3px; }
.ev-dot { color: var(--fg3); }
.cell-counts { flex: none; display: flex; gap: 6px; align-items: center; font: 500 11.5px/22px var(--sans); color: var(--fg2); white-space: nowrap; }
.cell-counts .ev-btn { cursor: pointer; }
.card--focus { outline: 2px solid var(--pumpkin); outline-offset: 2px; }
.card:focus { outline: 2px solid var(--pumpkin); outline-offset: 2px; }
.why { margin: 0; font-size: 12.5px; line-height: 1.5; color: var(--fg); }
.copy { all: unset; box-sizing: border-box; cursor: pointer; justify-self: start; height: 26px; padding: 0 12px; border-radius: 8px; font-size: 12px; font-weight: 500; line-height: 26px; color: var(--fg2); border: 1px solid var(--hair2); background: var(--raised); }
.copy:hover { color: var(--fg); background: var(--hover); }
.copy:focus-visible { outline: 2px solid var(--pumpkin); outline-offset: 2px; }
.cell-waiting { position: absolute; left: 24px; right: 24px; top: 50%; margin: 0; transform: translateY(-50%); text-align: center; font: 500 13px/1.45 var(--sans); color: var(--fg2); pointer-events: none; }

@media (max-width: 900px) {
  .omens-app { height: auto; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto auto auto 840px 200px auto auto auto auto; grid-template-areas: "tick" "top" "banner" "board" "chart" "scrub" "right" "left" "foot"; }
  .tick { flex-wrap: wrap; padding: 12px 16px; gap: 12px 16px; }
  .brand { width: auto; padding: 0; border: 0; }
  .kpis { flex-basis: 100%; flex-wrap: wrap; gap: 12px 20px; }
  .omens-app > .top { flex-wrap: wrap; padding-block: 8px; }
  .crumbs { flex-basis: 100%; }
  .omens-app > .margin { border-left: 0; border-top: 1px solid var(--hair); }
  /* nothing may push the page wider than the screen */
  .omens-app { overflow-x: hidden; max-width: 100vw; }
  .omens-app > * { min-width: 0; max-width: 100%; }
  .ph { height: auto; min-height: 36px; flex-wrap: wrap; padding-block: 8px; white-space: normal; gap: 4px 12px; }
  .ph .rd { margin-left: 0; flex-wrap: wrap; gap: 2px 12px; }
  .rd .rq { max-width: 100%; white-space: normal; }
  .island { max-width: 100%; }
  .tctl { flex-wrap: wrap; justify-content: flex-start; flex-basis: 100%; }
  .seg { max-width: 100%; flex-wrap: wrap; }
  .foot { flex-wrap: wrap; height: auto; padding-block: 8px; white-space: normal; gap: 4px 12px; }
  .omens-app > .index { border-right: 0; border-top: 1px solid var(--hair); }
  .call { max-width: calc(100% - 16px); }
}
@media (prefers-reduced-motion: reduce) { .play { transition: none; } }
`.trim();
