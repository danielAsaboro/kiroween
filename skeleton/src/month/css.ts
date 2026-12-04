/** The month page's own rules, on top of the shared tokens and shell CSS. */
export const MONTH_CSS = `
.omens-app--month {
  height: 100%; min-height: 560px;
  display: grid;
  grid-template-columns: 280px minmax(0, 1fr);
  grid-template-rows: 56px minmax(0, 1fr) 52px minmax(30px, auto);
  grid-template-areas: "tick tick" "left main" "left scrub" "foot foot";
}
.omens-app--month > .tick { grid-area: tick; }
.omens-app--month > .index { grid-area: left; overflow: auto; position: relative; border-right: 1px solid var(--hair); background: var(--rail); display: flex; flex-direction: column; min-height: 0; }
.omens-app--month > .month-board { background-image: none; grid-area: main; overflow: auto; padding: 20px 24px; background: var(--page); min-height: 0; }
.omens-app--month > .scrub { grid-area: scrub; display: flex; align-items: center; gap: 12px; padding: 0 16px; border-top: 1px solid var(--hair); background: var(--rail); }
.omens-app--month > .foot { grid-area: foot; }
.omens-app--month .tree { flex: none; overflow: visible; }
.omens-app--month .tree button { display: flex; flex-direction: column; align-items: flex-start; justify-content: center; height: auto; min-height: 44px; padding: 6px 10px; gap: 0; }
.omens-app--month .tree .lbl { color: var(--fg); font-weight: 600; white-space: normal; }
.omens-app--month .tree .g { font-size: 12px; color: var(--fg3); }
.omens-app--month .tree button.cur { background: var(--raised); }
.omens-app--month > .index > * { position: relative; z-index: 1; }
.omens-app--month > .index > .cobweb { position: absolute; z-index: 0; }

.month-coverage { padding: 4px 22px 12px; display: grid; gap: 4px; }
.month-coverage p { margin: 0; font-size: 12.5px; line-height: 1.45; }
.month-cov-missing { color: var(--fg); font-weight: 600; }
.month-cov-why { color: var(--fg2); }
.omens-app--month .asserts { margin-top: auto; }
.omens-app--month .al li .mk { flex: none; width: 12px; color: var(--fg3); }
.omens-app--month .al li.bad .mk { color: var(--pumpkin); }

.month-story { max-width: 980px; display: grid; gap: 14px; }
.month-title { margin: 0; font: 600 24px/1.2 var(--sans); letter-spacing: -.02em; color: var(--fg); }
.month-figure { margin: 0; display: grid; gap: 8px; }
.month-legend { display: flex; flex-wrap: wrap; gap: 4px 16px; font: 400 12px/18px var(--sans); letter-spacing: 0; color: var(--fg2); }
.month-key::before { content: ""; display: inline-block; width: 14px; height: 2px; margin-right: 6px; vertical-align: middle; background: var(--fg3); }
.month-key--0::before { background: var(--pumpkin); }
.month-key--1::before { background: var(--ghost); }
.month-key--2::before { background: var(--market-line); }
.month-key--3::before { background: var(--pumpkin-light); }
.month-key--4::before { background: var(--fg2); }
.month-key--yes::before { height: 8px; background: var(--pumpkin); }
.month-key--no::before { height: 8px; background: var(--ghost); }
.month-chart { width: 100%; height: auto; display: block; background: var(--card); border: 1px solid var(--hair); border-radius: 10px; }
.month-grid { stroke: var(--hair); stroke-width: 1; }
.month-axisline { stroke: var(--hair2); stroke-width: 1; }
.month-axis { fill: var(--fg3); font: 500 12px var(--sans); }
.month-settled-note { fill: var(--fg2); font: 500 12px var(--sans); }
.month-summary { margin: 0; padding: 10px 14px; border-radius: 10px; background: var(--raised); border: 1px solid var(--hair); font-size: 14.5px; line-height: 1.5; color: var(--fg); }
.month-line { stroke-width: 1.6; stroke-linejoin: round; stroke-linecap: round; }
.month-line--0 { stroke: var(--pumpkin); } .month-dot--0 { fill: var(--pumpkin); }
.month-line--1 { stroke: var(--ghost); } .month-dot--1 { fill: var(--ghost); }
.month-line--2 { stroke: var(--market-line); } .month-dot--2 { fill: var(--market-line); }
.month-line--3 { stroke: var(--pumpkin-light); stroke-dasharray: 5 3; } .month-dot--3 { fill: var(--pumpkin-light); }
.month-line--4 { stroke: var(--fg2); stroke-dasharray: 2 3; } .month-dot--4 { fill: var(--fg2); }
.month-bar--yes { fill: var(--pumpkin); opacity: .8; }
.month-bar--no { fill: var(--ghost); opacity: .8; }
.month-news { cursor: pointer; }
.month-news line { stroke: var(--fg2); stroke-width: 1; stroke-dasharray: 3 3; }
.month-news text { fill: var(--fg); font: 600 12px var(--sans); }
.month-news .month-hit { fill: transparent; }
.month-news:hover line, .month-news:focus line, .month-news--open line { stroke: var(--pumpkin); stroke-dasharray: none; }
.month-news:focus-visible { outline: 2px solid var(--pumpkin); outline-offset: 2px; }
.month-anchor line { stroke: var(--pumpkin); stroke-width: 1; stroke-dasharray: 2 3; }
.month-anchor text { fill: var(--pumpkin-light); font: 500 12px var(--sans); }
.month-playhead { stroke: var(--market-line); stroke-width: 1; }

.month-source { display: grid; gap: 4px; padding: 12px 14px; background: var(--raised); border: 1px solid var(--hair2); border-radius: 10px; font-size: 13.5px; }
.month-source p { margin: 0; color: var(--fg2); }
.month-source-head b { color: var(--fg); }
.month-source-title { color: var(--fg); font-weight: 600; }
.month-source a { justify-self: start; color: var(--pumpkin-light); }
.month-source-close { all: unset; cursor: pointer; justify-self: end; padding: 2px 10px; border-radius: 6px; border: 1px solid var(--hair2); font-size: 12px; color: var(--fg2); }
.month-source-close:hover { color: var(--fg); }
.month-source-close:focus-visible, .month-source a:focus-visible { outline: 2px solid var(--pumpkin); outline-offset: 2px; }
.month-note { margin: 0; font-size: 13px; color: var(--fg2); }
.month-finding { margin: 0; padding: 10px 14px; border-left: 3px solid var(--pumpkin); background: var(--pumpkin-wash); font-size: 14px; line-height: 1.5; color: var(--fg); }

.month-markets { display: grid; gap: 10px; }
.month-market { display: grid; gap: 4px; padding: 12px 14px; background: var(--card); border: 1px solid var(--hair); border-radius: 10px; }
.month-market h3 { margin: 0; font: 600 14.5px/1.35 var(--sans); }
.month-market h3 a { color: var(--fg); text-decoration-color: var(--hair2); text-underline-offset: 3px; }
.month-swatch { display: inline-block; width: 14px; height: 3px; margin-right: 8px; vertical-align: middle; background: var(--fg3); }
.month-swatch--0 { background: var(--pumpkin); } .month-swatch--1 { background: var(--ghost); } .month-swatch--2 { background: var(--market-line); } .month-swatch--3 { background: var(--pumpkin-light); } .month-swatch--4 { background: var(--fg2); }
.month-market p { margin: 0; font-size: 13.5px; line-height: 1.5; color: var(--fg2); }
.month-meta { font-size: 12px !important; color: var(--fg3) !important; }
.month-verdict { color: var(--fg) !important; font-weight: 600; }

.month-record { position: relative; display: grid; gap: 4px; padding: 14px 16px 14px 56px; background: var(--card); border: 1px solid var(--hair2); border-radius: 10px; }
.month-record .month-candle { position: absolute; left: 14px; top: 12px; width: 30px; height: 30px; color: var(--fg); opacity: .5; }
.month-state { justify-self: start; }
.month-record-line { margin: 0; font-size: 14.5px; line-height: 1.5; color: var(--fg); }
.month-keeper { margin: 0; }

/* the footer carries the explainers, so it wraps */
.omens-app--month .foot { white-space: normal; flex-wrap: wrap; gap: 2px 16px; padding: 6px 16px; line-height: 1.4; }
.omens-app--month .foot .sp { display: none; }

/* fills on a phone, in the drawer and under a card: one short block per fill, nothing to scroll sideways.
   The cells are in reading order (what was done, dollars, side, time, ...); the grid puts the time at the right. */
.month-trade-table .w-before { font-size: 0; }
.month-trade-table .w-before::before { content: '●'; font-size: 12.5px; }
@media (max-width: 600px) {
  .month-wallet-table, .month-wallet-table tbody, .month-trade-table, .month-trade-table tbody { display: block; width: 100%; }
  .month-wallet-table thead, .month-trade-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .month-wallet-table thead tr, .month-trade-table thead tr { display: block; width: 1px; height: 1px; padding: 0; border: 0; }
  .month-wallet-table thead th, .month-trade-table thead th { display: block; position: absolute; width: 1px; height: 1px; padding: 0; border: 0; overflow: hidden; clip: rect(0 0 0 0); }
  .month-wallet-table tr, .month-trade-table tr.month-trade { display: grid; grid-template-columns: auto auto auto minmax(0, 1fr); column-gap: 8px; row-gap: 3px; padding: 10px 12px; border-bottom: 1px solid var(--hair); }
  .month-wallet-table td, .month-trade-table td { display: block; min-width: 0; padding: 0; border: 0; overflow-wrap: anywhere; text-align: left; background: none; }
  .month-wallet-table .w-did, .month-trade-table .w-did { grid-row: 1; grid-column: 1; font-weight: 600; color: var(--fg); }
  .month-wallet-table .w-usd, .month-trade-table .w-usd { grid-row: 1; grid-column: 2; font-weight: 600; color: var(--fg); }
  .month-wallet-table .w-toward, .month-trade-table .w-toward { grid-row: 1; grid-column: 3; }
  .month-wallet-table .w-time, .month-trade-table .w-time { grid-row: 1; grid-column: 4; text-align: right; font-size: 12px; color: var(--fg2); }
  .month-wallet-table .w-market { grid-row: 2; grid-column: 1 / -1; font-size: 13px; color: var(--fg2); }
  .month-wallet-table .w-story { display: none; }
  .month-wallet-table .w-age { grid-row: 3; grid-column: 1 / 4; }
  .month-wallet-table .w-before { grid-row: 3; grid-column: 4; }
  .month-trade-table .w-wallet { grid-row: 2; grid-column: 1; }
  .month-trade-table .w-age { grid-row: 2; grid-column: 2 / 4; }
  .month-trade-table .w-before { grid-row: 2; grid-column: 4; }
  .month-wallet-table .w-age, .month-trade-table .w-age { font-size: 12px; color: var(--fg3, var(--fg2)); }
  .month-wallet-table .w-age::before { content: 'Wallet age '; }
  .month-wallet-table .w-before, .month-trade-table .w-before { text-align: right; font-size: 12px; color: var(--pumpkin); }
  .month-trade-table .w-before::before { content: none; }
  .month-wallet-table .w-before--no, .month-trade-table .w-before--no { display: none; }
  .month-trade-table tr.month-trade--before td { background: none; }
  .month-trade-table tr.month-trade--before { background: color-mix(in srgb, var(--pumpkin) 6%, transparent); }
  .month-trade-table tr.month-trade-group { display: block; }
  .month-trade-table tr.month-trade-group th { display: block; }
  .month-wallet-header { overflow-wrap: anywhere; }
  .evx-dlg--drawer .evx-scroll, .month-trades .evx-scroll { overflow-x: hidden; }
}

/* found by rule */
.month-trend { padding: 10px 8px 12px; border-top: 1px solid var(--hair); }
.month-trend[hidden] { display: none; }
.month-trend h2 { margin: 0 8px 4px; font: 600 12px/18px var(--sans); color: var(--fg); }
.month-trend-rule { margin: 0 8px 8px; font-size: 11.5px; line-height: 1.45; color: var(--fg3, var(--fg2)); }
.month-trend-summary { margin: 0 8px 8px; font-size: 11.5px; line-height: 1.45; color: var(--fg2); }
.month-trend-list { display: grid; gap: 2px; }
.trend-move { color: var(--fg) !important; }
.month-trend-btn { all: unset; box-sizing: border-box; cursor: pointer; display: grid; gap: 1px; width: 100%; padding: 6px 8px; border-radius: 8px; }
.month-trend-btn:hover { background: var(--hover); }
.month-trend-btn:focus-visible { outline: 2px solid var(--pumpkin); outline-offset: -2px; }
.month-trend-btn .lbl { font: 500 13px/18px var(--sans); color: var(--fg2); }
.month-trend-btn .g { font-size: 11.5px; color: var(--fg3, var(--fg2)); }
.trend-body { display: grid; gap: 12px; }
.trend-title { margin: 0; font-weight: 600; color: var(--fg); }
.trend-status { margin: 0; padding: 8px 10px; border-left: 2px solid var(--pumpkin); background: var(--raised); font-size: 13px; line-height: 1.5; color: var(--fg2); }
.trend-market { display: grid; gap: 4px; padding: 10px 12px; background: var(--card); border: 1px solid var(--hair); border-radius: 10px; }
.trend-market h3 { margin: 0; font: 600 14px/1.35 var(--sans); }
.trend-market h3 a { color: var(--fg); text-decoration-color: var(--hair2); text-underline-offset: 3px; }
.trend-market p { margin: 0; font-size: 13px; line-height: 1.5; color: var(--fg2); }
.trend-counts { font-size: 12px !important; color: var(--fg3, var(--fg2)) !important; overflow-wrap: anywhere; }
.trend-largest-h { margin-top: 4px !important; font-size: 12px !important; font-weight: 600; color: var(--fg) !important; }
.trend-largest { margin: 0; padding: 0; list-style: none; display: grid; gap: 2px; font-size: 12.5px; color: var(--fg2); }
.trend-largest .w-did { color: var(--fg); font-weight: 600; }
.trend-rule { margin: 0; font-size: 12px; line-height: 1.5; color: var(--fg3, var(--fg2)); }

/* how the stories were found */
.month-found { padding: 10px 16px; border-top: 1px solid var(--hair); }
.month-found-line { margin: 0; font-size: 12px; line-height: 1.5; color: var(--fg2); }
.month-found .month-help { vertical-align: 1px; }
.month-rules { display: grid; gap: 6px; margin-top: 8px; }
.month-rules[hidden] { display: none; }
.month-rules p { margin: 0; font-size: 11.5px; line-height: 1.5; color: var(--fg3, var(--fg2)); }

/* the trades behind the totals */
.month-quiet { color: var(--fg3, var(--fg2)); font-size: 12px; opacity: 0.8; }
.month-help { all: unset; cursor: pointer; display: inline-grid; place-items: center; width: 16px; height: 16px; margin-left: 6px; border: 1px solid var(--hair2); border-radius: 50%; font: 600 11px/1 var(--sans); color: var(--fg2); }
.month-help:hover { color: var(--fg); border-color: var(--pumpkin); }
.month-help:focus-visible { outline: 2px solid var(--pumpkin); outline-offset: 2px; }
.month-explain-row { margin: 0; display: flex; align-items: center; gap: 6px; font-size: 13px; color: var(--fg2); }
.month-explain[hidden] { display: none; }
.month-trades-block { display: grid; gap: 8px; margin-top: 4px; }
.month-trades-toggle { all: unset; cursor: pointer; justify-self: start; font: 500 13px/20px var(--sans); color: var(--fg2); text-decoration: underline; text-decoration-color: var(--hair2); text-underline-offset: 3px; }
.month-trades-toggle:hover { color: var(--fg); text-decoration-color: var(--pumpkin); }
.month-trades-toggle:focus-visible, .month-wallet:focus-visible { outline: 2px solid var(--pumpkin); outline-offset: 2px; border-radius: 3px; }
.month-trades[hidden] { display: none; }
.month-wallet { all: unset; cursor: pointer; font: 600 12.5px/18px var(--sans); color: var(--ghost); text-decoration: underline; text-decoration-color: var(--hair2); text-underline-offset: 3px; }
.month-wallet:hover { color: var(--fg); }
.month-trade-table td, .month-trade-table th { font-size: 12.5px; }
.month-trade-group th { text-align: left; font-weight: 600; color: var(--fg); background: var(--raised); padding: 6px 10px; }
.month-trade--before td { background: color-mix(in srgb, var(--pumpkin) 6%, transparent); }
.month-trade-mark { color: var(--pumpkin); width: 24px; text-align: center; }
.month-notable { display: grid; gap: 6px; padding: 12px 14px; background: var(--card); border: 1px solid var(--hair); border-radius: 10px; }
.month-notable h3 { margin: 0; font: 600 13px/18px var(--sans); color: var(--fg2); }
.month-notable ul { margin: 0; padding: 0 0 0 18px; display: grid; gap: 4px; font-size: 14px; line-height: 1.5; color: var(--fg); }
.month-notable li::marker { color: var(--pumpkin); }
.month-wallet-header { color: var(--fg) !important; font-size: 14px !important; }

@media (max-width: 900px) {
  .omens-app--month { height: auto; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto auto auto auto auto; grid-template-areas: "tick" "main" "scrub" "left" "foot"; overflow-x: hidden; max-width: 100vw; }
  .omens-app--month > * { min-width: 0; max-width: 100%; }
  .omens-app--month .tick { flex-wrap: wrap; padding: 12px 16px; gap: 12px 16px; }
  .omens-app--month .brand { width: auto; padding: 0; border: 0; }
  .omens-app--month .kpis { flex-basis: 100%; flex-wrap: wrap; gap: 12px 20px; }
  .omens-app--month > .month-board { padding: 16px; }
  .omens-app--month > .index { border-right: 0; border-top: 1px solid var(--hair); }
  .omens-app--month .foot { flex-wrap: wrap; height: auto; padding-block: 8px; white-space: normal; gap: 4px 12px; }
  .omens-app--month .scrub { flex-wrap: wrap; height: auto; padding-block: 8px; }
}
@media (prefers-reduced-motion: reduce) { .month-news line { transition: none; } }
`.trim();
