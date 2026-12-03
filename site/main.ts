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
