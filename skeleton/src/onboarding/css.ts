import { COLORS, HAIR, HAIR2, rgba } from '../ui/look.js';

/**
 * The look of the tour, the "Try this" panel and the glossary: the board's own
 * palette and type. driver.js keeps its layout rules; every colour, face,
 * radius and button here overrides its default.
 */
export const ONBOARDING_CSS = `
.gl { border-bottom: 1px dotted currentColor; cursor: help; text-decoration: none; }
.gl:hover, .gl:focus-visible { color: ${COLORS.pumpkinLight}; }
.gl:focus-visible { outline: 2px solid ${COLORS.pumpkin}; outline-offset: 2px; border-radius: 2px; }
.gl-pop { position: fixed; z-index: 2147483000; box-sizing: border-box; padding: 8px 12px; background: ${COLORS.raised}; color: ${COLORS.fg}; border: 1px solid ${HAIR2}; border-radius: 8px; font: 12.5px/1.45 system-ui, -apple-system, "SF Pro Text", sans-serif; pointer-events: none; }
.gl-pop[hidden] { display: none; }

.tour-hold-call .call { display: none !important; }

.tour-btn { all: unset; box-sizing: border-box; cursor: pointer; margin-left: auto; flex: none; padding: 5px 12px; border: 1px solid ${HAIR2}; border-radius: 8px; color: ${COLORS.fg2}; font: 500 12.5px/1.3 system-ui, -apple-system, "SF Pro Text", sans-serif; }
.tour-btn:hover { color: ${COLORS.fg}; border-color: ${COLORS.pumpkin}; }
.tour-btn:focus-visible { outline: 2px solid ${COLORS.pumpkin}; outline-offset: 2px; }
.tour-btn[aria-expanded="true"] { color: ${COLORS.fg}; background: ${COLORS.raised}; }

.tour-panel { position: fixed; z-index: 2147482000; box-sizing: border-box; width: min(340px, calc(100vw - 24px)); max-height: calc(100vh - 80px); overflow: auto; padding: 12px; background: ${COLORS.raised}; color: ${COLORS.fg}; border: 1px solid ${HAIR2}; border-radius: 12px; font: 13.5px/1.5 system-ui, -apple-system, "SF Pro Text", sans-serif; }
.tour-panel[hidden] { display: none; }
.tour-panel h2 { margin: 0 0 8px; font: 600 12px/1.4 system-ui, sans-serif; letter-spacing: 0.04em; text-transform: uppercase; color: ${COLORS.fg3}; }
.tour-panel ul { list-style: none; margin: 0 0 12px; padding: 0; display: grid; gap: 6px; }
.tour-panel button { all: unset; box-sizing: border-box; display: block; width: 100%; cursor: pointer; padding: 8px 10px; border: 1px solid ${HAIR}; border-radius: 8px; background: ${COLORS.card}; color: ${COLORS.fg}; font: inherit; }
.tour-panel button:hover { border-color: ${COLORS.pumpkin}; }
.tour-panel button:focus-visible { outline: 2px solid ${COLORS.pumpkin}; outline-offset: 2px; }
.tour-panel .tour-go { background: ${COLORS.pumpkin}; border-color: ${COLORS.pumpkin}; color: ${COLORS.onPumpkin}; font-weight: 600; text-align: center; margin-bottom: 12px; }
.tour-panel .tour-go:hover { background: ${COLORS.pumpkinLight}; }

.driver-popover.omens-tour { box-sizing: border-box; min-width: 0; width: min(340px, calc(100vw - 24px)); max-width: min(340px, calc(100vw - 24px)); padding: 14px 16px; box-sizing: border-box; background: ${COLORS.raised}; color: ${COLORS.fg}; border: 1px solid ${HAIR2}; border-radius: 12px; box-shadow: none; font-family: system-ui, -apple-system, "SF Pro Text", sans-serif; }
.omens-tour .driver-popover-arrow { display: none; }
.omens-tour .driver-popover-title { margin: 0 24px 0 0; font: 600 15px/1.35 system-ui, -apple-system, "SF Pro Text", sans-serif; color: ${COLORS.fg}; }
.omens-tour .driver-popover-description { margin-top: 6px; font: 400 13.5px/1.55 system-ui, -apple-system, "SF Pro Text", sans-serif; color: ${COLORS.fg2}; }
.omens-tour .driver-popover-close-btn { color: ${COLORS.fg3}; }
.omens-tour .driver-popover-close-btn:hover, .omens-tour .driver-popover-close-btn:focus-visible { color: ${COLORS.fg}; }
.omens-tour .driver-popover-footer { gap: 8px; margin-top: 14px; flex-wrap: wrap; }
.omens-tour .driver-popover-progress-text { color: ${COLORS.fg3}; font-size: 12px; }
.omens-tour .driver-popover-footer-btn { padding: 6px 12px; border: 1px solid ${HAIR2}; border-radius: 8px; background: transparent; color: ${COLORS.fg2}; font: 500 12.5px/1.3 system-ui, -apple-system, sans-serif; }
.omens-tour .driver-popover-footer-btn:hover, .omens-tour .driver-popover-footer-btn:focus-visible { background: ${COLORS.hover}; color: ${COLORS.fg}; }
.omens-tour .driver-popover-footer-btn:focus-visible, .omens-tour .driver-popover-close-btn:focus-visible { outline: 2px solid ${COLORS.pumpkin}; outline-offset: 2px; }
.omens-tour .driver-popover-next-btn { background: ${COLORS.pumpkin}; border-color: ${COLORS.pumpkin}; color: ${COLORS.onPumpkin}; font-weight: 600; }
.omens-tour .driver-popover-next-btn:hover, .omens-tour .driver-popover-next-btn:focus-visible { background: ${COLORS.pumpkinLight}; border-color: ${COLORS.pumpkinLight}; color: ${COLORS.onPumpkin}; }
.omens-tour .tour-skip { margin-right: auto; }
.driver-active-element { border-radius: 8px; }
@media (prefers-reduced-motion: reduce) { .driver-fade .driver-popover, .driver-fade .driver-overlay { animation: none; } }
`;

/** The overlay: the board's rail colour, seen through at 78 %. */
export const OVERLAY = { color: COLORS.rail, opacity: 0.78 } as const;

export const OVERLAY_TINT = rgba(COLORS.rail, OVERLAY.opacity);

let installed = false;
/** Put the stylesheet in the document once. */
export function installOnboardingCss(doc: Document = document): void {
  if (doc.getElementById('omens-onboarding') !== null) return;
  installed = true;
  const style = doc.createElement('style');
  style.id = 'omens-onboarding';
  style.textContent = ONBOARDING_CSS;
  doc.head.appendChild(style);
}

export const cssInstalled = (): boolean => installed;
