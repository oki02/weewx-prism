// UI texts of the configured language (see src/i18n/). Usage: t('home.h1'), t('tiles.gust', { v: '12' }).
import site from './site.js';
import { makeT } from '../i18n/translate.js';

export const t = makeT(site.i18n, site);
export const LANG = site.lang;
