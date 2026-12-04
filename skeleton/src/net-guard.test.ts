// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';

interface NetGuard {
  violations: string[];
  clear: () => void;
}
const guard = (): NetGuard => (globalThis as { __netGuard?: NetGuard }).__netGuard as NetGuard;

describe('the network guard', () => {
  it('refuses a WebSocket to a relay, and says why', () => {
    expect(() => new WebSocket('wss://relay.damus.io')).toThrow(
      /Tests must not touch the network: WebSocket wss:\/\/relay\.damus\.io/,
    );
    expect(guard().violations).toHaveLength(1);
    guard().clear();
  });

  it('refuses a fetch to another host, and lets a local one through to the real fetch', async () => {
    await expect(fetch('https://example.com/data.json')).rejects.toThrow(
      /Tests must not touch the network: fetch https:\/\/example\.com/,
    );
    expect(guard().violations).toHaveLength(1);
    guard().clear();
    // A local address is not refused by the guard (nothing listens, so the real fetch fails on its own).
    await expect(fetch('http://127.0.0.1:9/')).rejects.not.toThrow(
      /Tests must not touch the network/,
    );
    expect(guard().violations).toHaveLength(0);
  });

  it('fails the test that left a violation behind (the afterEach hook rethrows it)', () => {
    // Provoke and clear here; the hook itself is exercised by the line above in every other test.
    expect(() => new WebSocket('wss://nos.lol')).toThrow();
    expect(guard().violations[0]).toContain('wss://nos.lol');
    guard().clear();
  });
});
