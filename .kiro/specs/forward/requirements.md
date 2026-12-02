# Forward — Requirements

## Overview

The forward test is a public, tamper-evident log of every live reading. Every hour, the node publishes the **head of a hash-chained log** to Nostr from `npub1c4y8cuqz58mv6e3mwvjwrc5tz3e8a0fd5nd4e7p0pnlumyqtqrfqkgwthu` to `relay.damus.io`, `nos.lol` and `relay.primal.net`. Each head is a kind-1 note whose content is only the chain head (a SHA-256 hex string).

This spec covers the reader: a Forward tab on the desk, and an MCP server that answers "what is lining up". Publishing is outside this spec. All relay code lives under `skeleton/src/nostr/` (`.kiro/steering/nostr.md`).

---

## R1 Forward panel

A fourth tab beside Event, Wire and Record. In the browser it:

1. decodes the npub with nostr-tools `nip19`;
2. opens WebSockets to the three relays;
3. requests kind-1 events from that pubkey;
4. verifies each event's signature with nostr-tools and drops any that fail, any from another pubkey, any not kind 1, and any whose content is not a 64-character hex head;
5. lists the latest heads, newest first, with the time, the head (shortened) and how many relays served it;
6. updates live as new events arrive.

The connection starts when the tab is first opened.

## R2 Status line

Plain text, always shown on the tab:

`Forward test: logging since Nov 24 · gaps shown · 0 settled · scored on Jan 1`

No class market settles before Dec 4, so the settled count is 0 until then. After that the caller supplies the count.

## R2a Gaps

A head on Nostr shows only when a chain head was **published**, not when readings were **logged**. The logger kept logging until 2026-11-28 16:49 UTC while the publisher stopped at 2026-11-27 04:11 UTC (deviation 18, not back-filled), and a relay refusing a post can skip an hour. The panel shows the stops and does not hide them. Wherever two consecutive heads are more than 3 hours apart, a row `Gap · <from> → <to> · no head published` sits between them. A single missed hourly post (2 hours between heads) is not a gap. The times come from the heads themselves; nothing is typed in.

If the newest head is more than 3 hours older than now, the same row sits at the top as `Gap · <newest head> → now · no head published`, so a stalled publisher is never hidden, whichever relays answered.

## R2b A relay that drops comes back

Browsers sometimes fail a relay connection (error, close 1006, no open). One failed attempt must not cost the page that relay: the feed reconnects a dropped relay with a growing wait (1, 2, 4, 8, 15, then 30 s), starts the wait over once the relay talks again, ignores events from a socket it has replaced, and stops retrying when the feed is stopped.

## R3 Unreachable relays

If no relay has answered (an event or an end-of-stored-events message) within 8 s, the panel shows **Relays unreachable**. The replay, the board and every other panel keep working. If a relay answers later, the message clears.

## R4 Tests

Parsing, event acceptance and the relay-count merge are unit-tested with recorded sample events. No test touches the network.

---

## R5 MCP server

`skeleton/mcp/` is a stdio MCP server (`@modelcontextprotocol/sdk`) with one tool, `what_is_lining_up`. For each question it returns:

- the gap (tells minus market, in points) with both values and the hour;
- the lead source;
- every tell's verdict and n.

Everything is read from the grader and `board-data.json`. A question or tell with no settled history reports `ungraded`, n = 0. The output carries no advice. The server is registered in `.kiro/settings/mcp.json`.

## Acceptance

- `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm build` pass.
- Tests cover event parsing, signature rejection, the relay-count merge, the feed with a fake WebSocket (including the 8 s timeout), the status line, and the tool output through an in-memory MCP client.
