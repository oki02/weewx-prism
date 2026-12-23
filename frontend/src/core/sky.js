// Derives the sky mood (background) and a short description from the current data.
import { t } from './i18n.js';

// "dark" is never chosen automatically, only when fixed by the visitor
export const SKIES = { day: t('sky.day'), night: t('sky.night'), dusk: t('sky.dusk'), dark: t('sky.dark') };
const AUTO = 'wx-sky';     // sky determined automatically last time
const FIX = 'wx-sky-fix';  // sky fixed by the visitor ("More" page), empty = automatic

const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } }; // private mode/blocked
const write = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch { /* see above */ } };

/** Fixed sky or null (= automatic). */
export function fixedSky() {
  const s = read(FIX);
  return s && Object.hasOwn(SKIES, s) ? s : null;
}

/** Remember and show the automatically determined sky – unless the visitor fixed one.
 *  The next page starts with it (see the inline script in <head>). */
export function setSky(sky) {
  write(AUTO, sky);
  document.documentElement.dataset.sky = fixedSky() || sky;
}

/** Fix the sky (e.g. 'night') or pass null to switch back to automatic. */
export function fixSky(sky) {
  write(FIX, sky && Object.hasOwn(SKIES, sky) ? sky : null);
  document.documentElement.dataset.sky = fixedSky() || read(AUTO) || 'day';
}

/**
 * @param {object} c current.json
 * @returns {{ sky: 'day'|'night'|'dusk', text: string }}  sky by time of day only, text by weather
 */
export function skyFor(c) {
  const now = c.generated;
  const { sunrise, sunset } = c.almanac || {};
  const cur = c.current || {};
  const isDay = sunrise && sunset ? now >= sunrise && now <= sunset : (cur.radiation ?? 0) > 20;
  const nearTwilight = sunrise && sunset && (Math.abs(now - sunrise) < 2700 || Math.abs(now - sunset) < 2700);

  const sky = nearTwilight ? 'dusk' : isDay ? 'day' : 'night';

  if ((cur.rainRate ?? 0) > 0) return { sky, text: t('sky.rain') };
  if (nearTwilight) return { sky, text: now < (sunrise + sunset) / 2 ? t('sky.dawn') : t('sky.evening') };
  if (!isDay) return { sky, text: t('sky.night') };
  const clouds = cloudiness(cur);
  if (clouds === 'sunny') return { sky, text: (cur.outTemp ?? 0) >= 30 ? t('sky.hot_sunny') : t('sky.sunny') };
  if (clouds === 'partly') return { sky, text: t('sky.partly') };
  return { sky, text: t('sky.overcast') };
}

/**
 * Cloudiness from solar radiation (weather stations rarely have a cloud sensor).
 * Compared with maxSolarRad, the clear-sky radiation weewx calculates for the current sun position –
 * so it works in winter and summer, at noon and in the afternoon.
 * Clear days reach 75–86 % of it at a typical station (one year of data).
 * "Partly cloudy" means the sun comes through now and then. That shows in the peak of the last
 * 30 minutes (radiationMax30m). Uniform bright grey (high fog, thick veil clouds) lets 30–50 %
 * through in winter without sunny peaks – that is "overcast".
 * Without maxSolarRad (older data) or with a very low sun: fixed thresholds in W/m².
 * @returns {'sunny'|'partly'|'overcast'}
 */
export function cloudiness(cur) {
  const rad = cur.radiation ?? 0;
  const max = cur.maxSolarRad;
  if (max > 20) {
    const q = rad / max;
    if (q >= 0.6) return 'sunny';
    const peak = cur.radiationMax30m;
    if (peak == null) return q >= 0.3 ? 'partly' : 'overcast'; // older data without peak
    return peak / max >= 0.6 || q >= 0.5 ? 'partly' : 'overcast';
  }
  return rad > 500 ? 'sunny' : rad > 150 ? 'partly' : 'overcast';
}
