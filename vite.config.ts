import { defineConfig } from 'vite';
import { siteBase } from './site/base.ts';
import { verdictMeta } from './site/verdict-plugin.ts';

// Builds the landing page into dist-site/. The apps build into
// dist-site/app-one and dist-site/app-two from their own vite configs
// (see the root "build" script, which runs this first).
export default defineConfig(({ command }) => ({
  root: 'site',
  plugins: [verdictMeta()],
  base: siteBase(command),
  build: { outDir: '../dist-site', emptyOutDir: true },
}));
