// Public API for the board UI kit
export { layoutTree, nodeInterest, WORLD_W, WORLD_H } from './layout.js';
export { frameOf, interpolateCamera, animDuration, buildZoomInterp, screenRect } from './camera.js';
export type { ScreenRect } from './camera.js';
export { formatWhen, formatInstant } from './when.js';
export { indexRows, indexState } from './index-state.js';
export { islandState } from './island.js';
export { filterNotes } from './notes.js';
export { DEFAULT_PLAYHEAD, LASTH, SETTLED, STEP_MS, tickInterval, clampP } from './replay.js';
export { LOOK, COLORS } from './look.js';
export { easeCubicOut } from './ease.js';
export { BoardUI } from './board.js';
export { mountBoard } from './mount.js';
export type {
  BoardNode,
  LayoutRect,
  CameraView,
  NoteEntry,
  NoteKind,
  IndexRow,
  IslandMode,
  IslandState,
  NodeKind,
} from './types.js';
export type { ReplaySpeed } from './replay.js';
export type { BoardOptions } from './board.js';
export type { MountOptions, ValOf } from './mount.js';
export type { StripSeries, StripMark } from '../board/strip.js';
export { buildCommands, filterCommands } from './commands.js';
export type { Command, CommandCode, CommandContext, DeskTab } from './commands.js';
export { frameQuestion, findNode, pathTo, leaves, isUnder } from './desk-model.js';
export type { Delta } from '../board/types.js';
export { epitaph, hauntNode, HAUNT, meaningOf } from './haunt.js';
export type { EpitaphTell, HauntName } from './haunt.js';
export { keeperLine, MARKET_MOVE, START_HOLD_HOURS } from './keeper.js';
export type { KeeperState } from './keeper.js';
export { CALL_KEY, callLink, callPrompt, callVerdict, readStoredCall, storeCall } from './call.js';
export type { Call, StoredCall } from './call.js';
