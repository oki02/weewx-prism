// Sun & moon from /v2/almanac.json
import { loaded, showError } from '../page.js';
import { load } from '../core/api.js';
import { time, dateLong, duration, num, dateTime } from '../core/format.js';
import { t } from '../core/i18n.js';

const $ = (s) => document.querySelector(s);
const tile = (label, value, meta = '') => `<div class="tile glass"><span class="tile__label">${label}</span><span class="tile__value">${value}</span>${meta ? `<span class="tile__meta">${meta}</span>` : ''}</div>`;

load('almanac.json').then((a) => {
  const s = a.sun; const m = a.moon;
  const seasons = [[t('almanac.spring'), s.equinox_vernal], [t('almanac.summer'), s.solstice_summer], [t('almanac.autumn'), s.equinox_autumnal], [t('almanac.winter'), s.solstice_winter]]
    .filter(([, x]) => x).sort((x, y) => x[1] - y[1]);
  $('#astro').innerHTML = [
    tile(t('almanac.sunrise'), time(s.rise), s.civil_dawn ? t('almanac.dawn', { t: time(s.civil_dawn) }) : ''),
    tile(t('almanac.sunset'), time(s.set), s.civil_dusk ? t('almanac.dusk', { t: time(s.civil_dusk) }) : ''),
    tile(t('almanac.daylight'), duration(s.daylight_s), s.transit ? t('almanac.transit', { t: time(s.transit) }) : ''),
    s.altitude !== undefined ? tile(t('almanac.position'), `${num(s.altitude)}°`, t('almanac.azimuth', { deg: num(s.azimuth, 0) })) : '',
    tile(t('almanac.phase'), t('almanac.phases')[m.phase_index] ?? m.phase, t('almanac.lit', { pct: m.fullness })),
    m.rise !== undefined ? tile(t('almanac.moon'), `↑ ${time(m.rise)} · ↓ ${time(m.set)}`) : '',
    m.next_full ? tile(t('almanac.next_full'), dateLong(m.next_full)) : '',
    m.next_new ? tile(t('almanac.next_new'), dateLong(m.next_new)) : '',
    seasons.length ? tile(t('almanac.next_season'), seasons[0][0], dateLong(seasons[0][1])) : '',
  ].join('');
  $('#updated').textContent = t('common.as_of', { time: dateTime(a.generated) });
  loaded();
}).catch((err) => showError($('#updated'), err));
