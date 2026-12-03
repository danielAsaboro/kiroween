import '@fontsource-variable/newsreader/wght.css';
import '@fontsource-variable/newsreader/wght-italic.css';
import '@fontsource-variable/geist/wght.css';
import '@fontsource-variable/geist-mono/wght.css';
import './landing.css';
import boardData from '../fixtures/omens/board-data.json';
import { landingFigures } from '../skeleton/src/landing/figures.ts';

const f = landingFigures(boardData);
const text: Record<string, string> = {
  'f-markets': f.markets.toString(),
  'f-forecasts': f.forecasts.toString(),
  'f-wallets': f.freshWallets,
  'f-tankers': f.tankers,
  'f-skill': f.skill,
  'f-ci': f.interval,
  'f-prereg': f.prereg,
};
for (const [id, value] of Object.entries(text)) {
  const el = document.getElementById(id);
  if (el !== null) el.textContent = value;
}
