/**
 * The Keeper on the month board: one caption for a story at time `t`, built
 * from the data only. It never looks past `t`: a news item is spoken of only
 * once it is first seen, an outcome only once the market has settled.
 */
import { clock, dayLabel, ms, shortTitle, storyRecord, storySpan } from './lines.js';
import type { MonthMarket, MonthStory } from './types.js';

interface Event {
  at: number;
  line: string;
}

const upper = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** "hack", "Iran", "foreign actor", "AI" from "FAA outage attributed to a hack?"; null when the question has no such shape. */
export function whatItWas(question: string): string | null {
  const m = /attributed to (?:an? )?(.+?)\?$/i.exec(question);
  return m?.[1] === undefined ? null : m[1];
}

function settleLine(group: MonthMarket[], at: number): string {
  const day = dayLabel(at);
  const outcomes = new Set(group.map((m) => m.outcome));
  if (group.length === 1) {
    const m = group[0] as MonthMarket;
    return `${day}. "${m.question}" settled ${m.outcome ?? '—'}.`;
  }
  if (outcomes.size === 1) {
    const o = group[0]?.outcome ?? '—';
    const labels = group.map((m) => whatItWas(m.question));
    if (labels.every((l): l is string => l !== null)) {
      return `${labels.map((l) => `${upper(l)}?`).join(' ')} Every one of those markets settled ${o}.`;
    }
    return `${day}. All ${group.length.toString()} markets settled ${o}.`;
  }
  const yes = group.filter((m) => m.outcome === 'YES').length;
  return `${day}. ${group.length.toString()} markets settled: ${yes.toString()} YES, ${(group.length - yes).toString()} NO.`;
}

/** The Keeper's caption for a story at time `t` (ms). */
export function monthKeeperLine(story: MonthStory, t: number): string {
  const span = storySpan(story);
  const events: Event[] = [
    {
      at: span.start,
      line: `${dayLabel(span.start)}. ${shortTitle(story.title)}: who put money down before the news?`,
    },
  ];

  // News, as it is first seen. Items first seen at the same moment are spoken of together.
  const seen = new Map<number, string[]>();
  for (const n of story.news) {
    if (n.firstSeen === null) continue;
    const at = ms(n.firstSeen);
    seen.set(at, [...(seen.get(at) ?? []), n.label]);
  }
  for (const [at, labels] of seen) {
    events.push({ at, line: `${dayLabel(at)}. ${labels.join('; ')}: first seen by GDELT.` });
  }

  // A market that moved before the press. The jump is spoken of when it happens; the press
  // is spoken of only once GDELT has seen the news, so the caption never gets ahead of it.
  for (const m of story.markets) {
    const a = m.anchor;
    if (a?.kind !== 'price') continue;
    const jump = ms(a.at);
    events.push({ at: jump, line: `The price jumped at ${clock(jump)}.` });
    if (a.gdeltAt !== null) {
      const press = ms(a.gdeltAt);
      events.push({
        at: press,
        line: `The price jumped at ${clock(jump)}. The press caught up at ${clock(press)}.`,
      });
    }
  }

  // Markets settling, grouped by the minute.
  const groups = new Map<number, MonthMarket[]>();
  for (const m of story.markets) {
    if (m.status !== 'settled' || m.settledAt === null) continue;
    const minute = Math.floor(ms(m.settledAt) / 60_000) * 60_000;
    groups.set(minute, [...(groups.get(minute) ?? []), m]);
  }
  for (const [at, group] of groups) events.push({ at, line: settleLine(group, at) });
  if (groups.size === 0) events.push({ at: span.end, line: storyRecord(story).lines[0] ?? '' });

  events.sort((a, b) => a.at - b.at);
  let line = events[0]?.line ?? '';
  for (const e of events) if (e.at <= t) line = e.line;
  return line;
}
