// Statistics: climate days per year, heat (tropical nights/heat waves), records.
import { loaded, showError, site } from '../page.js';
import '../components/wx-chart.js';
import { load } from '../core/api.js';
import { num, dateTime, dateLong, isoLong, compass, esc } from '../core/format.js';
import { t } from '../core/i18n.js';

const $ = (s) => document.querySelector(s);
const CLIMATE = ['desert_days', 'hot_days', 'summer_days', 'tropical_nights', 'heatwaves', 'cold_days', 'frost_days', 'ice_days', 'rain_days']
  .map((k) => [k, t(`climate.${k}`), t(`climate.def_${k}`)]);
const RECORDS = [
  ['outTemp_max', 'temperature', 1], ['outTemp_min', 'temperature', 1], ['dewpoint_max', 'temperature', 1],
  ['dewpoint_min', 'temperature', 1], ['outHumidity_min', 'humidity', 0], ['barometer_max', 'pressure', 1],
  ['barometer_min', 'pressure', 1], ['wind_max', 'speed', 0], ['rainRate_max', 'rain_rate', 1],
  ['rain_day_max', 'rain', 1], ['UV_max', 'uv', 1], ['radiation_max', 'radiation', 0],
].map(([k, unit, d]) => [k, t(`records.${k}`), unit, d]);

function render(stats) {
  const u = { ...stats.units, uv: '' };
  const tropByYear = stats.extremes?.tropical_nights || {};
  const hwByYear = stats.extremes?.heatwave_count || {};
  const years = stats.years.map((y) => ({ ...y, climate: { ...y.climate, tropical_nights: tropByYear[String(y.year)] ?? 0, heatwaves: hwByYear[String(y.year)] ?? 0 } }));

  // Climate days table: rows = indicator, columns = years (newest first)
  const ys = [...years].reverse();
  $('#climate').innerHTML = `<table class="table"><caption class="visually-hidden">${t('stats.h_climate')}</caption>
    <thead><tr><th scope="col">${t('stats.indicator')}</th>${ys.map((y) => `<th scope="col">${y.year}</th>`).join('')}</tr></thead><tbody>
    ${CLIMATE.map(([k, label, def]) => `<tr><th scope="row">${label}<small>${def}</small></th>${ys.map((y) => `<td>${y.climate[k] ?? '–'}</td>`).join('')}</tr>`).join('')}
    <tr><th scope="row">${t('stats.annual_mean')}</th>${ys.map((y) => `<td>${num(y.outTemp_avg)} ${u.temperature}</td>`).join('')}</tr>
    <tr><th scope="row">${t('common.precipitation')}</th>${ys.map((y) => `<td>${num(y.rain, 0)} ${u.rain}</td>`).join('')}</tr>
    </tbody></table>`;
  const ts = (y) => Date.UTC(Number(y.year), 6, 1) / 1000;
  $('#chart-climate').update({
    title: t('stats.chart'), type: 'bar', category: true,
    xFormat: (unix) => String(new Date(unix * 1000).getUTCFullYear()), unit: 'days', digits: 0, min: 0, height: 240,
    series: [{ key: 'summer', name: t('climate.summer_days'), color: '#ffcf8a' }, { key: 'hot', name: t('climate.hot_days'), color: '#ff8a6a' },
      { key: 'trop', name: t('climate.tropical_nights'), color: '#d9c2ff' }, { key: 'frost', name: t('climate.frost_days'), color: '#a9dcff' }],
  }, { series: {
    summer: years.map((y) => [ts(y), y.climate.summer_days]), hot: years.map((y) => [ts(y), y.climate.hot_days]),
    trop: years.map((y) => [ts(y), y.climate.tropical_nights]), frost: years.map((y) => [ts(y), y.climate.frost_days]),
  } }, { days: t('stats.days_unit') });

  // Heat
  const e = stats.extremes || {};
  const card = (label, value, meta = '') => `<div class="stat glass"><span class="stat__label">${label}</span><span class="stat__value">${value}</span>${meta ? `<span class="stat__meta">${meta}</span>` : ''}</div>`;
  const hw = e.current_heatwave;
  $('#heat').innerHTML = `<div class="stats">${[
    hw ? card(t('stats.current_heatwave'), t('common.days', { n: hw.days }), t('stats.since', { date: isoLong(hw.start) })) : '',
    card(t('stats.heatwaves_total'), (e.heatwaves || []).length, t('common.since_start')),
    e.longest_heatwave ? card(t('records.longest_heatwave'), t('common.days', { n: e.longest_heatwave.days }),
      `${isoLong(e.longest_heatwave.start)} – ${isoLong(e.longest_heatwave.end)}`) : '',
    e.warmest_night ? card(t('records.warmest_night'), `${num(e.warmest_night.min_c)} °C`, isoLong(e.warmest_night.date)) : '',
  ].join('')}</div>
  ${(e.heatwaves || []).length ? `<details class="glass about"><summary>${t('stats.all_heatwaves', { n: e.heatwaves.length })}</summary>
    <table class="table table--compact"><thead><tr><th scope="col">${t('stats.period')}</th><th scope="col">${t('stats.days')}</th><th scope="col">${t('stats.max')}</th></tr></thead><tbody>
    ${[...e.heatwaves].reverse().map((h) => `<tr><th scope="row">${isoLong(h.start)} – ${isoLong(h.end)}</th><td>${h.days}</td><td>${num(h.max_c)} °C</td></tr>`).join('')}
    </tbody></table></details>` : ''}`;

  // Records
  const r = stats.records;
  const yr = new Date(stats.generated * 1000).getFullYear();
  const cell = (rec, unit, d, k) => (rec?.value === null || rec?.value === undefined ? '–'
    : `<strong>${num(rec.value, d)}</strong> ${u[unit]}${k === 'wind_max' && rec.dir !== null ? ` ${t('common.from_dir', { dir: compass(rec.dir) })}` : ''}<small>${
      k === 'rain_day_max' ? dateLong(rec.time) : dateTime(rec.time)}</small>`);
  $('#records').innerHTML = `<table class="table table--records"><thead><tr><th scope="col">${t('stats.record')}</th><th scope="col">${t('stats.alltime')}</th><th scope="col">${yr}</th></tr></thead><tbody>
    ${RECORDS.map(([k, label, unit, d]) => `<tr><th scope="row">${label}</th><td>${cell(r.alltime[k], unit, d, k)}</td><td>${cell(r.year[k], unit, d, k)}</td></tr>`).join('')}
    </tbody></table>`;

  // Names and texts from the UI language; unknown keys fall back to the text from stats.json
  const defs = t('definitions');
  $('#defs').innerHTML = Object.entries(stats.definitions)
    .map(([k, v]) => `<dt>${esc(defs[k]?.[0] ?? k)}</dt><dd>${esc(defs[k]?.[1] ?? v.replace('>=', '≥'))}</dd>`).join('');
  $('#updated').textContent = t('stats.updated', { date: isoLong(site.station.data_since), time: dateTime(stats.generated) });
  loaded();
}

load('stats.json').then(render).catch((err) => showError($('#updated'), err));
