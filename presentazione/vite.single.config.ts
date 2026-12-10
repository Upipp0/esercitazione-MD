import { copyFileSync, existsSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { stripLegacyKatexFonts } from './vite.config';

// Self-contained build: one HTML file, every asset inlined, runnable from file://
const outDir = fileURLToPath(new URL('./dist-single/', import.meta.url));

/** Rename dist-single/index.html -> dist-single/presentazione.html once the bundle is written. */
function renameToPresentazione(): Plugin {
  return {
    name: 'rename-to-presentazione-html',
    apply: 'build',
    closeBundle() {
      const src = `${outDir}index.html`;
      const dst = `${outDir}presentazione.html`;
      if (existsSync(src)) {
        copyFileSync(src, dst);
        rmSync(src);
      }
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [stripLegacyKatexFonts(), viteSingleFile({ removeViteModuleLoader: true }), renameToPresentazione()],
  build: {
    outDir: 'dist-single',
    emptyOutDir: true,
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
  },
});
