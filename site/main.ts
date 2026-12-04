import '@fontsource-variable/newsreader/wght.css';
import '@fontsource-variable/newsreader/wght-italic.css';
import '@fontsource-variable/geist/wght.css';
import '@fontsource-variable/geist-mono/wght.css';
import './landing.css';
import boardData from '../fixtures/omens/board-data.json';
import { COLORS } from '../skeleton/src/ui/look.ts';
import {
  COBWEB_OPACITY,
  LANDING_BONE_OPACITY,
  LANDING_PUMPKIN_OPACITY,
  hauntNode,
  svgUrl,
  wallpaperSvg,
} from '../skeleton/src/ui/haunt.ts';
import { LAYOFFS_LINK } from '../apps/app-two/src/status.ts';
import { landingFigures } from '../skeleton/src/landing/figures.ts';

const f = landingFigures(boardData);

const set = (id: string, value: string): void => {
  const el = document.getElementById(id);
  if (el !== null) el.textContent = value;
};
set('v-sentence', f.verdict.sentence);
set('v-brier', f.verdict.brier.plain);
set('v-skill', f.verdict.brier.skill);
set('v-interval', f.verdict.brier.interval);
set('f-prereg', f.prereg);
set('l-layoffs', LAYOFFS_LINK);

// One row per tell: its state chip, then the plain words, then the statistics a step behind them.
const rows = document.getElementById('v-rows');
if (rows !== null) {
  for (const r of f.verdict.rows) {
    const li = document.createElement('li');
    const chip = document.createElement('span');
    chip.className = `chip chip--${r.verdict}`;
    chip.textContent = r.state;
    const text = document.createElement('div');
    text.className = 'row-text';
    const plain = document.createElement('p');
    plain.className = 'plain';
    const head = document.createElement('b');
    head.textContent = r.headline;
    plain.append(head, ` ${r.body}`);
    text.appendChild(plain);
    if (r.stats !== '') {
      const stats = document.createElement('p');
      stats.className = 'stat';
      // An interval stays whole: the line may break between items, never inside [lo, hi].
      for (const part of r.stats.split(/(\[[^\]]*\])/)) {
        if (part.startsWith('[')) {
          const keep = document.createElement('span');
          keep.className = 'nowrap';
          keep.textContent = part;
          stats.appendChild(keep);
        } else if (part !== '') {
          stats.append(part);
        }
      }
      text.appendChild(stats);
    }
    li.append(chip, text);
    rows.appendChild(li);
  }
}

// The haunted wallpaper: bone lines everywhere, pumpkin jack-o'-lanterns in the lower part.
const root = document.documentElement.style;
root.setProperty(
  '--wall-bone',
  svgUrl(wallpaperSvg({ bone: COLORS.fg, boneOpacity: LANDING_BONE_OPACITY, layer: 'rest' })),
);
root.setProperty(
  '--wall-jack',
  svgUrl(
    wallpaperSvg({
      bone: COLORS.fg,
      boneOpacity: LANDING_BONE_OPACITY,
      pumpkin: COLORS.pumpkin,
      pumpkinOpacity: LANDING_PUMPKIN_OPACITY,
      layer: 'jacks',
    }),
  ),
);
const scene = document.querySelector('.scene');
if (scene !== null) {
  const web = document.createElement('span');
  web.className = 'web';
  web.style.opacity = String(COBWEB_OPACITY);
  web.appendChild(hauntNode('cobweb'));
  scene.appendChild(web);
}
