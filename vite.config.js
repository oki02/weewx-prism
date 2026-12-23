import { defineConfig } from 'vite';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { join, normalize, extname, resolve } from 'node:path';
import { sitePlugin, PAGE_FILES } from './build/site-plugin.js';

// `vite build` produces the neutral website (placeholders, relative paths) in skins/prism/www.
// It is completed by bin/user/prism_site.py: in weewx, or with `npm run build` into dist/.
// `vite preview` serves dist/ under BASE_PATH (default "/"), the weewx data from DATA_DIR under /v2/.
// The dev server serves the data from DATA_DIR (default: the fixtures).
const DATA_DIR = process.env.DATA_DIR || 'frontend/fixtures';
const TYPES = {
  '.json': 'application/json', '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.jpg': 'image/jpeg',
};

function weewxData() {
  const handler = (req, res, next) => {
    const url = decodeURIComponent((req.url || '').split('?')[0]);
    if (!/^\/(v2\/|archive\/|JSON\/|img\/cam\/|llms\.txt)/.test(url)) return next();
    const file = normalize(join(DATA_DIR, url));
    if (!file.startsWith(normalize(DATA_DIR)) || !existsSync(file) || !statSync(file).isFile()) return next();
    res.setHeader('Content-Type', TYPES[extname(file)] || 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-cache');
    createReadStream(file).pipe(res);
  };
  return {
    name: 'weewx-data',
    configureServer(s) { s.middlewares.use(handler); },
    configurePreviewServer(s) { s.middlewares.use(handler); },
  };
}

const input = Object.fromEntries(PAGE_FILES.map((f) => [f.replace('.html', ''), resolve('frontend', f)]));

export default defineConfig(({ isPreview }) => ({
  root: 'frontend',
  // relative: the website works in any folder of any web server
  base: isPreview ? process.env.BASE_PATH || '/' : './',
  plugins: [sitePlugin(), weewxData()],
  // apexcharts (~570 kB) is loaded via import() only when a chart becomes visible
  build: {
    outDir: isPreview ? '../dist' : '../skins/prism/www', emptyOutDir: true, chunkSizeWarningLimit: 650, rollupOptions: { input },
  },
  server: { port: 5173 },
  preview: { port: 4173, strictPort: true },
}));
