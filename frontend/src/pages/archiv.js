// Archive: years → monthly values (v2/archive/YYYY.json) → daily values (v2/archive/YYYY-MM.json).
// Navigation via the hash (#2025 or #2025-07), so old links (year-2025.html) can redirect here.
import { loaded, showError } from '../page.js';
import { load } from '../core/api.js';
import { DATA_ROOT } from '../core/config.js';
import { num, isoWeekday, monthName, dateTime, esc } from '../core/format.js';
import { t } from '../core/i18n.js';

const $ = (s) => document.querySelector(s);
let index = null;
let units = null;

// units come from current.json (fetched) – escape before they reach innerHTML / t() params
const unit = (k) => esc(units[k]);

const noaa = (y, m) => `${DATA_ROOT}archive/NOAA-${y}${m ? `-${m}` : ''}.txt`;
const stat = (label, value, meta = '') => `<div class="stat glass"><span class="stat__label">${label}</span><span class="stat__value">${value}</span>${meta ? `<span class="stat__meta">${meta}</span>` : ''}</div>`;
const sum = (s) => `<div class="stats">
  ${stat(t('common.mean'), `${num(s.outTemp_avg)} ${unit('temperature')}`)}
  ${stat(t('common.high'), `${num(s.outTemp_max)} ${unit('temperature')}`, dateTime(s.outTemp_max_time))}
  ${stat(t('common.low'), `${num(s.outTemp_min)} ${unit('temperature')}`, dateTime(s.outTemp_min_time))}
  ${stat(t('common.precipitation'), `${num(s.rain)} ${unit('rain')}`)}</div>`;
const th = (...labels) => labels.map((l) => `<th scope="col">${l}</th>`).join('');

async function showYear(y) {
  const d = await load(`archive/${y}.json`);
  const rows = d.months.filter((m) => m.has_data).map((m) => {
    const mm = m.month.slice(5);
    return `<tr><th scope="row"><a href="#${esc(m.month)}">${monthName(Number(mm))}</a></th><td>${num(m.outTemp_avg)}</td><td>${num(m.outTemp_max)}</td>
      <td>${num(m.outTemp_min)}</td><td>${num(m.rain)}</td><td>${esc(m.rain_days ?? '–')}</td><td>${esc(m.summer_days ?? '–')}</td><td>${esc(m.hot_days ?? '–')}</td><td>${esc(m.frost_days ?? '–')}</td></tr>`;
  }).join('');
  $('#view').innerHTML = `<h2>${t('archive.year', { y })}</h2>${sum(d.summary)}
    <div class="glass table-wrap"><table class="table"><thead><tr>${th(t('archive.month'), t('archive.avg', { unit: unit('temperature') }), t('archive.max'),
      t('archive.min'), t('archive.rain', { unit: unit('rain') }), t('climate.rain_days'), t('climate.summer_days'), t('climate.hot_days'), t('climate.frost_days'))}</tr></thead>
    <tbody>${rows}</tbody></table></div>
    <p class="more"><a href="${noaa(y)}">${t('archive.noaa_year', { y })}</a></p>`;
}

async function showMonth(y, m) {
  const d = await load(`archive/${y}-${m}.json`);
  const rows = d.days.map((x) => `<tr><th scope="row">${isoWeekday(x.date)}</th><td>${num(x.outTemp_avg)}</td><td>${num(x.outTemp_max)}</td><td>${num(x.outTemp_min)}</td>
    <td>${num(x.outHumidity_avg, 0)}</td><td>${num(x.barometer_avg)}</td><td>${num(x.rain)}</td><td>${num(x.wind_max, 0)}</td><td>${num(x.radiation_max, 0)}</td><td>${num(x.UV_max)}</td></tr>`).join('');
  $('#view').innerHTML = `<h2>${monthName(Number(m))} ${y} <a class="chip" href="#${y}">${t('archive.year', { y })}</a></h2>${sum(d.summary)}
    <div class="glass table-wrap"><table class="table"><thead><tr>${th(t('archive.day'), t('archive.avg', { unit: unit('temperature') }), t('archive.max'), t('archive.min'),
      t('archive.humidity'), t('archive.pressure', { unit: unit('pressure') }), t('archive.rain', { unit: unit('rain') }), t('archive.gust', { unit: unit('speed') }),
      t('archive.radiation'), t('archive.uv'))}</tr></thead><tbody>${rows}</tbody></table></div>
    <p class="more"><a href="${noaa(y, m)}">${t('archive.noaa_month', { month: monthName(Number(m)), y })}</a></p>`;
}

async function show() {
  try {
    if (!index) {
      [index, { units }] = await Promise.all([load('archive/index.json'), load('current.json')]);
      $('#years').innerHTML = [...index.years].reverse().map((yr) => `<a class="chip" href="#${esc(yr.year)}">${esc(yr.year)}</a>`).join('');
    }
    const latest = index.years.at(-1);
    // the regex already limits y/m to digits – esc() makes that explicit for the HTML sinks below
    const [, y0 = latest.year, m0] = location.hash.match(/^#(\d{4})(?:-(\d{2}))?$/) || [];
    const y = esc(y0);
    const m = m0 ? esc(m0) : undefined;
    document.querySelectorAll('#years a').forEach((a) => a.toggleAttribute('aria-current', a.hash === `#${y}`));
    $('#crumbs').textContent = m ? `${monthName(Number(m))} ${y}` : t('archive.year', { y });
    await (m ? showMonth(y, m) : showYear(y));
    loaded();
  } catch (err) {
    showError($('#crumbs'), err);
  }
}
addEventListener('hashchange', show);
show();
