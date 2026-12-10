import { defineConfig } from 'vite';

// Modular build for the web (GitHub Pages): presentazione/dist/
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
