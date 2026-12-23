// Home page: current values, tiles, 24 h charts; refreshed in step with the station.
import { loaded, showError } from '../page.js';
import '../components/wx-hero.js';
import '../components/wx-tile.js';
import '../components/wx-chart.js';
import { poll } from '../core/api.js';
import { TILES, STALE_AFTER_S, LOCALE } from '../core/config.js';
import { t } from '../core/i18n.js';
import { camTime, camTimeText, loadCam, loadedUrl } from '../core/webcam.js';
import { HOME_CHARTS } from '../core/charts.js';
import { chartDialog } from '../core/chart-dialog.js';
import { dateTime, num, isoLong, compass } from '../core/format.js';
import { site } from '../page.js';
import { skyFor, setSky } from '../core/sky.js';
import { initCamZoom } from '../core/cam-dialog.js';

const $ = (sel) => document.querySelector(sel);
const make = (tag, attrs) => Object.assign(document.createElement(tag), attrs);

// --- Placeholders: draw hero and tiles at once in their final size (with "–"),
// so nothing jumps down when the data arrives (CLS).
const span = { min: null, min_time: null, max: null, max_time: null };
const PLACEHOLDER = {
  generated: null, last_rain: null,
  units: { temperature: '°C', humidity: '%', pressure: 'hPa', speed: 'km/h', rain: 'mm', rain_rate: 'mm/h',
    radiation: 'W/m²', uv: '', et: 'mm', altitude: 'm', direction: '°' },
  current: {}, trend: { time_delta_s: 10800 }, almanac: {},
  today: { ...Object.fromEntries(['outTemp', ...TILES.map((t) => t.key)].map((k) => [k, span])),
    wind: { avg: null, max: null, max_time: null, max_dir: null }, rain: { sum: null }, rainRate: { max: null },
    ET: { sum: null, max: null } },
};
$('wx-hero').update(PLACEHOLDER);
$('#tiles').replaceChildren(...TILES.filter((t) => !t.optional).map((t) => {
  const el = make('wx-tile', { id: `tile-${t.key}` });
  el.update(t, PLACEHOLDER);
  return el;
}));

const CLIMATE = ['summer_days', 'hot_days', 'desert_days', 'tropical_nights', 'frost_days', 'ice_days', 'cold_days', 'rain_days']
  .map((k) => [k, t(`climate.${k}`)]);

// Webcam card (collapsible, the image only loads when opened)
const cam = site.features.webcam;
// Desktop: live image right next to the temperature (only loaded from 900 px, saves data on mobile)
const desktop = matchMedia('(min-width: 900px)');
function heroCam() {
  const fig = $('#hero-cam');
  // First load always (also for a prerendered page), refresh only when visible
  if (!cam?.enabled || !desktop.matches || (document.visibilityState !== 'visible' && fig.dataset.started)) return;
  const initial = !fig.dataset.started; // first time: the image already comes from the HTML (<picture>)
  fig.dataset.started = '1';
  fig.hidden = false; // reserve the space at once, so the layout does not jump
  loadCam(fig.querySelector('img'), cam, {
    initial,
    onload: (img) => {
      fig.classList.remove('hero-cam--error');
      camTime(loadedUrl(img)).then((d) => { $('#hero-cam-time').textContent = d ? t('home.cam_time', { time: camTimeText(d) }) : t('home.webcam'); });
    },
    onerror: () => { fig.classList.add('hero-cam--error'); $('#hero-cam-time').textContent = t('home.cam_error'); },
  });
}
if (cam?.enabled) {
  heroCam();
  desktop.addEventListener('change', heroCam);
  setInterval(heroCam, cam.refresh_s * 1000);
  // Prerendered page (speculation rules) or tab from the background: load as soon as it becomes
  // visible – otherwise the image would stay empty until the next interval (60 s)
  document.addEventListener('visibilitychange', heroCam);
  document.addEventListener('prerenderingchange', heroCam);
  $('#webcam-card').hidden = false;
  $('#webcam-card').addEventListener('toggle', (e) => {
    if (e.target.open) loadCam($('#home-cam'), cam);
  });
}

// --- History dialog: charts only on request (click on the history icon of a tile) ---
const dialog = chartDialog($('#chart-dialog'));
let latest = null;

function showCharts(ids) {
  const cfgs = ids.split(',').map((id) => HOME_CHARTS.find((c) => c.id === id)).filter(Boolean);
  dialog.el.dataset.showing = ids;
  $('#chart-dialog-title').textContent = cfgs.map((c) => c.title).join(' · ');
  const body = $('#chart-dialog-body');
  if (body.children.length !== cfgs.length || [...body.children].some((el, i) => el.id !== `chart-${cfgs[i].id}`)) {
    body.replaceChildren(...cfgs.map((c) => make('wx-chart', { id: `chart-${c.id}` })));
  }
  if (!latest) return;
  [...body.children].forEach((el, i) => el.update({ ...cfgs[i], height: 260 }, latest.day, latest.units));
}

document.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-charts]');
  if (!btn) return;
  dialog.open(btn);
  showCharts(btn.dataset.charts);
});

function yearAgo(c) {
  const y = c.year_ago;
  if (!y) { $('#year-ago').hidden = true; return; }
  const u = c.units;
  const row = (label, r, unit, d) => `<tr><td class="lo">${r.min === undefined ? '' : `${num(r.min, d)} ${unit}`}</td><th scope="row">${label}</th><td class="hi">${num(r.max ?? r.sum, d)} ${unit}</td></tr>`;
  $('#year-ago-body').innerHTML = `<p class="card__sub">${isoLong(y.date)}</p><table class="minmax"><tbody>
    ${row(t('home.ya_temp'), y.outTemp, u.temperature, 1)}${row(t('home.ya_hum'), y.outHumidity, '%', 0)}
    ${row(t('home.ya_baro'), y.barometer, u.pressure, 1)}${row(t('home.ya_dew'), y.dewpoint, u.temperature, 1)}
    ${row(t('home.ya_rain'), { sum: y.rain.sum }, u.rain, 1)}</tbody></table>`;
}

function homeStats(stats, units) {
  if (!stats?.years?.length) return;
  const e = stats.extremes || {};
  const [cur, prev] = [...stats.years].reverse();
  const val = (y, k) => (k === 'tropical_nights' ? e.tropical_nights?.[String(y.year)] ?? 0 : y.climate[k] ?? '–');
  $('#home-climate').innerHTML = `<table class="table"><thead><tr><th scope="col">${t('home.climate_days')}</th><th scope="col">${cur.year}</th>${prev ? `<th scope="col">${prev.year}</th>` : ''}</tr></thead><tbody>
    ${CLIMATE.map(([k, label]) => `<tr><th scope="row">${label}</th><td>${val(cur, k)}</td>${prev ? `<td>${val(prev, k)}</td>` : ''}</tr>`).join('')}
    <tr><th scope="row">${t('climate.heatwaves')}</th><td>${e.heatwave_count?.[String(cur.year)] ?? 0}</td>${prev ? `<td>${e.heatwave_count?.[String(prev.year)] ?? 0}</td>` : ''}</tr>
    </tbody></table>`;
  const r = stats.records.alltime;
  const u = { ...units, ...stats.units };
  const rec = (label, x, unit, d, extra = '') => `<tr><th scope="row">${label}</th><td>${x?.value === null || x?.value === undefined ? '–' : `${num(x.value, d)} ${unit}${extra}`}<small>${dateTime(x?.time)}</small></td></tr>`;
  $('#home-records').innerHTML = `<table class="table table--records"><thead><tr><th scope="col">${t('home.records_h')}</th><th scope="col"><span class="visually-hidden">${t('common.value_and_time')}</span></th></tr></thead><tbody>
    ${rec(t('records.outTemp_max'), r.outTemp_max, u.temperature, 1)}${rec(t('records.outTemp_min'), r.outTemp_min, u.temperature, 1)}
    ${rec(t('records.dewpoint_max'), r.dewpoint_max, u.temperature, 1)}${rec(t('records.dewpoint_min'), r.dewpoint_min, u.temperature, 1)}
    ${rec(t('records.wind_max'), r.wind_max, u.speed, 0, r.wind_max?.dir !== null ? ` ${t('common.from_dir', { dir: compass(r.wind_max?.dir) })}` : '')}
    ${rec(t('records.rainRate_max'), r.rainRate_max, u.rain_rate, 1)}
    ${e.warmest_night ? `<tr><th scope="row">${t('records.warmest_night')}</th><td>${num(e.warmest_night.min_c)} °C<small>${isoLong(e.warmest_night.date)}</small></td></tr>` : ''}
    ${e.longest_heatwave ? `<tr><th scope="row">${t('records.longest_heatwave')}</th><td>${t('common.days', { n: e.longest_heatwave.days })}<small>${isoLong(e.longest_heatwave.start)} – ${isoLong(e.longest_heatwave.end)}</small></td></tr>` : ''}
    </tbody></table>`;
}

function render({ current, day, stats }) {
  setSky(skyFor(current).sky);
  $('wx-hero').update(current);
  // optional tiles/charts (e.g. cloud base, ET) only when there is data today
  const tiles = TILES.filter((t) => !t.optional || (t.key === 'ET' ? current.today.ET?.sum > 0 : current.current[t.key] !== null));
  if ($('#tiles').children.length !== tiles.length) {
    $('#tiles').replaceChildren(...tiles.map((t) => make('wx-tile', { id: `tile-${t.key}` })));
  }
  [...$('#tiles').children].forEach((el, i) => el.update(tiles[i], current));
  latest = { day, units: current.units };
  if (dialog.el.open) showCharts(dialog.el.dataset.showing);
  yearAgo(current);
  homeStats(stats, current.units);

  const heat = stats?.extremes?.current_heatwave;
  $('#heatwave').hidden = !heat;
  if (heat) {
    $('#heatwave').innerHTML = t('home.heatwave', { n: heat.days, max: heat.max_c.toLocaleString(LOCALE) });
  }

  const stale = Date.now() / 1000 - current.generated > STALE_AFTER_S;
  $('#updated').innerHTML = `${t('common.as_of', { time: dateTime(current.generated) })}${
    stale ? ` <span class="badge badge--warn" data-testid="stale">${t('common.stale')}</span>` : ''}`;
  loaded();
}

poll(['current.json', 'day.json', 'stats.json'], render, (err) => showError($('#updated'), err));

initCamZoom();
