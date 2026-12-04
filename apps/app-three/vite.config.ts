import { defineConfig } from 'vite';
import { appBase } from '../../site/base.ts';

export default defineConfig(({ command }) => ({
  base: appBase('app-three', command),
  server: { fs: { allow: ['../..'] } },
  build: { outDir: '../../dist-site/app-three', emptyOutDir: true },
}));
