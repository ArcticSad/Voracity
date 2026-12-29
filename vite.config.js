import { defineConfig } from 'vite';

// Fold every script and stylesheet into index.html so dist/index.html runs from file://.
function singleFile() {
  return {
    name: 'voracity-single-file',
    enforce: 'post',
    generateBundle(_, bundle) {
      const html = bundle['index.html'];
      if (!html) return;
      let out = String(html.source);
      for (const [name, item] of Object.entries(bundle)) {
        if (name === 'index.html') continue;
        const ref = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (item.type === 'chunk') {
          const tag = new RegExp(`<script[^>]*src="[^"]*${ref}"[^>]*></script>`);
          if (!tag.test(out)) continue;
          // lazy imports leave a preload marker that is only filled in for separate chunks
          const code = item.code.replace(/__VITE_PRELOAD__[0-9a-z_]*/g, 'void 0').replace(/<\/script/gi, '<\\/script');
          out = out.replace(tag, '');
          out = out.replace('</body>', () => `<script type="module">${code}</script>\n</body>`);
          delete bundle[name];
        } else if (name.endsWith('.css')) {
          const tag = new RegExp(`<link[^>]*href="[^"]*${ref}"[^>]*>`);
          if (!tag.test(out)) continue;
          out = out.replace(tag, () => `<style>${item.source}</style>`);
          delete bundle[name];
        }
      }
      html.source = out;
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [singleFile()],
  server: { port: 5199, strictPort: true, hmr: process.env.NOHMR ? false : undefined },
  build: {
    target: 'es2022',
    modulePreload: false,
    cssCodeSplit: false,
    assetsInlineLimit: 100_000_000,
    chunkSizeWarningLimit: 4000,
    rolldownOptions: { output: { codeSplitting: false } },
  },
  test: { include: ['tests/**/*.test.js'] },
});
