import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { check, findAdvice, textBeingWritten } from './no-advice.js';

// The words are assembled so this file passes its own check.
const W = { buy: 'bu' + 'y', sell: 'sel' + 'l', bet: 'be' + 't', trade: 'trad' + 'e' };

describe('findAdvice', () => {
  it('flags each word used as advice, in any case', () => {
    expect(findAdvice(`You should ${W.buy} now`)).toBe(W.buy);
    expect(findAdvice(`${W.sell.toUpperCase()} before the close`)).toBe(W.sell.toUpperCase());
    expect(findAdvice(`Place a ${W.bet}.`)).toBe(W.bet);
    expect(findAdvice(`Worth a ${W.trade}?`)).toBe(W.trade);
    expect(findAdvice(`Time to ${W.buy}, ${W.sell} or hold`)).toBe(W.buy);
  });

  it('allows the words inside identifiers', () => {
    for (const text of [
      `const ${W.trade}Off = 1;`,
      `function get${W.buy[0]?.toUpperCase() ?? ''}${W.buy.slice(1)}Price() {}`,
      `${W.sell}_by_date`,
      `no-${W.bet}-zone`,
      `${W.trade.toUpperCase()}_LIMIT`,
      `${W.bet}ter`,
      `${W.trade}s`,
      `${W.buy}er`,
      `x.${W.trade}Count`,
    ]) {
      expect(findAdvice(text)).toBeUndefined();
    }
  });

  it('allows property access, calls and object keys, which are code', () => {
    expect(findAdvice(`order.${W.buy}.size`)).toBeUndefined();
    expect(findAdvice(`${W.sell}(order)`)).toBeUndefined();
    expect(findAdvice(`{ ${W.trade}: 1 }`)).toBeUndefined();
    expect(findAdvice(`const x = items[0].${W.bet};`)).toBeUndefined();
  });

  it('still flags a word at the end of a sentence', () => {
    expect(findAdvice(`Do it. ${W.buy}.`)).toBe(W.buy);
  });

  it('allows a word that is quoted, because it is named, not used', () => {
    expect(
      findAdvice(`Never write "${W.buy}" or '${W.sell}' or \`${W.bet}\` or **${W.trade}**.`),
    ).toBeUndefined();
  });

  it('still flags a word when only one side is quoted', () => {
    expect(findAdvice(`"${W.buy} now"`)).toBe(W.buy);
  });

  it('passes ordinary board copy', () => {
    expect(
      findAdvice('Tells 27.6% · Market 25.5% · Gap +2.1 pts. Killed under the preregistered rule.'),
    ).toBeUndefined();
    expect(findAdvice('')).toBeUndefined();
  });
});

describe('textBeingWritten', () => {
  it('reads a create call from the hook envelope', () => {
    const w = textBeingWritten(
      JSON.stringify({
        tool_name: 'write',
        tool_input: { command: 'create', path: 'a.md', content: 'hello' },
      }),
    );
    expect(w).toEqual({ path: 'a.md', text: 'hello' });
  });
  it('reads only the new text of a replace, not the old text', () => {
    const w = textBeingWritten(
      JSON.stringify({
        command: 'strReplace',
        path: 'a.md',
        oldStr: `${W.buy} it`,
        newStr: 'hold it',
      }),
    );
    expect(w.text).toContain('hold it');
    expect(w.text).not.toContain(W.buy);
  });
  it('survives bad JSON', () => {
    expect(textBeingWritten('not json')).toEqual({ path: undefined, text: '' });
  });
});

describe('check', () => {
  const input = (path: string, content: string): string =>
    JSON.stringify({ tool_name: 'write', tool_input: { command: 'create', path, content } });

  it('blocks advice and explains', () => {
    const v = check(input('docs/note.md', `Go ${W.buy} the dip`));
    expect(v.block).toBe(true);
    expect(v.message).toContain(W.buy);
    expect(v.message).toContain('docs/note.md');
    expect(v.message).toContain('honesty.md');
  });

  it('allows clean text', () => {
    expect(check(input('docs/note.md', 'The board shows a gap of 2 points.')).block).toBe(false);
  });

  it('allows the steering file that states the rule', () => {
    const text = `Never write the words ${W.buy}, ${W.sell}, ${W.bet} or ${W.trade} as an instruction.`;
    expect(check(input('.kiro/steering/honesty.md', text)).block).toBe(false);
    expect(check(input('/abs/repo/.kiro/steering/honesty.md', text)).block).toBe(false);
    expect(check(input('.kiro/steering/other.md', text)).block).toBe(true);
  });

  it('checks an insert and a replace too', () => {
    expect(
      check(JSON.stringify({ command: 'insert', path: 'a.md', content: `${W.sell} now` })).block,
    ).toBe(true);
    expect(
      check(
        JSON.stringify({
          command: 'strReplace',
          path: 'a.md',
          oldStr: 'x',
          newStr: `${W.bet} big`,
        }),
      ).block,
    ).toBe(true);
  });

  it('does not block on input it cannot read', () => {
    expect(check('').block).toBe(false);
    expect(check('{}').block).toBe(false);
  });
});

describe('the script as a hook', () => {
  const script = fileURLToPath(new URL('./no-advice.ts', import.meta.url));
  const run = (stdin: string): { status: number | null; stderr: string } => {
    const r = spawnSync(process.execPath, ['--import', 'tsx', script], {
      input: stdin,
      encoding: 'utf8',
    });
    return { status: r.status, stderr: r.stderr };
  };

  it('exits 2 with a message on stderr for advice', () => {
    const r = run(JSON.stringify({ tool_input: { path: 'a.md', content: `Go ${W.buy} now` } }));
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('no-advice');
    expect(r.stderr).toContain(W.buy);
  });

  it('exits 0 and stays quiet for clean text', () => {
    const r = run(JSON.stringify({ tool_input: { path: 'a.md', content: 'A gap of 2 points.' } }));
    expect(r.status).toBe(0);
    expect(r.stderr).toBe('');
  });
});
