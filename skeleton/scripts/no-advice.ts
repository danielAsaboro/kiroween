/**
 * PreToolUse hook for the write tool: refuse text that tells the reader what
 * to do with money. Reads the tool input JSON on stdin; exits 2 with a
 * message on stderr to block, 0 to allow.
 *
 * The four words are assembled from parts so this file does not trip its own
 * check when it is written.
 */
import { pathToFileURL } from 'node:url';

const WORDS = ['bu' + 'y', 'sel' + 'l', 'be' + 't', 'trad' + 'e'];

/** A word on its own: not inside an identifier (`tradeOff`, `sell_by`, `no-bet`). Property access and calls are checked in findAdvice. */
const ADVICE = new RegExp(`(?<![\\p{L}\\p{N}_-])(${WORDS.join('|')})(?![\\p{L}\\p{N}_-])`, 'giu');

/** Quote marks that show a word is being mentioned, not used. */
const QUOTES = new Set(['"', "'", '`', '*']);

/** The steering file that states the rule is allowed to name the words. */
const EXEMPT = /(?:^|\/)\.kiro\/steering\/honesty\.md$/;

/** First word used as advice in `text`, or undefined. A quoted word is a mention and passes. */
export function findAdvice(text: string): string | undefined {
  for (const m of text.matchAll(ADVICE)) {
    const word = m[0];
    const before = text[m.index - 1];
    const after = text[m.index + word.length];
    const mentioned =
      before !== undefined && after !== undefined && before === after && QUOTES.has(before);
    // Code, not prose: `obj.word`, `word(...)`, `{ word: 1 }`, `word = 1`.
    const prev2 = text[m.index - 2];
    const property = before === '.' && prev2 !== undefined && /[\p{L}\p{N}_)\]]/u.test(prev2);
    const codeLike = after !== undefined && '(:='.includes(after);
    if (!mentioned && !property && !codeLike) return word;
  }
  return undefined;
}

export interface WriteInput {
  path: string | undefined;
  /** Text that will be written (new content only, never the text being replaced). */
  text: string;
}

/** Pull the path and the new text out of the hook's JSON. Accepts a wrapped or a bare tool input. */
export function textBeingWritten(raw: string): WriteInput {
  let obj: unknown;
  try {
    obj = JSON.parse(raw);
  } catch {
    return { path: undefined, text: '' };
  }
  const root = (typeof obj === 'object' && obj !== null ? obj : {}) as Record<string, unknown>;
  const input = (
    typeof root['tool_input'] === 'object' && root['tool_input'] !== null
      ? root['tool_input']
      : root
  ) as Record<string, unknown>;
  const pick = (k: string): string => (typeof input[k] === 'string' ? input[k] : '');
  const text = ['content', 'newStr', 'new_str', 'file_text', 'text']
    .map(pick)
    .filter((t) => t !== '')
    .join('\n');
  const path = ['path', 'file_path', 'filePath'].map(pick).find((p) => p !== '');
  return { path, text };
}

export interface Verdict {
  block: boolean;
  message?: string;
}

export function check(raw: string): Verdict {
  const { path, text } = textBeingWritten(raw);
  if (path !== undefined && EXEMPT.test(path.replace(/\\/g, '/'))) return { block: false };
  const word = findAdvice(text);
  if (word === undefined) return { block: false };
  return {
    block: true,
    message:
      `no-advice: "${word}" reads as trading advice${path !== undefined ? ` in ${path}` : ''}. ` +
      'The board shows signals and gaps and leaves interpretation to the reader ' +
      '(see .kiro/steering/honesty.md). Rephrase, or put the word in quotes if you are only naming it.',
  };
}

async function readAll(): Promise<string> {
  let buf = '';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) buf += String(chunk);
  return buf;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void readAll().then((raw) => {
    const v = check(raw);
    if (v.block) {
      process.stderr.write(`${v.message ?? 'blocked'}\n`);
      process.exit(2);
    }
    process.exit(0);
  });
}
