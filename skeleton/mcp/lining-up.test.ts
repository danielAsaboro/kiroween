import { describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { loadBoardData } from '../src/grader/load.js';
import { ADVICE } from '../src/grader/desk.js';
import { whatIsLiningUp } from './lining-up.js';
import type { LiningUp } from './lining-up.js';
import { createServer } from './server.js';

const data = loadBoardData();

describe('whatIsLiningUp', () => {
  const out = whatIsLiningUp(data);
  const q = (id: string) => out.questions.find((x) => x.id === id);

  it('covers the five questions on the two boards', () => {
    expect(out.questions.map((x) => x.id)).toEqual(['iran', 'hormuz', 'taiwan', 'msft', 'meta']);
  });

  const pts = (x: number): number => Math.round(x * 1000) / 10;

  it('reports the lead question gap at the latest hour, from the replay (model M2)', () => {
    const last = data.replay?.hours.at(-1);
    expect(out.asOf?.hour).toBe(last?.hour);
    expect(q('iran')?.status).toBe('graded');
    expect(q('iran')?.gap).toEqual({
      points: pts((last?.fused ?? 0) - (last?.market ?? 0)),
      tells: pts(last?.fused ?? 0),
      market: pts(last?.market ?? 0),
      hour: last?.hour,
    });
  });

  it('reads an earlier hour when asked', () => {
    const first = whatIsLiningUp(data, { hour: 0 });
    const h0 = data.replay?.hours[0];
    expect(first.asOf?.index).toBe(0);
    expect(first.questions[0]?.gap).toMatchObject({
      points: pts((h0?.fused ?? 0) - (h0?.market ?? 0)),
      tells: pts(h0?.fused ?? 0),
      market: pts(h0?.market ?? 0),
    });
  });

  it('every tell carries its verdict and n from the grader', () => {
    expect(q('iran')?.tells).toEqual([
      {
        tell: 'fresh-wallets',
        state: 'Live',
        verdict: 'killed',
        n: 96,
        rows: 318,
        lowN: false,
        weight: 0,
        record: {
          hits: 16,
          falseAlarms: 18,
          misses: 82,
          separateWeeks: { hits: 8, falseAlarms: 6, misses: 46 },
          deltaBrier: -0.007,
          deltaBrierVs: 'vs the market with a base-rate shift',
        },
      },
      {
        tell: 'tankers',
        state: 'Live',
        verdict: 'killed',
        n: 96,
        rows: 318,
        lowN: false,
        weight: 0,
        record: {
          hits: 14,
          falseAlarms: 47,
          misses: 84,
          separateWeeks: { hits: 6, falseAlarms: 14, misses: 40 },
          deltaBrier: 0,
          deltaBrierVs: 'vs the market with a base-rate shift',
        },
      },
      {
        tell: 'pizza',
        state: 'Collecting',
        verdict: 'ungraded',
        n: 0,
        rows: null,
        lowN: true,
        weight: 0,
      },
    ]);
  });

  it('has no lead source while every tell sits at weight 0, and says why', () => {
    for (const x of out.questions) {
      expect(x.leadSource).toBeNull();
      expect(x.leadSourceNote).toContain('weight');
    }
  });

  it('picks the heaviest graded tell as the lead source', () => {
    const graded: typeof data = {
      ...data,
      tells: {
        ...data.tells,
        'fresh-wallets': {
          ...data.tells['fresh-wallets'],
          verdict: 'graded',
          shrunkWeight: [0.2, 0.1, 0.3],
        },
      },
    };
    const r = whatIsLiningUp(graded).questions[0];
    expect(r?.leadSource).toEqual({ tell: 'fresh-wallets', weight: 0.2 });
    expect(r?.leadSourceNote).toBeUndefined();
  });

  it('other questions are ungraded with no gap and n = 0 for every tell', () => {
    for (const id of ['hormuz', 'taiwan', 'msft', 'meta']) {
      expect(q(id)?.status).toBe('ungraded');
      expect(q(id)?.gap).toBeNull();
      for (const t of q(id)?.tells ?? []) {
        expect(t).toMatchObject({ verdict: 'ungraded', n: 0, lowN: true, weight: 0 });
      }
    }
    // The wallet tell is not graded for Taiwan even though it is graded for Iran.
    expect(q('taiwan')?.tells[0]).toMatchObject({
      tell: 'fresh-wallets',
      verdict: 'ungraded',
      n: 0,
    });
    expect(q('msft')?.tells.map((t) => t.state)).toEqual([
      'Collecting',
      'Collecting',
      'Collecting',
    ]);
  });

  it('works with no replay and carries no advice', () => {
    const noReplay: typeof data = { ...data };
    delete noReplay.replay;
    const bare = whatIsLiningUp(noReplay);
    expect(bare.asOf).toBeNull();
    expect(bare.questions.every((x) => x.gap === null)).toBe(true);
    expect(ADVICE.test(JSON.stringify(out))).toBe(false);
  });
});

describe('the what_is_lining_up tool over MCP', () => {
  async function connect(): Promise<Client> {
    const [a, b] = InMemoryTransport.createLinkedPair();
    await createServer(() => data).connect(a);
    const client = new Client({ name: 'test', version: '0.0.0' });
    await client.connect(b);
    return client;
  }

  it('is listed with a description', async () => {
    const client = await connect();
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name)).toEqual(['what_is_lining_up']);
    expect(tools[0]?.description).toContain('gap');
    await client.close();
  });

  it('returns the gap, lead source and every tell verdict and n for each question', async () => {
    const client = await connect();
    const res = await client.callTool({ name: 'what_is_lining_up', arguments: {} });
    const content = res.content as Array<{ type: string; text: string }>;
    expect(content[0]?.type).toBe('text');
    const body = JSON.parse(content[0]?.text ?? '{}') as LiningUp;
    expect(body).toEqual(JSON.parse(JSON.stringify(whatIsLiningUp(data))));
    for (const q of body.questions) {
      expect(q).toHaveProperty('gap');
      expect(q).toHaveProperty('leadSource');
      for (const t of q.tells) {
        expect(typeof t.verdict).toBe('string');
        expect(typeof t.n).toBe('number');
      }
    }
    await client.close();
  });

  it('takes an optional hour', async () => {
    const client = await connect();
    const res = await client.callTool({ name: 'what_is_lining_up', arguments: { hour: 0 } });
    const body = JSON.parse((res.content as Array<{ text: string }>)[0]?.text ?? '{}') as LiningUp;
    expect(body.asOf?.index).toBe(0);
    const h0 = data.replay?.hours[0];
    expect(body.questions[0]?.gap?.points).toBe(
      Math.round(((h0?.fused ?? 0) - (h0?.market ?? 0)) * 1000) / 10,
    );
    await client.close();
  });

  it('rejects a bad hour', async () => {
    const client = await connect();
    const res = await client
      .callTool({ name: 'what_is_lining_up', arguments: { hour: -3 } })
      .catch((e: unknown) => e);
    const failed = res instanceof Error || (res as { isError?: boolean }).isError === true;
    expect(failed).toBe(true);
    await client.close();
  });
});
