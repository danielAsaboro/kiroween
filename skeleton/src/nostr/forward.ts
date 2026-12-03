/**
 * Forward test reader.
 *
 * The node publishes the head of a hash-chained log of every live reading to
 * Nostr every hour (kind 1, content = the head only). This module reads those
 * heads back in the browser: it asks three relays, checks every signature,
 * and merges what the relays return into one list with a relay count.
 *
 * All relay code lives here (see .kiro/steering/nostr.md).
 */
import * as nip19 from 'nostr-tools/nip19';
import { formatInstant } from '../ui/when.js';
import { verifyEvent } from 'nostr-tools/pure';
import type { NostrEvent } from 'nostr-tools/pure';

export type { NostrEvent };

export const FORWARD_NPUB = 'npub1c4y8cuqz58mv6e3mwvjwrc5tz3e8a0fd5nd4e7p0pnlumyqtqrfqkgwthu';

export const FORWARD_RELAYS: readonly string[] = [
  'wss://relay.damus.io',
  'wss://nos.lol',
  'wss://relay.primal.net',
];

/** No relay answering for this long means "Relays unreachable". */
export const ANSWER_TIMEOUT_MS = 8000;

/** The test's own dates. No class market settles before Dec 4. */
export const LOGGING_SINCE = 'Nov 24';
export const SCORED_ON = 'Jan 1';
export const FIRST_POSSIBLE_SETTLE = Date.parse('2026-12-04T00:00:00Z');

/** Hex public key for an npub. Throws on anything that is not an npub. */
export function decodeNpub(npub: string): string {
  const d = nip19.decode(npub);
  if (d.type !== 'npub') throw new Error(`not an npub: ${npub}`);
  return d.data;
}

// ── parsing ────────────────────────────────────────────────────────────────

export type RelayMessage =
  | { type: 'EVENT'; sub: string; event: unknown }
  | { type: 'EOSE'; sub: string }
  | { type: 'NOTICE'; message: string }
  | { type: 'OK' | 'CLOSED' | 'AUTH'; raw: unknown[] };

/** Parse one relay frame. Anything that is not a known Nostr message gives undefined. */
export function parseRelayMessage(raw: string): RelayMessage | undefined {
  let msg: unknown;
  try {
    msg = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (!Array.isArray(msg) || typeof msg[0] !== 'string') return undefined;
  const [type, a, b] = msg as unknown[];
  switch (type) {
    case 'EVENT':
      return typeof a === 'string' && b !== undefined ? { type, sub: a, event: b } : undefined;
    case 'EOSE':
      return typeof a === 'string' ? { type, sub: a } : undefined;
    case 'NOTICE':
      return { type, message: typeof a === 'string' ? a : '' };
    case 'OK':
    case 'CLOSED':
    case 'AUTH':
      return { type, raw: msg };
    default:
      return undefined;
  }
}

const HEAD = /^[0-9a-f]{64}$/i;

/** True for a chain head: a SHA-256 digest in hex, and nothing else. */
export const isChainHead = (content: string): boolean => HEAD.test(content);

export interface ForwardHead {
  /** Nostr event id. */
  id: string;
  /** Chain head (64 hex characters, lower case). */
  head: string;
  /** Event time, seconds since the epoch. */
  createdAt: number;
  /** Relays that served this event. */
  relays: string[];
}

export interface AcceptedEvent {
  id: string;
  head: string;
  createdAt: number;
}

/**
 * Accept an event as a published head, or return undefined. Checks the shape,
 * kind 1, the expected pubkey, a valid signature and a content that is only a
 * chain head.
 */
export function acceptEvent(raw: unknown, pubkey: string): AcceptedEvent | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const e = raw as Record<string, unknown>;
  if (
    typeof e['id'] !== 'string' ||
    typeof e['pubkey'] !== 'string' ||
    typeof e['sig'] !== 'string' ||
    typeof e['content'] !== 'string' ||
    typeof e['created_at'] !== 'number' ||
    typeof e['kind'] !== 'number' ||
    !Array.isArray(e['tags'])
  ) {
    return undefined;
  }
  if (e['kind'] !== 1 || e['pubkey'] !== pubkey) return undefined;
  const content = e['content'].trim();
  if (!isChainHead(content)) return undefined;
  let ok: boolean;
  try {
    // Rebuild from plain fields: verifyEvent caches "already verified" on the
    // object itself, and a copy would carry that mark along.
    ok = verifyEvent({
      id: e['id'],
      pubkey: e['pubkey'],
      created_at: e['created_at'],
      kind: e['kind'],
      tags: e['tags'] as string[][],
      content: e['content'],
      sig: e['sig'],
    });
  } catch {
    ok = false;
  }
  if (!ok) return undefined;
  return { id: e['id'], head: content.toLowerCase(), createdAt: e['created_at'] };
}

// ── merge ──────────────────────────────────────────────────────────────────

/**
 * Add an accepted event served by `relay`. One entry per event id; a second
 * relay serving the same id adds to its relay list instead of a new row.
 * Returns a new list, newest first (ties by id).
 */
export function mergeHead(
  heads: readonly ForwardHead[],
  relay: string,
  ev: AcceptedEvent,
): ForwardHead[] {
  const known = heads.find((h) => h.id === ev.id);
  let out: ForwardHead[];
  if (known === undefined) {
    out = [...heads, { id: ev.id, head: ev.head, createdAt: ev.createdAt, relays: [relay] }];
  } else if (known.relays.includes(relay)) {
    return [...heads];
  } else {
    out = heads.map((h) => (h.id === ev.id ? { ...h, relays: [...h.relays, relay] } : h));
  }
  return out.sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id));
}

/** `abcd1234…89abcdef` */
export const shortHead = (head: string): string =>
  head.length <= 17 ? head : `${head.slice(0, 8)}…${head.slice(-8)}`;

/** Plain status line for the Forward tab. */
export function forwardStatusLine(opts: { now: number; settled?: number }): string {
  // Nothing can settle before the first possible date, whatever the caller passes.
  const settled = opts.now < FIRST_POSSIBLE_SETTLE ? 0 : (opts.settled ?? 0);
  return `Forward test: logging since ${LOGGING_SINCE} · gaps shown · ${settled.toString()} settled · scored on ${SCORED_ON}`;
}

/** Heads more than this far apart are shown with a gap row between them. */
export const GAP_AFTER_SECONDS = 3 * 3600;

export type ForwardRow =
  | { kind: 'head'; head: ForwardHead }
  | {
      kind: 'gap';
      /** Time of the older head, epoch seconds. */
      from: number;
      /** Time of the newer head, epoch seconds, or `'now'` for a publisher that has stalled. */
      to: number | 'now';
    };

/**
 * The heads, newest first, with a gap row wherever two consecutive heads are
 * more than three hours apart (a single missed hourly post is not a gap).
 *
 * With `now` (epoch seconds), a gap row also sits at the top when the newest
 * head is more than three hours old: a stalled publisher is never hidden,
 * whichever relays answered. Everything is computed from the head times and
 * the clock; nothing is assumed about when the logger ran.
 */
export function rowsWithGaps(
  heads: readonly ForwardHead[],
  opts: { now?: number; afterSeconds?: number } = {},
): ForwardRow[] {
  const after = opts.afterSeconds ?? GAP_AFTER_SECONDS;
  const sorted = [...heads].sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id));
  const out: ForwardRow[] = [];
  const newest = sorted[0];
  if (opts.now !== undefined && newest !== undefined && opts.now - newest.createdAt > after) {
    out.push({ kind: 'gap', from: newest.createdAt, to: 'now' });
  }
  sorted.forEach((head, i) => {
    out.push({ kind: 'head', head });
    const older = sorted[i + 1];
    if (older !== undefined && head.createdAt - older.createdAt > after) {
      out.push({ kind: 'gap', from: older.createdAt, to: head.createdAt });
    }
  });
  return out;
}

/**
 * "Gap · Nov 27, 04:11 UTC → Dec 2, 06:08 UTC · no head published", or "→ now".
 * A head shows when a chain head was published, not when readings were logged.
 */
export function gapLabel(from: number, to: number | 'now'): string {
  const at = (t: number): string => formatInstant(new Date(t * 1000).toISOString());
  return `Gap · ${at(from)} → ${to === 'now' ? 'now' : at(to)} · no head published`;
}

// ── live feed ──────────────────────────────────────────────────────────────

export type RelayStatus = 'connecting' | 'open' | 'closed';

export interface ForwardState {
  /** Newest first. */
  heads: ForwardHead[];
  relays: Record<string, RelayStatus>;
  /** At least one relay has sent an event or an end-of-stored-events. */
  answered: boolean;
  /** No relay answered within the timeout. Clears when one does. */
  unreachable: boolean;
  /** When the soonest scheduled reconnect fires (ms since epoch). Absent when none is waiting. */
  nextRetryAt?: number;
}

/** What the Forward tab says when no relay answers. `n` counts down to the next try, when one is scheduled. */
export function quietRelays(nextRetryAt: number | undefined, now: number): string {
  const quiet = 'The relays are quiet. Even ghosts sleep.';
  if (nextRetryAt === undefined) return quiet;
  const n = Math.max(0, Math.ceil((nextRetryAt - now) / 1000));
  return `${quiet} Trying again in ${n.toString()} s.`;
}

/** The slice of the browser WebSocket the feed uses (so tests can fake it). */
export interface SocketLike {
  onopen: ((ev: unknown) => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onerror: ((ev: unknown) => void) | null;
  onclose: ((ev: unknown) => void) | null;
  send(data: string): void;
  close(): void;
}

export type SocketFactory = (url: string) => SocketLike;

export interface ForwardSource {
  /** Start connecting. Safe to call more than once. */
  start(): void;
  stop(): void;
  state(): ForwardState;
  /** Called with the new state on every change. Returns an unsubscribe function. */
  subscribe(fn: (s: ForwardState) => void): () => void;
}

/** Wait before reconnecting a relay that dropped, by attempt. The last value repeats. */
export const RECONNECT_MS: readonly number[] = [1000, 2000, 4000, 8000, 15000, 30000];

export interface ForwardFeedOptions {
  pubkey?: string;
  relays?: readonly string[];
  /** Defaults to the browser WebSocket. */
  socket?: SocketFactory;
  timeoutMs?: number;
  /** Clock in ms, to count down to the next reconnect. Defaults to Date.now. */
  now?: () => number;
  /** Defaults to setTimeout / clearTimeout. */
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (t: unknown) => void;
}

export class ForwardFeed implements ForwardSource {
  private readonly pubkey: string;
  private readonly relays: readonly string[];
  private readonly socketFor: SocketFactory;
  private readonly timeoutMs: number;
  private readonly setTimer: (fn: () => void, ms: number) => unknown;
  private readonly clearTimer: (t: unknown) => void;
  private readonly subs = new Set<(s: ForwardState) => void>();
  /** The live socket for each relay. A stale socket's events are ignored. */
  private sockets = new Map<string, SocketLike>();
  private retry = new Map<string, unknown>();
  private retryAt = new Map<string, number>();
  private readonly clock: () => number;
  private attempts = new Map<string, number>();
  private timer: unknown = undefined;
  private started = false;
  private current: ForwardState;
  private readonly subId = 'omens-forward';

  constructor(opts: ForwardFeedOptions = {}) {
    this.pubkey = opts.pubkey ?? decodeNpub(FORWARD_NPUB);
    this.relays = opts.relays ?? FORWARD_RELAYS;
    this.socketFor = opts.socket ?? ((url) => new WebSocket(url) as unknown as SocketLike);
    this.timeoutMs = opts.timeoutMs ?? ANSWER_TIMEOUT_MS;
    this.clock = opts.now ?? (() => Date.now());
    this.setTimer = opts.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearTimer = opts.clearTimer ?? ((t) => clearTimeout(t as ReturnType<typeof setTimeout>));
    this.current = {
      heads: [],
      relays: Object.fromEntries(this.relays.map((r) => [r, 'connecting' as const])),
      answered: false,
      unreachable: false,
    };
  }

  state(): ForwardState {
    return this.current;
  }

  subscribe(fn: (s: ForwardState) => void): () => void {
    this.subs.add(fn);
    return () => {
      this.subs.delete(fn);
    };
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    this.timer = this.setTimer(() => {
      if (!this.current.answered) this.set({ unreachable: true });
    }, this.timeoutMs);
    for (const url of this.relays) this.connect(url);
  }

  stop(): void {
    this.started = false;
    this.clearTimer(this.timer);
    for (const t of this.retry.values()) this.clearTimer(t);
    this.retry.clear();
    this.retryAt.clear();
    for (const s of this.sockets.values()) {
      try {
        s.close();
      } catch {
        // already closed
      }
    }
    this.sockets.clear();
  }

  private set(patch: Partial<ForwardState>): void {
    this.current = { ...this.current, ...patch };
    for (const fn of this.subs) fn(this.current);
  }

  private setRelay(url: string, status: RelayStatus): void {
    this.set({ relays: { ...this.current.relays, [url]: status } });
  }

  private connect(url: string): void {
    this.retry.delete(url);
    this.retryAt.delete(url);
    let sock: SocketLike;
    try {
      sock = this.socketFor(url);
    } catch {
      this.lost(url);
      return;
    }
    this.sockets.set(url, sock);
    sock.onopen = () => {
      if (this.sockets.get(url) !== sock) return;
      this.setRelay(url, 'open');
      sock.send(
        JSON.stringify(['REQ', this.subId, { kinds: [1], authors: [this.pubkey], limit: 50 }]),
      );
    };
    sock.onmessage = (m) => {
      if (this.sockets.get(url) !== sock || typeof m.data !== 'string') return;
      // The relay is talking: the next drop starts the back-off again.
      this.attempts.set(url, 0);
      this.onMessage(url, m.data);
    };
    sock.onerror = () => {
      this.lost(url, sock);
    };
    sock.onclose = () => {
      this.lost(url, sock);
    };
  }

  /**
   * A relay dropped or refused the connection (browsers do this now and then).
   * Mark it closed and try again with a growing wait, so one failed attempt
   * does not cost the page a relay for its whole life.
   */
  private lost(url: string, sock?: SocketLike): void {
    if (sock !== undefined && this.sockets.get(url) !== sock) return;
    this.setRelay(url, 'closed');
    if (!this.started || this.retry.has(url)) return;
    const n = this.attempts.get(url) ?? 0;
    this.attempts.set(url, n + 1);
    const wait = RECONNECT_MS[Math.min(n, RECONNECT_MS.length - 1)] ?? 30000;
    this.retryAt.set(url, this.clock() + wait);
    this.set({ nextRetryAt: Math.min(...this.retryAt.values()) });
    this.retry.set(
      url,
      this.setTimer(() => {
        this.retry.delete(url);
        this.retryAt.delete(url);
        if (!this.started) return;
        this.setRelay(url, 'connecting');
        this.connect(url);
      }, wait),
    );
  }

  private onMessage(url: string, raw: string): void {
    const msg = parseRelayMessage(raw);
    if (msg === undefined) return;
    if (msg.type === 'EOSE' && msg.sub === this.subId) {
      this.answer({});
    } else if (msg.type === 'EVENT' && msg.sub === this.subId) {
      const ev = acceptEvent(msg.event, this.pubkey);
      if (ev === undefined) {
        // A relay that talks is reachable even if this event is not one of ours.
        this.answer({});
        return;
      }
      this.answer({ heads: mergeHead(this.current.heads, url, ev) });
    }
  }

  private answer(patch: Partial<ForwardState>): void {
    if (!this.current.answered) this.clearTimer(this.timer);
    this.set({ ...patch, answered: true, unreachable: false });
  }
}
