// jsdom lacks matchMedia and CSS.escape, which the board uses in a browser.
// Only runs the stubs when a DOM is present.
if (typeof window !== 'undefined') {
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as unknown as typeof window.matchMedia;
  const g = globalThis as { CSS?: { escape?: (s: string) => string } };
  g.CSS ??= {};
  g.CSS.escape ??= (s: string) => s.replace(/[^\w-]/g, (c) => `\\${c}`);
}

// jsdom has no canvas: make getContext quiet instead of logging "not implemented".
if (typeof HTMLCanvasElement !== 'undefined') {
  HTMLCanvasElement.prototype.getContext = (() =>
    null) as unknown as HTMLCanvasElement['getContext'];
}

// ── No network in tests ─────────────────────────────────────────────────────
// A test that opens a real WebSocket or fetches a non-local URL fails, with a
// message that says which one. Tests give the board a fake relay feed instead.
import { afterEach } from 'vitest';

interface NetGuard {
  /** What was refused since the last check. */
  violations: string[];
  /** Forget the violations (a test that provokes the guard on purpose calls this). */
  clear: () => void;
}
const guard: NetGuard = { violations: [], clear: () => (guard.violations.length = 0) };
(globalThis as { __netGuard?: NetGuard }).__netGuard = guard;

const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
/** True for a URL that stays on this machine; a relative URL does too. */
function isLocal(raw: string): boolean {
  try {
    return LOCAL.has(new URL(raw, 'http://localhost/').hostname);
  } catch {
    return false;
  }
}
function refuse(kind: string, url: string): Error {
  const msg = `Tests must not touch the network: ${kind} ${url}. Give the board a fake feed or mock the call.`;
  guard.violations.push(msg);
  return new Error(msg);
}

const RealWebSocket = (globalThis as { WebSocket?: typeof WebSocket }).WebSocket;
if (RealWebSocket !== undefined) {
  class GuardedWebSocket extends RealWebSocket {
    constructor(url: string | URL, protocols?: string | string[]) {
      if (!isLocal(String(url))) throw refuse('WebSocket', String(url));
      super(url, protocols);
    }
  }
  Object.defineProperty(globalThis, 'WebSocket', {
    value: GuardedWebSocket,
    configurable: true,
    writable: true,
  });
  if (typeof window !== 'undefined') {
    Object.defineProperty(window, 'WebSocket', {
      value: GuardedWebSocket,
      configurable: true,
      writable: true,
    });
  }
}

const realFetch = (globalThis as { fetch?: typeof fetch }).fetch;
if (realFetch !== undefined) {
  const guarded = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!isLocal(url)) return Promise.reject(refuse('fetch', url));
    return realFetch(input, init);
  };
  Object.defineProperty(globalThis, 'fetch', {
    value: guarded,
    configurable: true,
    writable: true,
  });
}

afterEach(() => {
  if (guard.violations.length > 0) {
    const all = guard.violations.join('\n');
    guard.clear();
    throw new Error(all);
  }
});
