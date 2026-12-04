/** Small helpers the step builders share. */

/** The text of the first element that matches, with runs of white space made one space. */
export function textOf(root: ParentNode, selector: string): string {
  try {
    return (root.querySelector(selector)?.textContent ?? '').replace(/\s+/g, ' ').trim();
  } catch {
    // a selector this browser does not understand names nothing
    return '';
  }
}

/** The first sentence of a line: up to the first full stop that is followed by a space or the end. */
export function firstSentence(s: string): string {
  const m = /^.*?[.?!](?=\s|$)/.exec(s);
  return m === null ? s : m[0];
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Feb 28" from an ISO time, in UTC. */
export function dayOf(iso: string): string {
  const d = new Date(iso);
  return `${MONTHS[d.getUTCMonth()] ?? ''} ${d.getUTCDate().toString()}`;
}

/** "1 omen" / "2 omens". */
export const count = (n: number, one: string, many: string): string =>
  `${n.toString()} ${n === 1 ? one : many}`;
