import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function singleHtml(studio: boolean): Plugin {
  return {
    name: 'rename-to-player-template',
    enforce: 'post',
    generateBundle(_options, bundle) {
      if (bundle['index.html']?.type === 'asset') {
        const asset = bundle['index.html'];
        // Keep the icon license in standalone exports.
        const license = ['lucide-react', ...(studio ? ['@babel/parser'] : [])]
          .map((pkg) => readFileSync(path.join(__dirname, 'node_modules', pkg, 'LICENSE'), 'utf8'))
          .join('\n');
        asset.source = String(asset.source).replace(
          '</body>',
          () => '<!-- ' + license.replaceAll('--', '—') + ' -->\n</body>',
        );
        if (studio) {
          const read = (name: string) => readFileSync(path.join(__dirname, name)).toString('base64');
          const voiced = path.join(__dirname, 'dist', 'news-dashboard-voiced.html');
          const story = existsSync(voiced)
            ? voiced
            : path.join(__dirname, 'dist', 'news-dashboard.html');
          const demo = existsSync(story)
            ? readFileSync(story, 'utf8').match(
                /<script id="flowstory-data" type="application\/json">([\s\S]*?)<\/script>/,
              )?.[1]
            : undefined;
          asset.source = asset.source
            .replace('__STUDIO_PLAYER__', () => read('dist/player-template.html'))
            .replace('__STUDIO_DEMO__', () =>
              demo ? Buffer.from(demo).toString('base64') : read('examples/news-dashboard.json'),
            );
        }
        asset.fileName = studio ? 'FlowStory-Studio.html' : 'player-template.html';
        bundle[asset.fileName] = asset;
        delete bundle['index.html'];
      }
    },
  };
}

export default defineConfig(({ mode }) => ({
  root: path.resolve(__dirname, mode === 'studio' ? 'src/studio' : 'src/player'),
  plugins: [react(), viteSingleFile(), singleHtml(mode === 'studio')],
  build: {
    outDir: path.resolve(__dirname, 'dist'),
    emptyOutDir: false,
    target: 'es2020',
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
  },
}));
