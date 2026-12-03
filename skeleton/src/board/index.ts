// Board cell public API
export { tierOf, tierRank, TIERS, TIER_MIN } from './tier.js';
export type { FitsPredicate } from './tier.js';
export { shouldFlash } from './flash.js';
export { renderCell } from './render.js';
export type { Tier, NodeKind, CellNode, SlotValues, Delta, RenderOptions } from './types.js';
export { chooseTier, fitsTier, chipMode, wrapLines, FONTS } from './fit.js';
export type { Measure, ChipMode, FitContent, TierChoice } from './fit.js';
export { drawStrip, stripLayout, windowSpan, yMaxOf } from './strip.js';
export type { StripSeries, StripMark, StripLayout, Pt } from './strip.js';
