// Site configuration and UI texts for the tests – the same as in the build (SITE_DIR, default site/).
// So every test runs unchanged against an English or a German site (npm test / npm run test:de).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadSite, SITE_DIR } from '../../build/site-plugin.js';
import { makeT } from '../../frontend/src/i18n/translate.js';

export const site = loadSite();
export const t = makeT(site.i18n, site);
export const LOCALE = site.station.language;
export const TZ = site.station.timezone;
export const fmt = (v, d) => new Intl.NumberFormat(LOCALE, { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
export const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Text of a UI string before its first {placeholder}, e.g. "Last rain" from "Last rain {ago} ago". */
export const prefix = (key) => t(key).split('{')[0].trim();
/** Hosts of external services in the configuration (webcam CDN, analytics), blocked in the tests. */
export const EXTERNAL = /cdn\.example\.com|analytics\.|gallery-/;
/** First <h2> of a legal text from the site folder (to check that it is included). */
export const legalHeading = (key) => readFileSync(join(SITE_DIR, site.legal[key]), 'utf8').match(/<h2>([^<]+)<\/h2>/)?.[1];
