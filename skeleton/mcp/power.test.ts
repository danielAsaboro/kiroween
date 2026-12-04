import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { describe, expect, it } from 'vitest';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const POWER = join(ROOT, 'power/omens');
const read = (p: string): string => readFileSync(join(POWER, p), 'utf8');
const json = (p: string): Record<string, any> => JSON.parse(read(p)); // eslint-disable-line @typescript-eslint/no-explicit-any

interface Server {
  type?: string;
  command: string;
  args: string[];
  env?: Record<string, string>;
}

const repoServer = (): Server => {
  const cfg = JSON.parse(readFileSync(join(ROOT, '.kiro/settings/mcp.json'), 'utf8')) as {
    mcpServers: Record<string, Server>;
  };
  return cfg.mcpServers['omens'] as Server;
};
const powerServer = (): Server => json('mcp.json')['mcpServers']['omens'] as Server;

describe('the power follows the Kiro docs (Agent Plugins format)', () => {
  const m = json('plugin.json');

  it('has the required plugin.json fields', () => {
    expect(m['$schema']).toBe('https://agent-plugins.org/schemas/1.0.0/plugin.schema.json');
    expect(m['name']).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(m['name']).toBe('omens');
    expect(m['version']).toMatch(/^\d+\.\d+\.\d+$/);
    expect(typeof m['description']).toBe('string');
    expect(m['description'].length).toBeGreaterThan(20);
    expect(typeof m['author']?.name).toBe('string');
    expect(Array.isArray(m['keywords'])).toBe(true);
  });

  it('activates on the keywords people use', () => {
    const k = (m['keywords'] as string[]).map((x) => x.toLowerCase());
    for (const word of [
      'omen',
      'tell',
      'tankers',
      'pizza index',
      'fresh wallets',
      'polymarket',
      'strike',
      'omens',
    ]) {
      expect(k, word).toContain(word);
    }
    expect(m['repository']).toBe('https://github.com/danielasaboro/kiroween');
    expect(m['license']).toBe('MIT');
  });

  it('has an mcp.json with a stdio server and the optional files where the docs put them', () => {
    const c = json('mcp.json');
    expect(c['$schema']).toBe('https://agent-plugins.org/schemas/1.0.0/mcp.schema.json');
    const s = powerServer();
    expect(s.type).toBe('stdio');
    expect(typeof s.command).toBe('string');
    expect(Array.isArray(s.args)).toBe(true);
    expect(existsSync(join(POWER, 'dev.kiro/INSTRUCTIONS.md'))).toBe(true);
    expect(existsSync(join(POWER, 'dev.kiro/steering/honesty.md'))).toBe(true);
  });

  it('ships each skill in its own folder with a SKILL.md named after the folder', () => {
    const skills = readdirSync(join(POWER, 'skills'));
    expect(skills.sort()).toEqual(['add-a-tell', 'ask-the-board']);
    for (const name of skills) {
      const text = read(`skills/${name}/SKILL.md`);
      const front = /^---\n([\s\S]*?)\n---\n/.exec(text)?.[1] ?? '';
      expect(front, name).toMatch(new RegExp(`^name: ${name}$`, 'm'));
      expect(front, name).toMatch(/^description: .{20,}/m);
    }
  });

  it('holds nothing but the files the format reads', () => {
    const walk = (d: string): string[] =>
      readdirSync(d).flatMap((f) => {
        const p = join(d, f);
        return statSync(p).isDirectory() ? walk(p) : [p.slice(POWER.length + 1)];
      });
    expect(walk(POWER).sort()).toEqual([
      'dev.kiro/INSTRUCTIONS.md',
      'dev.kiro/steering/honesty.md',
      'mcp.json',
      'plugin.json',
      'skills/add-a-tell/SKILL.md',
      'skills/ask-the-board/SKILL.md',
    ]);
  });

  it('tells the user what to run first, and the README says how to install it', () => {
    const text = read('dev.kiro/INSTRUCTIONS.md');
    expect(text).toContain('git clone https://github.com/danielasaboro/kiroween.git');
    expect(text).toContain('pnpm install');
    expect(text).toContain('OMENS_REPO');
    const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
    expect(readme).toContain('power/omens');
  });
});

describe('the power and the repo launch the same server', () => {
  it('runs the same command on the same script, so they cannot drift', () => {
    const repo = repoServer();
    const power = powerServer();
    // The repo runs it from its own folder; the power changes into the clone first.
    const repoCommand = [repo.command, ...repo.args].join(' ');
    expect(repoCommand).toBe('pnpm --silent exec tsx skeleton/mcp/server.ts');
    expect(power.command).toBe('sh');
    expect(power.args[0]).toBe('-c');
    expect(power.args[1]).toMatch(/^cd "\$\{OMENS_REPO:\?[^}]+\}" && exec /);
    expect(power.args[1]?.endsWith(`exec ${repoCommand}`)).toBe(true);
    expect(power.env?.['OMENS_REPO']).toBe('${OMENS_REPO}');
    // The script both launch is real.
    expect(existsSync(join(ROOT, 'skeleton/mcp/server.ts'))).toBe(true);
  });

  it('starts the server the way the power config does, from another folder, and answers', async () => {
    const p = powerServer();
    const transport = new StdioClientTransport({
      command: p.command,
      args: p.args,
      env: { OMENS_REPO: ROOT },
      cwd: tmpdir(),
      stderr: 'pipe',
    });
    const client = new Client({ name: 'power-test', version: '0.0.0' });
    try {
      await client.connect(transport);
      const tools = await client.listTools();
      expect(tools.tools.map((t) => t.name)).toEqual(['what_is_lining_up']);
      const r = await client.callTool({ name: 'what_is_lining_up', arguments: {} });
      const text = (r.content as Array<{ type: string; text: string }>)[0]?.text ?? '';
      const out = JSON.parse(text) as {
        questions: Array<{ id: string; tells: Array<{ tell: string; record?: { hits: number } }> }>;
      };
      const tankers = out.questions[0]?.tells.find((t) => t.tell === 'tankers');
      expect(tankers?.record?.hits).toBe(14);
    } finally {
      await client.close();
    }
  }, 60_000);

  it('stops with a clear message when OMENS_REPO is not set', async () => {
    const p = powerServer();
    const { spawnSync } = await import('node:child_process');
    const run = spawnSync(p.command, p.args, {
      env: { PATH: process.env['PATH'] ?? '' },
      encoding: 'utf8',
      cwd: tmpdir(),
    });
    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain('set OMENS_REPO to your clone of the Omens repository');
  });
});
