// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  ADVICE,
  BANNED,
  callPrompt,
  geopoliticsExamples,
  geopoliticsSteps,
  plainReading,
  walletLeadPlain,
  leadStory,
  liveSteps,
  parseBoardData,
  parseTellCard,
  tellAnswer,
} from '@kiroween/skeleton';
import boardData from '../../../fixtures/omens/board-data.json';
import tankersCard from '../../../fixtures/omens/cards/tankers.json';
import walletsCard from '../../../fixtures/omens/cards/fresh-wallets.json';
import pizzaCard from '../../../fixtures/omens/cards/pizza.json';

const data = parseBoardData(boardData);
const cards = [walletsCard, tankersCard, pizzaCard].map(parseTellCard);
const root = (): HTMLElement => document.getElementById('app') as HTMLElement;
const deps = () => ({ root: root(), data, cards });
const yes = (): boolean => true;
const frames = async (): Promise<void> => {
  for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(() => r(undefined)));
};

/**
 * The parts of the rendered board the tour reads, with the classes and the text the
 * real board has on a 1440 px screen (the Playwright run checks the real thing).
 * jsdom has no layout, so the board draws no cells in it.
 */
const BOARD = `
<div id="app">
  <header class="tick"></header>
  <main class="board"><div class="vp">
    <div class="cell">
      <div class="cell-hd cell-hd--full">
        <div class="cell-title cell-title--q">US strikes Iran by February 28, 2026?</div>
        <div class="cell-slots">
          <span class="cell-slot"><span class="cell-slot-label">With the omens</span><span class="cell-slot-value">12.2%</span></span>
          <span class="cell-slot"><span class="cell-slot-label">Market</span><span class="cell-slot-value">25.5%</span></span>
          <span class="cell-slot"><span class="cell-slot-label">Difference</span><span class="cell-slot-value">−13.3 pts</span></span>
        </div>
        <p class="cell-record">On 96 settled markets the market alone was closer (Brier 0.198 vs 0.226, lower is better).</p>
      </div>
      <div class="call"><p class="call-text">x</p></div>
      <div class="cell cell--killed cell--dim"><div class="cell-hd cell-hd--card"><div class="cell-title cell-title--nm">Fresh wallets</div><div class="cell-slots"><span class="cell-slot-primary">$224k, 72 h</span></div></div></div>
      <div class="cell cell--killed cell--dim"><div class="cell-hd cell-hd--card"><div class="cell-title cell-title--nm">Tankers</div><div class="cell-slots"><span class="cell-slot-primary">13.0 sd above normal</span></div></div></div>
      <div class="cell cell--dim"><div class="cell-hd cell-hd--card"><div class="cell-title cell-title--nm">Pizza</div><div class="cell-slots"><span class="cell-slot-primary">—</span></div></div></div>
      <div class="cell cell--dim"><div class="cell-hd cell-hd--card"><div class="cell-title cell-title--nm">Polymarket</div><div class="cell-slots"><span class="cell-slot-primary">$224k, 72 h</span></div></div></div>
    </div>
  </div></main>
  <div class="scrub"><button class="play" aria-label="Play replay"></button></div>
  <aside class="margin"><section class="score"><div class="sc">
    <div class="card card--killed" data-tell="fresh-wallets"><div class="ch"><span>Fresh wallets</span><span class="pill">Killed</span></div>
      <p class="epitaph">Here lies Fresh wallets. Made forecasts 0.007 worse.</p>
      <button class="ev-btn lead-btn">Who moves first?</button>
      <div class="hl lead-line">Leads the price: about 1 h.</div></div>
    <div class="card card--killed"><div class="ch"><span>Tankers</span><span class="pill">Killed</span></div><p class="epitaph">Here lies Tankers.</p></div>
    <div class="card card--ungraded"><div class="ch"><span>Pizza</span><span class="pill">Collecting</span></div></div>
  </div></section></aside>
</div>`;

beforeEach(() => {
  document.body.innerHTML = BOARD;
  // A click on Who moves first? opens a drawer, as it does on the board.
  document.querySelector('.lead-btn')?.addEventListener('click', () => {
    document.body.insertAdjacentHTML(
      'beforeend',
      '<div class="evx"><section class="evx-dlg"><header class="evx-head"><h2>Who moves first?</h2><button class="evx-close">Close</button></header></section></div>',
    );
  });
  document.querySelector('.play')?.addEventListener('click', (e) => {
    (e.currentTarget as HTMLElement).setAttribute('aria-label', 'Pause replay');
  });
});

describe('the Geopolitics tour', () => {
  it('has the steps in the order the board is read', () => {
    const steps = geopoliticsSteps(deps());
    expect(steps.map((s) => s.id)).toEqual([
      'question',
      'call',
      'replay',
      'lanes',
      'card',
      'lead',
      'keeper',
    ]);
    expect(steps.length).toBeGreaterThanOrEqual(5);
    expect(steps.length).toBeLessThanOrEqual(7);
  });

  it('points at elements that are on the board', () => {
    const steps = geopoliticsSteps(deps());
    expect(liveSteps(steps, document, yes).map((s) => s.id)).toEqual(steps.map((s) => s.id));
  });

  it('leaves the call out once there is no call to make', () => {
    root().querySelector('.call')?.remove();
    const live = liveSteps(geopoliticsSteps(deps()), document, (e) => e !== null);
    expect(live.map((s) => s.id)).not.toContain('call');
    expect(live).toHaveLength(6);
  });

  it('is built from the same data the board is: the call needs the tankers to be over their line', () => {
    const quiet = structuredClone(data);
    if (quiet.replay?.hours[0] !== undefined) quiet.replay.hours[0].tankers_day = null;
    expect(geopoliticsSteps({ root: root(), data: quiet, cards }).map((s) => s.id)).not.toContain(
      'call',
    );
  });

  it('says the price and the gap from the screen, and they are the data’s', () => {
    const first = data.replay?.hours[0];
    expect(first).toBeDefined();
    // The price on the first hour is the one the board shows.
    expect(((first?.market ?? 0) * 100).toFixed(1)).toBe('25.5');
    const text = (geopoliticsSteps(deps())[0] as { text: () => string }).text();
    expect(text).toContain('US strikes Iran by February 28, 2026?');
    expect(text).toContain(`The market says ${((first?.market ?? 0) * 100).toFixed(1)}%`);
    expect(text).toMatch(/with the omens it is \d+\.\d%, a gap of −?\d+\.\d pts/);
  });

  it('asks the call from the data: the aircraft and the price on the first hour', () => {
    const call = geopoliticsSteps(deps()).find((s) => s.id === 'call');
    const prompt = callPrompt(data, 'Will the US strike Iran');
    expect(prompt).toContain('14 aircraft');
    expect(call?.text()).toContain(prompt ?? 'missing');
  });

  it('counts the replay’s hours from the data', () => {
    const replay = data.replay;
    const text = geopoliticsSteps(deps())
      .find((s) => s.id === 'replay')
      ?.text();
    expect(text).toContain(`${(replay?.hours.length ?? 0).toString()} hours`);
    expect(text).toContain('Feb 20');
    expect(text).toContain('Feb 28');
  });

  it('names the omens on the board, and not their sources', () => {
    const text = geopoliticsSteps(deps())
      .find((s) => s.id === 'lanes')
      ?.text();
    expect(text).toContain('Fresh wallets');
    expect(text).toContain('Tankers far above normal (13 standard deviations)');
    expect(text).not.toContain('sd above normal');
    expect(text).not.toContain('adsb.lol');
  });

  it('explains Killed in the glossary’s own words, after the card’s epitaph', () => {
    const text = geopoliticsSteps(deps())
      .find((s) => s.id === 'card')
      ?.text();
    expect(text).toMatch(/^Here lies Fresh wallets\. Made forecasts 0\.007 worse\./);
    expect(text).toContain('Killed means it added nothing the market didn’t already know');
  });

  it('reads the lead line and the Keeper’s line from the screen', () => {
    const steps = geopoliticsSteps(deps());
    expect(steps.find((s) => s.id === 'lead')?.text()).toBe(
      "New-wallet money moves about an hour before the price. The price doesn't move it. Press it to see the test.",
    );
    expect(steps.find((s) => s.id === 'keeper')?.text()).toContain('On 96 settled markets');
  });

  it('says "omen", never "tell"', () => {
    for (const s of geopoliticsSteps(deps())) {
      expect(/\btells?\b/i.test(`${s.title} ${s.text()}`), s.id).toBe(false);
    }
  });

  it('says nothing that reads as advice, nor any banned word', () => {
    for (const s of geopoliticsSteps(deps())) {
      expect(ADVICE.test(`${s.title} ${s.text()}`), s.id).toBe(false);
      expect(BANNED.test(`${s.title} ${s.text()}`), s.id).toBe(false);
    }
  });
});

describe('plain words for a reading', () => {
  it('says far above normal, with the number of standard deviations', () => {
    expect(plainReading('13.0 sd above normal')).toBe('far above normal (13 standard deviations)');
    expect(plainReading('2.5 sd above normal')).toBe('above normal (2.5 standard deviations)');
    expect(plainReading('1.0 sd above normal')).toBe('above normal (1 standard deviation)');
    expect(plainReading('$224k, 72 h')).toBe('$224k, 72 h');
  });
});

describe('who moves first, from the two tests', () => {
  it('says new-wallet money moves first when its test passes and the price’s does not', () => {
    const w = data.leadLag?.['fresh-wallets'];
    expect(w && w.grangerWalletToPrice < 0.01 && w.grangerPriceToWallet > 0.05).toBe(true);
    expect(walletLeadPlain(data)).toBe(
      "New-wallet money moves about an hour before the price. The price doesn't move it.",
    );
  });
  it('turns it round when the price is the one that leads, and says so when the tests do not settle it', () => {
    const flipped = structuredClone(data);
    const ll = flipped.leadLag?.['fresh-wallets'];
    if (ll !== undefined) {
      ll.xcorr = ll.xcorr.map((x) => ({ ...x, lag: -x.lag }));
      [ll.grangerWalletToPrice, ll.grangerPriceToWallet] = [
        ll.grangerPriceToWallet,
        ll.grangerWalletToPrice,
      ];
    }
    expect(walletLeadPlain(flipped)).toBe(
      "The price moves about an hour before new-wallet money. New-wallet money doesn't move it.",
    );
    const unsure = structuredClone(data);
    const u = unsure.leadLag?.['fresh-wallets'];
    if (u !== undefined) u.grangerPriceToWallet = 0.001;
    expect(walletLeadPlain(unsure)).toBe('The tests do not settle which one moves first.');
    const none = structuredClone(data);
    delete none.leadLag;
    expect(walletLeadPlain(none)).toBeNull();
  });
});

describe('the Geopolitics examples', () => {
  const ex = () =>
    geopoliticsExamples(deps(), {
      play: () => root().querySelector<HTMLElement>('.scrub .play')?.click(),
    });

  it('are three, each a question with a line from the data', () => {
    expect(ex().map((e) => e.id)).toEqual(['tankers', 'wallets-lead', 'call']);
    expect(ex().map((e) => e.question)).toEqual([
      'Did the tanker trackers really call the strike?',
      'Do new wallets lead the price?',
      'Make a call and see how you’d have done',
    ]);
  });

  it('say 61 fires, 14 YES, below the 31% base rate: Killed, as the card file has it', () => {
    const raw = tankersCard as unknown as {
      firedRows: number;
      hits: number;
      baseRate: number;
      pYesGivenFired: number;
      verdict: string;
    };
    const want = `${raw.firedRows.toString()} fires, ${raw.hits.toString()} YES, ${raw.pYesGivenFired < raw.baseRate ? 'below' : 'above'} the ${Math.round(raw.baseRate * 100).toString()}% base rate: ${raw.verdict === 'killed' ? 'Killed' : raw.verdict}`;
    expect(ex()[0]?.answer).toBe(want);
    expect(want).toBe('61 fires, 14 YES, below the 31% base rate: Killed');
    expect(tellAnswer(parseTellCard({ ...tankersCard, pYesGivenFired: 0.4 }))).toBe(
      '61 fires, 14 YES, above the 31% base rate: Killed',
    );
    expect(tellAnswer(parseTellCard(pizzaCard))).toBeNull();
  });

  it('say what Who moves first says for the wallets, from the data', () => {
    expect(ex()[1]?.answer).toBe(leadStory(data, 'fresh-wallets')?.headline);
    expect(ex()[1]?.answer).toContain('about 1 hour');
  });

  it('say how long the replay runs and how the market resolved', () => {
    const answer = ex()[2]?.answer ?? '';
    expect(answer).toContain(`${(data.replay?.hours.length ?? 0).toString()} hours`);
    expect(answer).toContain(`resolved ${data.replay?.settled.outcome ?? '?'}`);
  });

  it('do what they promise: the tanker card is marked, the lead drawer opens, the replay plays', async () => {
    const [tankers, wallets, call] = ex();
    tankers?.run();
    const card = root().querySelector(tankers?.highlight ?? '');
    expect(card?.textContent).toContain('Tankers');
    expect(card?.classList.contains('card')).toBe(true);
    wallets?.run();
    await frames();
    expect(document.querySelector('.evx-dlg')).not.toBeNull();
    expect(document.querySelector(wallets?.highlight ?? '')).not.toBeNull();
    (document.querySelector('.evx-close') as HTMLElement).click();
    call?.run();
    await frames();
    expect(root().querySelector('.scrub .play')?.getAttribute('aria-label')).toBe('Pause replay');
    expect(root().querySelector(call?.highlight ?? '')).not.toBeNull();
  });

  it('hold no advice word and no banned word', () => {
    for (const e of ex()) {
      expect(ADVICE.test(`${e.question} ${e.answer}`), e.id).toBe(false);
      expect(BANNED.test(`${e.question} ${e.answer}`), e.id).toBe(false);
    }
  });
});
