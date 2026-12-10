import { defineConfig, type Plugin } from 'vite';

/**
 * Matches a `.woff2` source and everything after it up to the end of the `src:` declaration
 * (`;` or `}` in minified CSS), i.e. the redundant `.woff` / `.ttf` fallbacks. Fonts without a
 * `.woff2` source are left untouched.
 */
const LEGACY_FONT_RE = /(url\([^)]+\.woff2\)\s*format\(["']woff2["']\))[^;}]*/g;
const LEGACY_WOFF_TTF_RE = /(url\([^)]+\.woff\)\s*format\(["']woff["']\))[^;}]*/g;

const stripFallbacks = (css: string): string =>
  css.includes('.woff2') ? css.replace(LEGACY_FONT_RE, '$1') : css.replace(LEGACY_WOFF_TTF_RE, '$1');

/**
 * Drop legacy KaTeX `.woff` / `.ttf` fallbacks wherever a `.woff2` (or `.woff` for Size3)
 * source precedes them, so they are neither emitted nor inlined.
 */
export function stripLegacyKatexFonts(): Plugin {
  return {
    name: 'strip-legacy-katex-fonts',
    enforce: 'pre',
    config() {
      return {
        css: {
          postcss: {
            plugins: [
              {
                postcssPlugin: 'strip-legacy-katex-fonts',
                Declaration: {
                  src: (decl) => {
                    if (!decl.value.includes('KaTeX_')) return;
                    const next = stripFallbacks(decl.value);
                    if (next !== decl.value) decl.value = next;
                  },
                },
              },
            ],
          },
        },
      };
    },
    transform(code, id) {
      const path = id.split('?')[0];
      if (!path.includes('katex') || !path.endsWith('.css')) return null;
      return {
        code: code
          .replace(LEGACY_FONT_RE, '$1')
          .replace(/(url\([^)]+Size3[^)]+\.woff\)\s*format\(["']woff["']\))[^;}]*/g, '$1'),
        map: null,
      };
    },
  };
}

// Modular build for the web (GitHub Pages): presentazione/dist/
export default defineConfig({
  base: './',
  plugins: [stripLegacyKatexFonts()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
