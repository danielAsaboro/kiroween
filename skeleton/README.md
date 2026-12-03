# skeleton

The shared kit behind both boards.

- `src/tells/`: one adapter per tell, the only source of readings for that tell
- `src/grader/`: the walk-forward scorer, score cards and the parser for `board-data.json`
- `src/nostr/`: relay publisher and the Forward feed
- `src/board/` and `src/ui/`: board cells, the strip charts, the desk and the page shell
- `src/landing/`: the landing page's figures, read from the fixture
- `scripts/`: `pnpm grade`, the no-advice hook, the share image
- `mcp/`: the MCP server with the `what_is_lining_up` tool

See the [root README](../README.md) and `.kiro/specs/`.
