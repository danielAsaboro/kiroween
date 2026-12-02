# Forward — Tasks

## Task 1 — Dependencies
`nostr-tools`, `@modelcontextprotocol/sdk`, `zod` in `@kiroween/skeleton`.

## Task 2 — nostr/forward.ts (pure)
Decode, parse, accept, merge, shorten, status line.

## Task 3 — ForwardFeed
Sockets, REQ, live merge, 8 s unreachable timer.

## Task 4 — Sample events and tests
Recorded sample events (throwaway key), tampered and foreign events, fake WebSocket, fake timers.

## Task 5 — Desk tab
Fourth tab, panel, FWD command; apps pass the feed.

## Task 6 — MCP server
`skeleton/mcp/` with `what_is_lining_up`, tests through an in-memory client, `.kiro/settings/mcp.json`.

## Task 7 — Green CI
`pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm build`.
