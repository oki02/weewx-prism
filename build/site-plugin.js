// Vite plugin for the Prism website.
//
// The build is neutral: the pages keep their placeholders ({{t.…}}, {{station.…}}, <!-- @head --> …) and
// go with the UI texts (i18n/*.json) to skins/prism/www. bin/user/prism_site.py fills them in later – in
// weewx (SiteGenerator), with `npm run build` for a site folder, and here in the dev server. So the
// placeholder logic exists only once, in Python.
//
// SITE_DIR=<folder> selects the configuration for the dev server and the tests (default: site/).
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join, basename, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const SITE_DIR = process.env.SITE_DIR || 'site';
export const I18N_DIR = join(ROOT, 'frontend/src/i18n');
const RENDERER = join(ROOT, 'bin/user/prism_site.py');

/** Runs the renderer (python3 bin/user/prism_site.py …) and returns its output. */
export function prismSite(args, input) {
  const r = spawnSync('python3', [RENDERER, ...args, '--site', join(SITE_DIR, 'site.config.json'), '--i18n', I18N_DIR],
    { input, encoding: 'utf8', maxBuffer: 1 << 26 });
  if (r.error) throw new Error(`python3 is needed for the Prism pages: ${r.error.message}`);
  if (r.status !== 0) throw new Error(r.stderr);
  return r.stdout;
}

/** The configuration as the pages get it (with UI texts and defaults) – for the tests. */
export const loadSite = () => JSON.parse(prismSite(['site']));

/** All page templates (frontend/*.html). */
export const PAGE_FILES = readdirSync(join(ROOT, 'frontend')).filter((f) => f.endsWith('.html'));

export function sitePlugin() {
  let isDev = false;
  return {
    name: 'prism-site',
    configResolved(config) { isDev = config.command === 'serve'; },
    // Dev server: the manifest (else index.html would come back)
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if ((req.url || '').split('?')[0] !== '/manifest.webmanifest') return next();
        res.setHeader('Content-Type', 'application/manifest+json');
        res.end(prismSite(['page', '--page', 'manifest.webmanifest']));
      });
    },
    transformIndexHtml: {
      order: 'pre',
      // Dev server: fill the page with the site configuration (data under /v2/ from the fixtures)
      handler: (html, ctx) => (isDev ? prismSite(['page', '--page', basename(ctx.filename), '--data-root', '/'], html) : html),
    },
    // Build: the UI texts go along with the neutral website
    generateBundle() {
      for (const f of readdirSync(I18N_DIR).filter((n) => n.endsWith('.json'))) {
        this.emitFile({ type: 'asset', fileName: `i18n/${f}`, source: readFileSync(join(I18N_DIR, f), 'utf8') });
      }
    },
  };
}
