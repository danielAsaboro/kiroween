# Forward — Design

## Nostr reader (`skeleton/src/nostr/forward.ts`)

Pure:

| Function | Job |
| --- | --- |
| `decodeNpub(npub)` | hex pubkey via `nip19.decode` |
| `parseRelayMessage(raw)` | `["EVENT", sub, ev]`, `["EOSE", sub]`, `["NOTICE", ...]` to a typed message; junk to `undefined` |
| `acceptEvent(ev, pubkey)` | kind 1, right pubkey, valid signature (`verifyEvent`), content is a 64-hex head |
| `mergeHead(heads, relay, ev)` | one entry per event id with the set of relays that served it; newest first |
| `shortHead(head)` | `abcd1234…89abcdef` |
| `forwardStatusLine({now, settled})` | the plain status line |

`ForwardFeed` owns the sockets. It takes the WebSocket constructor, a timer and the clock as options so tests run with a fake socket and fake timers.

- On open it sends `["REQ", sub, {kinds:[1], authors:[pubkey], limit:50}]`. The subscription stays open, so new heads arrive live.
- Messages are parsed, verified and merged; subscribers get the new `ForwardState`.
- An 8 s timer sets `unreachable` if no relay has sent an event or EOSE. A later answer clears it.
- A relay that errors or closes is marked `closed`; the others carry on. It is retried after `RECONNECT_MS` (1, 2, 4, 8, 15, 30 s, the last repeating); the wait restarts once the relay sends anything. Each relay has one live socket; events from a replaced socket are ignored; error plus close schedule a single retry.
- `rowsWithGaps(heads, {now})` adds a top gap row (`to: 'now'`) when the newest head is more than 3 hours old.

State: `{ heads, relays: Record<url, 'connecting'|'open'|'closed'>, answered, unreachable }`.

## Desk tab

`DeskTab` gains `'forward'` and the command bar a `FWD` command. `DeskContext.forward` is an optional `ForwardSource`. The feed starts on first open of the tab and the panel repaints on every state change. Without a source the tab says it is not available on this board.

Table: Time (UTC date and hour), Head (shortened, full head in the tooltip), Relays ("2 of 3").

## MCP (`skeleton/mcp/`)

- `lining-up.ts` — pure `whatIsLiningUp(data, {hour?})`. Questions come from a small registry (the five on the boards); the graded one reads the replay hour; every tell goes through `tellCard`, so a tell with no history comes out `ungraded`, n = 0, weight 0.
- Lead source: the tell with the highest weight; null when every tell is at weight 0.
- `server.ts` — `McpServer` + `StdioServerTransport`, tool `what_is_lining_up` with an optional `hour`. Output is JSON text.
- `.kiro/settings/mcp.json` runs it with `pnpm --silent exec tsx skeleton/mcp/server.ts`.
