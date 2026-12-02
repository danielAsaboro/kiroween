/**
 * Omens MCP server (stdio). One tool: what_is_lining_up.
 * Registered in .kiro/settings/mcp.json.
 */
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { loadBoardData } from '../src/grader/load.js';
import type { BoardData } from '../src/grader/types.js';
import { whatIsLiningUp } from './lining-up.js';

const FIXTURE = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../fixtures/omens/board-data.json',
);

/** Build the server. `load` supplies the board data (tests pass their own). */
export function createServer(load: () => BoardData = () => loadBoardData(FIXTURE)): McpServer {
  const server = new McpServer({ name: 'omens', version: '0.0.0' });
  server.registerTool(
    'what_is_lining_up',
    {
      title: 'What is lining up',
      description:
        'For each question on the Omens boards: the gap between the fused tells and the market, ' +
        "the lead source, and every tell's verdict and n (settled markets scored). " +
        'Read from the grader. Signals only.',
      inputSchema: {
        hour: z
          .number()
          .int()
          .min(0)
          .optional()
          .describe('Replay hour index to read the gap at. Defaults to the latest hour.'),
      },
    },
    ({ hour }) => {
      const result = whatIsLiningUp(load(), hour === undefined ? {} : { hour });
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );
  return server;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void createServer().connect(new StdioServerTransport());
}
