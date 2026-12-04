# Onboarding — Requirements

A judge who lands on any page has about 30 seconds. They see charts, lanes and numbers, but not what question the board answers, what to look at first, or what to do with it. The pages must explain themselves by guiding, not by adding paragraphs: the default screens stay clean, and help appears when a page is first opened or when someone asks for it.

## R1 The landing page

- A "Start here" list of three one-line steps above the board links:
  1. "An omen is a pattern people swear called the news: tanker flights, new betting wallets, the pizza index."
  2. "Omens checks each one against what actually happened, and gives it a grade."
  3. "Open a board. The tour shows you how to read it."
- Each board link gets one line saying what is on the board, built from the data (for example "Geopolitics: the Feb 28 Iran strike, 2 omens graded, both Killed").
- A "Take the tour" button opens the Geopolitics board with the tour on (`?tour=1`).

## R2 A tour on each board

- The tour starts on a first visit and on `?tour=1`. It remembers it was seen in `localStorage`. A "Tour" button in the top bar opens it again at any time.
- 5 to 7 steps. Each highlights the real element and says, in one or two sentences, what it is and how to read it, with a real number from the data as it is at that moment. A step whose element is not on the screen is left out.
- Esc, Skip and the arrow keys work. Focus moves into the step and returns to the Tour button. It runs at 390 px wide. The board's own keys (arrows step the replay, Esc goes out) do nothing while a tour is open.
- Geopolitics: the question and its price, make your call, the replay, the omen lanes, a score card, who moves first, the Keeper.
- This month: the story rail (the line that says the stories were found by rule appears when the file was refreshed), the chart, a news marker, the before-the-news line with "Was that unusual?", what stands out and the wallet label, the record.
- Layoffs: what Ungraded means and why (12 of 30 settled), and what will grade it.

## R3 "Try this"

Three worked examples per board, in a small panel reached from the Tour button and shown once at the end of the tour. Each is a question a real user would ask with one click that does it (sets the hash, opens a drawer, starts the replay), highlights the answer and states it in one line from the data. A test checks every example's answer text against the data.

## R4 Plain words

Terms such as fresh wallet, fill, toward YES/NO, anchor, base rate, Brier, Killed, Survives, Collecting and Ungraded get a dotted underline the first time they appear in a cell. Tapping, focusing or hovering one shows a one-sentence definition. The definitions live in one glossary module and are reused in the tour text.

## R5 Rules

- The tour uses driver.js (MIT, no dependencies), styled with the board's own palette and type. Shepherd.js is not used because of its licence.
- No advice words and none of the six banned words in any guidance text.
- Every number comes from the data. Tests never touch the network.
- The default screen gets no new paragraphs: guidance lives in the tour, the "Try this" panel and the glossary. (The landing page's "Start here" is the one exception, because it is the landing page's way in.)

## Tests

Unit tests for step building, the examples' answers and the glossary. A Playwright run at 1440×900 and 390×844 on each board with `?tour=1` checks that every step's target exists and is visible, that Next runs to the end, that each "Try this" example opens what it promises, and that nothing scrolls sideways.

## R6 Fixes after a first click-through

- The landing page puts "Start here", "Take the tour" and the board links right under the headline, inside the first screen at 1440×900; the verdict follows.
- Geopolitics: the "Make your call" card stays hidden while the tour runs until its step; skipped or finished before then, it is shown as usual. A reading in standard deviations is said plainly ("far above normal (13 standard deviations)"), and "standard deviation" is in the glossary. Who moves first says who leads whom, from the two lead-lag tests.
- This month: the first step says the question the board answers before the count. The record step names the story it is about, so it does not seem to contradict the month's line at the top.
- One word: text a reader sees says "omen" everywhere, never "tell". Code names and data keys stay.
- The tour's keys (Esc and the arrows) are handled by the tour itself, so that keeping them from the board cannot also keep them from the tour.
