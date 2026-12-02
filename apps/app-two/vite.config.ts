import { defineConfig } from 'vite';
import { appBase } from '../../site/base.ts';

export default defineConfig(({ command }) => ({
  base: appBase('app-two', command),
  server: { fs: { allow: ['../..'] } },
  build: { outDir: '../../dist-site/app-two', emptyOutDir: true },
}));
