import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ForwardFeed,
  FORWARD_NPUB,
  FORWARD_RELAYS,
  RECONNECT_MS,
  acceptEvent,
  decodeNpub,
  forwardStatusLine,
  gapLabel,
  isChainHead,
  mergeHead,
  parseRelayMessage,
  quietRelays,
  rowsWithGaps,
  shortHead,
} from './forward.js';
import type { ForwardHead, NostrEvent, SocketLike } from './forward.js';

interface Sample {
  pubkey: string;
  heads: string[];
  events: NostrEvent[];
  foreign: NostrEvent;
  notAHead: NostrEvent;
  wrongKind: NostrEvent;
}
const sample = JSON.parse(
  readFileSync(new URL('./forward.sample.json', import.meta.url), 'utf8'),
) as Sample;
const [e0, e1, e2, e3] = sample.events as [NostrEvent, NostrEvent, NostrEvent, NostrEvent];

describe('decodeNpub', () => {
  it('decodes the forward test npub to its hex key', () => {
    expect(decodeNpub(FORWARD_NPUB)).toBe(
      'c5487c7002a1f6cd663b7324e1e28b14727ebd2da4db5cf82f0cffcd900b00d2',
    );
  });
  it('rejects a bad npub and a different bech32 kind', () => {
    expect(() => decodeNpub('npub1nope')).toThrow();
    expect(() =>
      decodeNpub('nsec1vl029mgpspedva04g90vltkh6fvh240zqtv9k0t9af8935ke9laqsnlfe5'),
    ).toThrow();
  });
  it('lists the three relays', () => {
    expect(FORWARD_RELAYS).toEqual([
      'wss://relay.damus.io',
      'wss://nos.lol',
      'wss://relay.primal.net',
    ]);
  });
});

describe('parseRelayMessage', () => {
  it('parses EVENT, EOSE and NOTICE frames', () => {
    expect(parseRelayMessage(JSON.stringify(['EVENT', 's', e0]))).toEqual({
      type: 'EVENT',
      sub: 's',
      event: e0,
    });
    expect(parseRelayMessage('["EOSE","s"]')).toEqual({ type: 'EOSE', sub: 's' });
    expect(parseRelayMessage('["NOTICE","slow down"]')).toEqual({
      type: 'NOTICE',
      message: 'slow down',
    });
    expect(parseRelayMessage('["OK","id",true,""]')?.type).toBe('OK');
  });
  it('ignores junk', () => {
    for (const raw of [
      '',
      'not json',
      '{}',
      '[]',
      '[1]',
      '["EVENT"]',
      '["EVENT","s"]',
      '["EOSE"]',
      '["WAT","x"]',
    ]) {
      expect(parseRelayMessage(raw)).toBeUndefined();
    }
  });
});

describe('isChainHead', () => {
  it('accepts exactly 64 hex characters', () => {
    expect(isChainHead(sample.heads[0] ?? '')).toBe(true);
    expect(isChainHead('A'.repeat(64))).toBe(true);
    for (const bad of [
      '',
      'abc',
      'g'.repeat(64),
      'a'.repeat(63),
      'a'.repeat(65),
      `${'a'.repeat(64)} extra`,
    ]) {
      expect(isChainHead(bad)).toBe(false);
    }
  });
});

describe('acceptEvent', () => {
  it('accepts a signed head from the expected key', () => {
    expect(acceptEvent(e0, sample.pubkey)).toEqual({
      id: e0.id,
      head: sample.heads[0],
      createdAt: e0.created_at,
    });
  });

  it('rejects an event from another key', () => {
    expect(acceptEvent(sample.foreign, sample.pubkey)).toBeUndefined();
  });

  it('rejects a changed head (the signature no longer matches)', () => {
    const forged = { ...e0, content: sample.heads[1] };
    expect(acceptEvent(forged, sample.pubkey)).toBeUndefined();
  });

  it('rejects a changed time and a wrong signature', () => {
    expect(acceptEvent({ ...e0, created_at: e0.created_at + 1 }, sample.pubkey)).toBeUndefined();
    expect(acceptEvent({ ...e0, sig: e1.sig }, sample.pubkey)).toBeUndefined();
  });

  it('rejects content that is not only a chain head, and other kinds', () => {
    expect(acceptEvent(sample.notAHead, sample.pubkey)).toBeUndefined();
    expect(acceptEvent(sample.wrongKind, sample.pubkey)).toBeUndefined();
  });

  it('rejects malformed objects without throwing', () => {
    for (const bad of [
      null,
      'x',
      1,
      {},
      { ...e0, tags: undefined },
      { ...e0, created_at: '1' },
      { ...e0, id: 5 },
    ]) {
      expect(acceptEvent(bad, sample.pubkey)).toBeUndefined();
    }
  });
});

describe('mergeHead', () => {
  const acc = (e: NostrEvent) => {
    const a = acceptEvent(e, sample.pubkey);
    if (a === undefined) throw new Error('sample event rejected');
    return a;
  };
  const [damus, nos, primal] = FORWARD_RELAYS as [string, string, string];

  it('adds a head with one relay', () => {
    const out = mergeHead([], damus, acc(e0));
    expect(out).toEqual([
      { id: e0.id, head: sample.heads[0], createdAt: e0.created_at, relays: [damus] },
    ]);
  });

  it('counts a second and third relay serving the same event once', () => {
    let h: ForwardHead[] = [];
    h = mergeHead(h, damus, acc(e0));
    h = mergeHead(h, nos, acc(e0));
    h = mergeHead(h, primal, acc(e0));
    expect(h).toHaveLength(1);
    expect(h[0]?.relays).toEqual([damus, nos, primal]);
  });

  it('does not double-count the same relay serving an event twice', () => {
    let h: ForwardHead[] = [];
    h = mergeHead(h, damus, acc(e0));
    h = mergeHead(h, damus, acc(e0));
    expect(h[0]?.relays).toEqual([damus]);
  });

  it('keeps newest first whatever order events arrive in', () => {
    let h: ForwardHead[] = [];
    for (const [relay, e] of [
      [nos, e1],
      [damus, e3],
      [primal, e0],
      [damus, e2],
    ] as const) {
      h = mergeHead(h, relay, acc(e));
    }
    expect(h.map((x) => x.id)).toEqual([e3.id, e2.id, e1.id, e0.id]);
    const times = h.map((x) => x.createdAt);
    expect(times).toEqual([...times].sort((a, b) => b - a));
  });

  it('does not change the list it was given', () => {
    const before = mergeHead([], damus, acc(e0));
    const snapshot = JSON.stringify(before);
    mergeHead(before, nos, acc(e0));
    mergeHead(before, nos, acc(e1));
    expect(JSON.stringify(before)).toBe(snapshot);
  });
});

describe('shortHead and the status line', () => {
  it('shortens a head to its ends', () => {
    expect(shortHead(sample.heads[0] ?? '')).toBe('2996f8e3…73fbaf43');
    expect(shortHead('abc')).toBe('abc');
  });

  it('prints the plain status line', () => {
    const now = Date.parse('2026-12-02T06:00:00Z');
    expect(forwardStatusLine({ now })).toBe(
      'Forward test: logging since Nov 24 · gaps shown · 0 settled · scored on Jan 1',
    );
  });

  it('shows 0 settled before Dec 4 whatever the caller says, and the count after', () => {
    expect(forwardStatusLine({ now: Date.parse('2026-12-03T23:59:00Z'), settled: 5 })).toContain(
      '0 settled',
    );
    expect(forwardStatusLine({ now: Date.parse('2026-12-10T00:00:00Z'), settled: 3 })).toContain(
      '3 settled',
    );
  });
});

// ── the feed, with a fake WebSocket (no network) ──────────────────────────

class FakeSocket implements SocketLike {
  onopen: ((ev: unknown) => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onerror: ((ev: unknown) => void) | null = null;
  onclose: ((ev: unknown) => void) | null = null;
  sent: string[] = [];
  closed = false;
  constructor(readonly url: string) {}
  send(d: string): void {
    this.sent.push(d);
  }
  close(): void {
    this.closed = true;
  }
  open(): void {
    this.onopen?.({});
  }
  say(frame: unknown[]): void {
    this.onmessage?.({ data: JSON.stringify(frame) });
  }
}

describe('ForwardFeed', () => {
  let sockets: FakeSocket[];
  const make = (): ForwardFeed =>
    new ForwardFeed({
      pubkey: sample.pubkey,
      socket: (url) => {
        const s = new FakeSocket(url);
        sockets.push(s);
        return s;
      },
    });
  const at = (url: string): FakeSocket => {
    const s = sockets.find((x) => x.url === url);
    if (s === undefined) throw new Error(`no socket for ${url}`);
    return s;
  };

  beforeEach(() => {
    sockets = [];
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('opens one socket per relay and asks for kind-1 events from the pubkey', () => {
    const feed = make();
    feed.start();
    feed.start(); // a second start does nothing
    expect(sockets.map((s) => s.url)).toEqual([...FORWARD_RELAYS]);
    for (const s of sockets) s.open();
    const req = JSON.parse(at(FORWARD_RELAYS[0] ?? '').sent[0] ?? '[]') as unknown[];
    expect(req[0]).toBe('REQ');
    expect(req[2]).toEqual({ kinds: [1], authors: [sample.pubkey], limit: 50 });
    expect(Object.values(feed.state().relays)).toEqual(['open', 'open', 'open']);
  });

  it('merges heads across relays, updates live and notifies subscribers', () => {
    const feed = make();
    const seen: number[] = [];
    feed.subscribe((s) => seen.push(s.heads.length));
    feed.start();
    for (const s of sockets) s.open();
    const sub = 'omens-forward';
    at('wss://relay.damus.io').say(['EVENT', sub, e0]);
    at('wss://nos.lol').say(['EVENT', sub, e0]);
    at('wss://relay.damus.io').say(['EVENT', sub, e1]);
    let s = feed.state();
    expect(s.heads.map((h) => [h.id, h.relays.length])).toEqual([
      [e1.id, 1],
      [e0.id, 2],
    ]);
    // A new head arrives live and goes on top.
    at('wss://relay.primal.net').say(['EVENT', sub, e2]);
    s = feed.state();
    expect(s.heads[0]?.id).toBe(e2.id);
    expect(seen.at(-1)).toBe(3);
  });

  it('drops forged, foreign and malformed events', () => {
    const feed = make();
    feed.start();
    for (const s of sockets) s.open();
    const sock = at('wss://nos.lol');
    sock.say(['EVENT', 'omens-forward', { ...e0, content: sample.heads[1] }]);
    sock.say(['EVENT', 'omens-forward', sample.foreign]);
    sock.say(['EVENT', 'omens-forward', sample.notAHead]);
    sock.say(['EVENT', 'other-sub', e0]);
    sock.onmessage?.({ data: 'garbage' });
    sock.onmessage?.({ data: 42 });
    expect(feed.state().heads).toEqual([]);
  });

  it('says Relays unreachable after 8 s of silence, and clears when a relay answers', () => {
    const feed = make();
    feed.start();
    vi.advanceTimersByTime(7999);
    expect(feed.state().unreachable).toBe(false);
    vi.advanceTimersByTime(1);
    expect(feed.state()).toMatchObject({ unreachable: true, answered: false });
    at('wss://nos.lol').say(['EOSE', 'omens-forward']);
    expect(feed.state()).toMatchObject({ unreachable: false, answered: true });
  });

  it('an open socket that says nothing is still unreachable', () => {
    const feed = make();
    feed.start();
    for (const s of sockets) s.open();
    vi.advanceTimersByTime(8000);
    expect(feed.state().unreachable).toBe(true);
  });

  it('an answer inside 8 s means the timer never fires', () => {
    const feed = make();
    feed.start();
    for (const s of sockets) s.open();
    at('wss://relay.damus.io').say(['EOSE', 'omens-forward']);
    vi.advanceTimersByTime(20_000);
    expect(feed.state().unreachable).toBe(false);
  });

  it('survives a relay that errors or closes, and a socket that cannot be built', () => {
    const feed = new ForwardFeed({
      pubkey: sample.pubkey,
      socket: (url) => {
        if (url === 'wss://nos.lol') throw new Error('blocked');
        const s = new FakeSocket(url);
        sockets.push(s);
        return s;
      },
    });
    feed.start();
    at('wss://relay.damus.io').onerror?.({});
    at('wss://relay.primal.net').open();
    at('wss://relay.primal.net').onclose?.({});
    expect(feed.state().relays).toEqual({
      'wss://relay.damus.io': 'closed',
      'wss://nos.lol': 'closed',
      'wss://relay.primal.net': 'closed',
    });
    vi.advanceTimersByTime(8000);
    expect(feed.state().unreachable).toBe(true);
  });

  it('stop closes every socket', () => {
    const feed = make();
    feed.start();
    feed.stop();
    expect(sockets.every((s) => s.closed)).toBe(true);
  });
});

describe('gaps in the log', () => {
  const H = 3600;
  const head = (id: string, t: number): ForwardHead => ({
    id,
    head: id.repeat(64).slice(0, 64),
    createdAt: t,
    relays: ['a'],
  });
  const T0 = Date.parse('2026-11-28T15:49:00Z') / 1000;

  it('puts a gap row wherever consecutive heads are more than three hours apart', () => {
    const heads = [
      head('d', T0 + 100 * H),
      head('c', T0 + 99 * H),
      head('b', T0 + H),
      head('a', T0),
    ];
    const rows = rowsWithGaps(heads);
    expect(rows.map((r) => (r.kind === 'head' ? r.head.id : 'gap'))).toEqual([
      'd',
      'c',
      'gap',
      'b',
      'a',
    ]);
    const gap = rows[2];
    expect(gap).toEqual({ kind: 'gap', from: T0 + H, to: T0 + 99 * H });
  });

  it('computes the gap from the head times, not from anything fixed', () => {
    const later = 1_900_000_000;
    const rows = rowsWithGaps([head('b', later + 10 * H), head('a', later)]);
    expect(rows[1]).toEqual({ kind: 'gap', from: later, to: later + 10 * H });
  });

  it('does not mark hourly heads, a skipped post, or a gap of exactly three hours', () => {
    const hourly = Array.from({ length: 6 }, (_, i) => head(`h${i.toString()}`, T0 + (5 - i) * H));
    expect(rowsWithGaps(hourly).every((r) => r.kind === 'head')).toBe(true);
    // One post a relay refused leaves two hours between heads: not a gap.
    const skipped = rowsWithGaps([head('b', T0 + 2 * H), head('a', T0)]);
    expect(skipped.every((r) => r.kind === 'head')).toBe(true);
    const exact = rowsWithGaps([head('b', T0 + 3 * H), head('a', T0)]);
    expect(exact.every((r) => r.kind === 'head')).toBe(true);
    expect(rowsWithGaps([head('b', T0 + 3 * H + 1), head('a', T0)])[1]?.kind).toBe('gap');
    expect(rowsWithGaps([head('b', T0 + 4 * H), head('a', T0)])[1]?.kind).toBe('gap');
  });

  it('finds more than one gap, sorts input of any order, and handles empty and single lists', () => {
    const rows = rowsWithGaps([head('a', T0), head('c', T0 + 50 * H), head('b', T0 + 20 * H)]);
    expect(rows.filter((r) => r.kind === 'gap')).toHaveLength(2);
    expect(rows[0]).toMatchObject({ kind: 'head', head: { id: 'c' } });
    expect(rowsWithGaps([])).toEqual([]);
    expect(rowsWithGaps([head('a', T0)])).toHaveLength(1);
  });

  it('Nov 27 02:11 → 04:11 is a skipped post, not a gap', () => {
    const a = Date.parse('2026-11-27T02:11:00Z') / 1000;
    const b = Date.parse('2026-11-27T04:11:00Z') / 1000;
    expect(rowsWithGaps([head('b', b), head('a', a)]).map((r) => r.kind)).toEqual(['head', 'head']);
  });

  it('labels a stop in publishing as "no head published", from the head times', () => {
    const from = Date.parse('2026-11-27T04:11:00Z') / 1000;
    const to = Date.parse('2026-12-02T06:08:00Z') / 1000;
    expect(gapLabel(from, to)).toBe(
      'Gap · Nov 27, 04:11 UTC → Dec 2, 06:08 UTC · no head published',
    );
    expect(gapLabel(from, to)).not.toContain('not logged');
    const rows = rowsWithGaps([head('b', to), head('a', from)]);
    expect(rows[1]).toEqual({ kind: 'gap', from, to });
  });
});

describe('a stalled publisher', () => {
  const H = 3600;
  const head = (id: string, t: number): ForwardHead => ({
    id,
    head: id.repeat(64).slice(0, 64),
    createdAt: t,
    relays: ['a'],
  });
  const NEWEST = Date.parse('2026-11-27T04:11:18Z') / 1000;
  const NOW = Date.parse('2026-12-02T07:30:00Z') / 1000;

  it('puts a gap row at the top when the newest head is more than three hours old', () => {
    const rows = rowsWithGaps([head('b', NEWEST), head('a', NEWEST - H)], { now: NOW });
    expect(rows[0]).toEqual({ kind: 'gap', from: NEWEST, to: 'now' });
    expect(rows.map((r) => r.kind)).toEqual(['gap', 'head', 'head']);
  });

  it('labels it "→ now · no head published", from the newest head time', () => {
    expect(gapLabel(NEWEST, 'now')).toBe('Gap · Nov 27, 04:11 UTC → now · no head published');
  });

  it('shows no top row while the publisher is current, up to exactly three hours', () => {
    const rows = (age: number): string[] =>
      rowsWithGaps([head('a', NOW - age)], { now: NOW }).map((r) => r.kind);
    expect(rows(0)).toEqual(['head']);
    expect(rows(H)).toEqual(['head']);
    expect(rows(2 * H)).toEqual(['head']);
    expect(rows(3 * H)).toEqual(['head']);
    expect(rows(3 * H + 1)).toEqual(['gap', 'head']);
  });

  it('moves with the clock: the same heads are current at one time and stalled at another', () => {
    const heads = [head('a', NEWEST)];
    expect(rowsWithGaps(heads, { now: NEWEST + 2 * H })[0]?.kind).toBe('head');
    expect(rowsWithGaps(heads, { now: NEWEST + 4 * H })[0]?.kind).toBe('gap');
  });

  it('adds nothing without a clock, and nothing for an empty list', () => {
    expect(rowsWithGaps([head('a', NEWEST)]).map((r) => r.kind)).toEqual(['head']);
    expect(rowsWithGaps([], { now: NOW })).toEqual([]);
  });

  it('keeps the inner gaps too: a stall after an earlier outage shows both', () => {
    const rows = rowsWithGaps(
      [head('c', NEWEST), head('b', NEWEST - 20 * H), head('a', NEWEST - 21 * H)],
      { now: NOW },
    );
    expect(rows.map((r) => r.kind)).toEqual(['gap', 'head', 'gap', 'head', 'head']);
    expect(rows[2]).toEqual({ kind: 'gap', from: NEWEST - 20 * H, to: NEWEST });
  });
});

describe('ForwardFeed reconnects a relay that drops (a browser flake must not cost the page a relay)', () => {
  let sockets: FakeSocket[];
  const make = (): ForwardFeed =>
    new ForwardFeed({
      pubkey: sample.pubkey,
      socket: (url) => {
        const s = new FakeSocket(url);
        sockets.push(s);
        return s;
      },
    });
  const forUrl = (url: string): FakeSocket[] => sockets.filter((s) => s.url === url);
  const DAMUS = 'wss://relay.damus.io';

  beforeEach(() => {
    sockets = [];
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('a connection that fails at first is retried and then serves its heads', () => {
    const feed = make();
    feed.start();
    // Chrome: error, then close 1006, with no open.
    const first = forUrl(DAMUS)[0] as FakeSocket;
    first.onerror?.({});
    first.onclose?.({});
    expect(feed.state().relays[DAMUS]).toBe('closed');
    expect(forUrl(DAMUS)).toHaveLength(1);
    vi.advanceTimersByTime(RECONNECT_MS[0] ?? 0);
    expect(forUrl(DAMUS)).toHaveLength(2);
    expect(feed.state().relays[DAMUS]).toBe('connecting');
    const second = forUrl(DAMUS)[1] as FakeSocket;
    second.open();
    expect(JSON.parse(second.sent[0] ?? '[]')[0]).toBe('REQ');
    second.say(['EVENT', 'omens-forward', e0]);
    second.say(['EOSE', 'omens-forward']);
    expect(feed.state().relays[DAMUS]).toBe('open');
    expect(feed.state().heads.map((h) => h.id)).toEqual([e0.id]);
  });

  it('error and close together schedule one retry, not two', () => {
    const feed = make();
    feed.start();
    const s = forUrl(DAMUS)[0] as FakeSocket;
    s.onerror?.({});
    s.onclose?.({});
    s.onclose?.({});
    vi.advanceTimersByTime(60_000);
    expect(forUrl(DAMUS).length).toBe(2);
  });

  it('says when the next try is, from the back-off, and the message counts down to it', () => {
    let clock = 1_000_000;
    const feed = new ForwardFeed({
      pubkey: sample.pubkey,
      now: () => clock,
      socket: (url) => {
        const s = new FakeSocket(url);
        sockets.push(s);
        return s;
      },
    });
    feed.start();
    expect(feed.state().nextRetryAt).toBeUndefined();
    (forUrl(DAMUS)[0] as FakeSocket).onclose?.({});
    const at = feed.state().nextRetryAt as number;
    expect(at).toBe(clock + (RECONNECT_MS[0] ?? 0));
    expect(quietRelays(at, clock)).toBe(
      'The relays are quiet. Even ghosts sleep. Trying again in 1 s.',
    );
    clock += 400;
    expect(quietRelays(at, clock)).toContain('Trying again in 1 s.');
    clock += 600;
    expect(quietRelays(at, clock)).toContain('Trying again in 0 s.');
    expect(quietRelays(undefined, clock)).toBe('The relays are quiet. Even ghosts sleep.');
  });

  it('waits longer after each failure and starts over once a relay talks', () => {
    const feed = make();
    feed.start();
    const fail = (n: number): void => {
      const s = forUrl(DAMUS)[n] as FakeSocket;
      s.onclose?.({});
    };
    fail(0);
    vi.advanceTimersByTime((RECONNECT_MS[0] ?? 0) - 1);
    expect(forUrl(DAMUS)).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(forUrl(DAMUS)).toHaveLength(2);
    fail(1);
    vi.advanceTimersByTime((RECONNECT_MS[1] ?? 0) - 1);
    expect(forUrl(DAMUS)).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(forUrl(DAMUS)).toHaveLength(3);
    // The third connection answers, so the next drop waits the shortest time again.
    const third = forUrl(DAMUS)[2] as FakeSocket;
    third.open();
    third.say(['EOSE', 'omens-forward']);
    third.onclose?.({});
    vi.advanceTimersByTime(RECONNECT_MS[0] ?? 0);
    expect(forUrl(DAMUS)).toHaveLength(4);
  });

  it('ignores events from a socket it has replaced', () => {
    const feed = make();
    feed.start();
    const old = forUrl(DAMUS)[0] as FakeSocket;
    old.onclose?.({});
    vi.advanceTimersByTime(RECONNECT_MS[0] ?? 0);
    old.say(['EVENT', 'omens-forward', e0]);
    old.onclose?.({});
    expect(feed.state().heads).toEqual([]);
    expect(forUrl(DAMUS)).toHaveLength(2);
  });

  it('the other relays keep serving while one retries', () => {
    const feed = make();
    feed.start();
    forUrl(DAMUS)[0]?.onclose?.({});
    const primal = forUrl('wss://relay.primal.net')[0] as FakeSocket;
    primal.open();
    primal.say(['EVENT', 'omens-forward', e1]);
    expect(feed.state().heads.map((h) => h.relays)).toEqual([['wss://relay.primal.net']]);
    expect(feed.state().unreachable).toBe(false);
  });

  it('stop cancels pending retries and closes sockets', () => {
    const feed = make();
    feed.start();
    forUrl(DAMUS)[0]?.onclose?.({});
    feed.stop();
    vi.advanceTimersByTime(120_000);
    expect(forUrl(DAMUS)).toHaveLength(1);
  });

  it('a socket that cannot be built is retried too', () => {
    let calls = 0;
    const feed = new ForwardFeed({
      pubkey: sample.pubkey,
      socket: (url) => {
        calls++;
        if (calls === 1) throw new Error('blocked');
        const s = new FakeSocket(url);
        sockets.push(s);
        return s;
      },
    });
    feed.start();
    expect(sockets).toHaveLength(2);
    vi.advanceTimersByTime(RECONNECT_MS[0] ?? 0);
    expect(sockets).toHaveLength(3);
  });
});
