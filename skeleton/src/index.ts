// Omens skeleton — browser entry point (what the apps import).
// Node-only code (grader file loader, relay publisher) is deliberately not
// re-exported here so app bundles stay free of node:fs.
//
// Other modules live in:
//   tells/    — node adapters (Reading shape, weight bootstrap)
//   grader/   — walk-forward scorer (settled markets only, no lookahead)
//   fusion/   — weighted combiner
//   nostr/    — relay publisher (relay.damus.io, nos.lol, relay.primal.net)
export * from './ui/index.js';
export { parseBoardData } from './grader/parse.js';
export { tellCard, parseTellCard } from './grader/card.js';
export { TELLS } from './tells/index.js';
export type { TellAdapter, TellState } from './tells/index.js';
export type {
  BoardData,
  BoardNote,
  ReplayData,
  ReplayHour,
  TellRecord,
  ModelEntry,
  Provenance,
  MarketEntry,
  WalkForwardRow,
  ScoreCard,
  TellCard,
} from './grader/types.js';
export * from './grader/desk.js';
export * from './nostr/forward.js';
export { landingFigures } from './landing/figures.js';
export type { LandingFigures } from './landing/figures.js';
export {
  DELTA_VS,
  verdictOf,
  brierPlain,
  brierStat,
  killDetail,
  labelOf,
} from './landing/verdict.js';
export type { Verdict, VerdictRow } from './landing/verdict.js';
export { leadStory, leadsPriceText, leadHours, hasLead, walletLeadPlain } from './evidence/lead.js';
export { parseMonth } from './month/parse.js';
export { mountMonth } from './month/ui.js';
export type { MonthBoard } from './month/ui.js';
export type { MonthData, MonthStory, MonthMarket } from './month/types.js';
export {
  GRADING_FLOOR,
  LEAN_SHARE,
  beforeNewsLine,
  coverageLines,
  landingLink,
  leanOf,
  marketVerdict,
  foundLine,
  monthSummary,
  ruleLines,
  movedFirstLine,
  settledAfterData,
  shortTitle,
  storyRecord,
  storySpan,
  verdictAt,
} from './month/lines.js';
export { monthKeeperLine } from './month/keeper.js';
export { monthAsserts } from './month/asserts.js';
export { BANNED, notable, walletHeader } from './month/trades.js';
export {
  BASELINE_HOURS,
  UNUSUAL_SHARE,
  baseline,
  baselineLine,
  baselineSummary,
} from './month/baseline.js';
export { annotate, define, findTerm, glossary, TERMS } from './onboarding/glossary.js';
export type { TermId } from './onboarding/glossary.js';
export { attachOnboarding } from './onboarding/attach.js';
export { liveSteps, runTour, blockBoardKeys } from './onboarding/tour.js';
export type { TourStep } from './onboarding/tour.js';
export { showAnswer } from './onboarding/examples.js';
export type { Example } from './onboarding/examples.js';
export { firstSentence, textOf, dayOf } from './onboarding/text.js';
export {
  geopoliticsExamples,
  geopoliticsSteps,
  plainReading,
  tellAnswer,
} from './onboarding/geopolitics.js';
export { monthExamples, monthSteps } from './month/onboarding.js';
export { geopoliticsLine, layoffsLine, monthLine } from './landing/boards.js';
export { parseTrending, trendingOk, trendStatus, trendRule } from './month/trending.js';
export type { TrendingData } from './month/trending.js';
