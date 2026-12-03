/**
 * Killed and ungraded cells look like ghosts: a lilac hairline, a faint lilac
 * wash and a small line-drawn ghost before the state word. The word itself is
 * unchanged. Styles live in shell-css.ts.
 */
import { hauntNode, meaningOf } from '../ui/haunt.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Width in px the icon adds to a state word (14 px icon + 5 px gap), for the fit check. */
export const GHOST_ICON_W = 19;

export type GhostState = 'killed' | 'ungraded';

/** The ghost treatment a state word gets, if any. */
export function ghostOf(state: string): GhostState | undefined {
  if (state === 'Killed') return 'killed';
  if (state === 'Ungraded') return 'ungraded';
  return undefined;
}

/** Extra width the state word needs for its icon. */
export function ghostWidth(state: string): number {
  return ghostOf(state) === undefined ? 0 : GHOST_ICON_W;
}

/** A 14 px line-drawn ghost, 1.5 stroke, currentColor. Half strength for ungraded. */
export function ghostIcon(state: GhostState): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', '14');
  svg.setAttribute('height', '14');
  svg.setAttribute('viewBox', '0 0 14 14');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', `ghost-ico${state === 'ungraded' ? ' ghost-ico--half' : ''}`);
  const body = document.createElementNS(SVG_NS, 'path');
  body.setAttribute('d', 'M2.5 12.5V6.5a4.5 4.5 0 0 1 9 0v6l-1.5-1.2-1.5 1.2-1.5-1.2-1.5 1.2z');
  body.setAttribute('fill', 'none');
  body.setAttribute('stroke', 'currentColor');
  body.setAttribute('stroke-width', '1.5');
  body.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(body);
  for (const cx of ['5.3', '8.7']) {
    const eye = document.createElementNS(SVG_NS, 'circle');
    eye.setAttribute('cx', cx);
    eye.setAttribute('cy', '6.3');
    eye.setAttribute('r', '0.8');
    eye.setAttribute('fill', 'currentColor');
    svg.appendChild(eye);
  }
  return svg;
}

/** Put the ghost before the text of a state element and mark it for colour. */
export function addGhost(el: HTMLElement, state: GhostState): void {
  el.classList.add('ghost-state');
  el.prepend(ghostIcon(state));
}

/**
 * The shape behind a cell: a tombstone for Killed, a ghost for Ungraded, a
 * candle for Collecting. The state words are the existing labels; the shape
 * only sits behind them. Shapes live in ui/haunt.ts.
 */
export function addArt(cell: HTMLElement, state: string, tier: string): void {
  const name = meaningOf(state);
  if (name === undefined) return;
  const art = document.createElement('span');
  art.className = `cell-art cell-art--${tier}`;
  art.dataset['art'] = name;
  art.appendChild(hauntNode(name));
  cell.appendChild(art);
}

/** The lead question's omen: a small raven perched on its top-right corner. */
export function addOmen(cell: HTMLElement): void {
  const omen = document.createElement('span');
  omen.className = 'cell-omen';
  omen.appendChild(hauntNode('raven'));
  cell.appendChild(omen);
}
