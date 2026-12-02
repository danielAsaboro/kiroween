import { defineConfig } from 'vite';
import { appBase } from '../../site/base.ts';

export default defineConfig(({ command }) => ({
  base: appBase('app-one', command),
  server: { fs: { allow: ['../..'] } },
  build: { outDir: '../../dist-site/app-one', emptyOutDir: true },
}));
