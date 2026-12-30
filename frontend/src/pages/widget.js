// Compact widget for embedding: <iframe src="/widget.html" width="350" height="180" style="border:0">.
// (Fixed 350 px width like the old widget, ~175 px tall, centered; the card itself stays transparent.)
// The same data as the old widget of the station site: current values with trend arrow, sun and
// moon times, moon phase with illumination and the report time. Values from current.json,
// sun/moon from almanac.json (moonrise/moonset only with pyephem – otherwise the keys are missing).
import '../styles/tokens.css';
import '../styles/glass.css';
import '../styles/layout.css';
import '../styles/pages.css';
import { poll } from '../core/api.js';
import { num, time, dateTime } from '../core/format.js';
import { skyFor, setSky } from '../core/sky.js';
import { t } from '../core/i18n.js';
import { ICON_SUN, ICON_MOON } from '../core/icons.js';

const $ = (id) => document.getElementById(id);

/** Rise and set with screen reader labels, like the hero: "↑ 07:45 ↓ 21:09". */
const riseSet = (rise, set) => `<span class="visually-hidden">${t('hero.rise')} </span>↑ ${time(rise)}`
  + ` <span class="visually-hidden">${t('hero.set')} </span>↓ ${time(set)}`;

/** Trend arrow ↗/↘ with tooltip – only for a real trend (±0.05, like the tiles), nothing when flat. */
function trend(value, deltaS) {
  if (value === null || value === undefined) return '';
  const cls = value > 0.05 ? 'up' : value < -0.05 ? 'down' : 'flat';
  if (cls === 'flat') return '';
  const hours = Math.round((deltaS || 10800) / 3600);
  return ` <span class="widget__trend widget__trend--${cls}" title="${t('tiles.trend', { h: hours })}">${cls === 'up' ? '↗' : '↘'}</span>`;
}

poll(['current.json', 'almanac.json'], ({ current: c, almanac: a }) => {
  const v = c.current; const u = c.units; const tr = c.trend || {};
  setSky(skyFor(c).sky);
  $('w-time').textContent = dateTime(c.generated);

  const sun = $('w-sun');
  if (a.sun && (a.sun.rise || a.sun.set)) {
    sun.innerHTML = `${ICON_SUN}<span class="visually-hidden">${t('hero.sun')}</span> ${riseSet(a.sun.rise, a.sun.set)}`;
  } else {
    sun.hidden = true;
  }

  const m = a.moon || {};
  const times = m.rise != null && m.set != null;
  const lit = m.fullness != null;
  const moon = $('w-moon');
  if (times || lit) {
    const phase = t('almanac.phases')[m.phase_index] ?? m.phase ?? '';
    moon.innerHTML = `${ICON_MOON}<span class="visually-hidden">${t('hero.moon')}</span>`
      + (times ? ` ${riseSet(m.rise, m.set)}` : '')
      + (lit ? `${times ? ' ·' : ''} <span data-testid="widget-moon-pct" title="${phase}">${m.fullness} %</span>` : '');
  } else {
    moon.hidden = true;
  }

  $('w-temp').innerHTML = `${num(v.outTemp)}${trend(tr.outTemp, tr.time_delta_s)}`;
  $('w-temp-unit').textContent = u.temperature;
  $('w-hum').textContent = num(v.outHumidity, 0);
  $('w-hum-unit').textContent = u.humidity;
  $('w-baro').innerHTML = `${num(v.barometer, 1)}${trend(tr.barometer, tr.time_delta_s)}`;
  $('w-baro-unit').textContent = u.pressure;
  document.body.dataset.loaded = 'true';
});