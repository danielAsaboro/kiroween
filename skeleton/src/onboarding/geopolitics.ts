/**
 * The tour of the Geopolitics board, and its three examples. Text that depends
 * on the data is built here from the data; a figure that depends on where the
 * replay is (the prices at that hour) is read from the screen when the step is
 * shown.
 */
import { callPrompt } from '../ui/call.js';
import { leadStory, walletLeadPlain } from '../evidence/lead.js';
import type { BoardData, TellCard } from '../grader/types.js';
import { define } from './glossary.js';
import type { Example } from './examples.js';
import { dayOf, textOf } from './text.js';
import type { TourStep } from './tour.js';

const ASK = 'Will the US strike Iran';

/**
 * A reading in plain words: "13.0 sd above normal" becomes "far above normal
 * (13 standard deviations)". Anything else is left as the board shows it.
 */
export function plainReading(v: string): string {
  const m = /^(\d+(?:\.\d+)?) sd above normal$/.exec(v.trim());
  if (m === null) return v;
  const n = Number(m[1]);
  const shown = Number.isInteger(n) ? n.toString() : n.toFixed(1);
  return `${n >= 3 ? 'far above normal' : 'above normal'} (${shown} standard deviation${n === 1 ? '' : 's'})`;
}

export interface GeopoliticsDeps {
  root: HTMLElement;
  data: BoardData;
  cards: readonly TellCard[];
}

const VERDICT_WORD: Record<TellCard['verdict'], string> = {
  killed: 'Killed',
  ungraded: 'Ungraded',
  graded: 'Graded',
};

/** "61 fires, 14 YES, below the 31% base rate: Killed". Null when the card has no settled history. */
export function tellAnswer(card: TellCard): string | null {
  if (card.pYesGivenFired === null || card.baseRate === null) return null;
  const side = card.pYesGivenFired < card.baseRate ? 'below' : 'above';
  return `${card.firedRows.toString()} fires, ${card.hits.toString()} YES, ${side} the ${Math.round(card.baseRate * 100).toString()}% base rate: ${VERDICT_WORD[card.verdict]}`;
}

/** The card for a tell, by name. */
export const cardOf = (cards: readonly TellCard[], tell: string): TellCard | undefined =>
  cards.find((c) => c.tell === tell);

/** The score card whose heading says `name`, marked so a highlight can find it. */
function markCard(root: HTMLElement, name: string, mark: string): Element | null {
  for (const old of Array.from(root.querySelectorAll(`[data-tour="${mark}"]`)))
    old.removeAttribute('data-tour');
  const card = Array.from(root.querySelectorAll('.score .card')).find((c) =>
    (c.querySelector('.ch')?.textContent ?? '').trim().startsWith(name),
  );
  card?.setAttribute('data-tour', mark);
  card?.scrollIntoView?.({ block: 'nearest' });
  return card ?? null;
}

export function geopoliticsSteps({ root, data }: GeopoliticsDeps): TourStep[] {
  const slot = (label: string): string => {
    for (const s of Array.from(root.querySelectorAll('.cell-hd--full .cell-slot'))) {
      if (textOf(s, '.cell-slot-label') === label) return textOf(s, '.cell-slot-value');
    }
    return '';
  };
  const replay = data.replay;
  const prompt = callPrompt(data, ASK);
  const steps: TourStep[] = [
    {
      id: 'question',
      target: '.cell-hd--full',
      title: 'The question and its price',
      text: () => {
        const q = textOf(root, '.cell-hd--full .cell-title--q');
        const [market, tells, gap] = [slot('Market'), slot('With the omens'), slot('Difference')];
        return `${q} The market says ${market}; with the omens it is ${tells}, a gap of ${gap}. The gap is what the omens add to the price.`;
      },
    },
  ];
  if (prompt !== null) {
    steps.push({
      id: 'call',
      target: '.call',
      title: 'Make your call',
      text: () =>
        `Before the replay shows what happened, say what you expect: “${prompt}” You can skip it.`,
    });
  }
  steps.push(
    {
      id: 'replay',
      target: '.scrub',
      title: 'Replay',
      text: () => {
        const hours = replay?.hours ?? [];
        const first = hours[0];
        return replay === undefined || first === undefined
          ? 'Press play to watch the board hour by hour.'
          : `Press play to watch ${hours.length.toString()} hours, ${dayOf(first.hour)} to the ${dayOf(replay.settled.at)} settle, and see each omen fire before the strike is known.`;
      },
    },
    {
      id: 'lanes',
      target: '.vp .cell--killed',
      title: 'The omen lanes',
      text: () => {
        // One entry per omen card: its name and, when it has one, the reading that makes it fire.
        // The omens are the ones the scorecard has a card for; the sources under them are not.
        const omens = new Set(
          Array.from(root.querySelectorAll('.score .card .ch > :first-child')).map((e) =>
            (e.textContent ?? '').trim(),
          ),
        );
        const seen = new Set<string>();
        const names: string[] = [];
        for (const t of Array.from(root.querySelectorAll('.vp .cell-title--nm'))) {
          const name = (t.textContent ?? '').trim();
          if (name === '' || seen.has(name) || (omens.size > 0 && !omens.has(name))) continue;
          seen.add(name);
          const v = plainReading(textOf(t.closest('.cell-hd') ?? t, '.cell-slot-primary'));
          names.push(v === '' || v === '—' ? name : `${name} ${v}`);
        }
        return names.length === 0
          ? 'Each card is one omen, with the reading that makes it fire.'
          : `Each card is one omen, with the reading that makes it fire: ${names.join('; ')}.`;
      },
      side: 'right',
    },
    {
      id: 'card',
      target: '.score .card',
      title: 'A score card',
      text: () => {
        const name = textOf(root, '.score .card .ch');
        const epitaph = textOf(root, '.score .card .epitaph');
        const killed = textOf(root, '.score .card .pill') === 'Killed';
        return `${epitaph === '' ? name : epitaph} ${killed ? define('killed') : define('collecting')}`.trim();
      },
      side: 'left',
    },
    {
      id: 'lead',
      target: '.score .card[data-tell="fresh-wallets"] .lead-btn',
      title: 'Who moves first?',
      text: () =>
        `${walletLeadPlain(data) ?? 'Open the lead-lag evidence.'} Press it to see the test.`,
      side: 'left',
    },
    {
      id: 'keeper',
      target: '.cell-record',
      title: 'The Keeper',
      text: () =>
        `The Keeper narrates the replay on this line, omen by omen. Now it reads: “${textOf(root, '.cell-record')}”`,
    },
  );
  return steps;
}

export interface GeopoliticsActions {
  /** Start the replay. */
  play: () => void;
}

export function geopoliticsExamples(
  { root, data, cards }: GeopoliticsDeps,
  actions: GeopoliticsActions,
): Example[] {
  const out: Example[] = [];
  const tankers = cardOf(cards, 'tankers');
  const answer = tankers === undefined ? null : tellAnswer(tankers);
  if (answer !== null) {
    out.push({
      id: 'tankers',
      question: 'Did the tanker trackers really call the strike?',
      answer,
      run: () => void markCard(root, 'Tankers', 'tankers-card'),
      highlight: '[data-tour="tankers-card"]',
    });
  }
  const lead = leadStory(data, 'fresh-wallets');
  if (lead !== null) {
    out.push({
      id: 'wallets-lead',
      question: 'Do new wallets lead the price?',
      answer: lead.headline,
      run: () => {
        const card = markCard(root, 'Fresh wallets', 'wallets-card');
        card?.querySelector<HTMLElement>('.lead-btn')?.click();
      },
      highlight: '.evx-dlg .evx-head',
    });
  }
  const replay = data.replay;
  if (replay !== undefined && replay.hours[0] !== undefined) {
    out.push({
      id: 'call',
      question: 'Make a call and see how you’d have done',
      answer: `The replay runs ${replay.hours.length.toString()} hours from ${dayOf(replay.hours[0].hour)}, and ends at the ${dayOf(replay.settled.at)} settle, where the market resolved ${replay.settled.outcome}.`,
      run: actions.play,
      highlight: '.scrub',
    });
  }
  return out;
}
