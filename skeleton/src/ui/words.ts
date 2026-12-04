/**
 * One word for the thing the board grades: "omen". The code and the data files
 * still say "tell" (a tell adapter, `tells` in board-data.json), so text that
 * comes from them is put through here before it is shown.
 */
export function omenWords(s: string): string {
  return s
    .replace(/\bTells\b/g, 'Omens')
    .replace(/\btells\b/g, 'omens')
    .replace(/\bTell\b/g, 'Omen')
    .replace(/\btell\b/g, 'omen')
    .replace(/\ba omen\b/g, 'an omen')
    .replace(/\bA omen\b/g, 'An omen');
}
