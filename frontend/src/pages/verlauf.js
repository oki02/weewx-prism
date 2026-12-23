// History: tabs today/yesterday/week/month/year, period via the URL hash (#woche).
// The hash names stay German in every language, so existing links keep working.
import { loaded, showError } from '../page.js';
import { hasData } from '../components/wx-chart.js';
import { load } from '../core/api.js';
import { SHORT_CHARTS, DAILY_CHARTS } from '../core/charts.js';
import { num, dateTime, time, date } from '../core/format.js';
import { chartDialog } from '../core/chart-dialog.js';
import { t } from '../core/i18n.js';

const PERIODS = {
  heute: { file: 'day.json', charts: SHORT_CHARTS, label: t('history.l_today') },
  gestern: { file: 'yesterday.json', charts: SHORT_CHARTS, label: t('history.l_yesterday') },
  woche: { file: 'week.json', charts: SHORT_CHARTS, label: t('history.l_week') },
  monat: { file: 'month.json', charts: SHORT_CHARTS.map((c) => (c.id === 'rain' ? { ...c, title: t('charts.rain_daily') } : c)), label: t('history.l_month') },
  jahr: { file: 'year.json', charts: DAILY_CHARTS, label: t('history.l_year') },
};
const $ = (s) => document.querySelector(s);
let units = null;

const values = (arr) => (arr || []).map(([, v]) => v).filter((v) => v !== null);
function extreme(arr, fn) {
  let best = null;
  for (const [t, v] of arr || []) if (v !== null && (best === null || fn(v, best[1]))) best = [t, v];
  return best;
}

function summary(period, data) {
  const s = data.series;
  const fmtT = period === 'heute' || period === 'gestern' ? time : date;
  const max = extreme(s.outTemp_max || s.outTemp, (a, b) => a > b);
  const min = extreme(s.outTemp_min || s.outTemp, (a, b) => a < b);
  const rain = values(s.rain).reduce((a, b) => a + b, 0);
  const gust = extreme(s.windGust, (a, b) => a > b);
  const u = units;
  const item = (label, v, extra = '') => `<div class="stat glass"><span class="stat__label">${label}</span>`
    + `<span class="stat__value">${v}</span>${extra ? `<span class="stat__meta">${extra}</span>` : ''}</div>`;
  return `<h2 class="visually-hidden">${t('history.summary', { period: PERIODS[period].label })}</h2>`
    + item(t('common.high'), max ? `${num(max[1])} ${u.temperature}` : '–', max ? fmtT(max[0]) : '')
    + item(t('common.low'), min ? `${num(min[1])} ${u.temperature}` : '–', min ? fmtT(min[0]) : '')
    + item(t('common.precipitation'), `${num(rain)} ${u.rain}`)
    + item(t('common.strongest_gust'), gust ? `${num(gust[1], 0)} ${u.speed}` : '–', gust ? fmtT(gust[0]) : '');
}

async function show() {
  const period = PERIODS[location.hash.slice(1)] ? location.hash.slice(1) : 'heute';
  document.querySelectorAll('#tabs a').forEach((a) => a.setAttribute('aria-selected', String(a.dataset.period === period)));
  const cfg = PERIODS[period];
  try {
    if (!units) units = (await load('current.json')).units;
    const data = await load(cfg.file);
    $('#updated').textContent = `${cfg.label} · ${t('common.as_of', { time: dateTime(data.generated) })}`;
    $('#summary').innerHTML = summary(period, data);
    const charts = cfg.charts.filter((c) => !c.optional || hasData(c, data));
    $('#charts').replaceChildren(...charts.map((c) => Object.assign(document.createElement('wx-chart'), { id: `chart-${c.id}` })));
    [...$('#charts').children].forEach((el, i) => el.update({ ...charts[i], height: 220, expandable: true }, data, units));
    document.body.dataset.period = period;
    // show visible charts together with the page instead of afterwards (wait at most 300 ms)
    await Promise.race([Promise.all([...$('#charts').children].map((el) => el.ready)), new Promise((r) => setTimeout(r, 300))]);
    loaded();
  } catch (err) {
    showError($('#updated'), err);
  }
}

// --- Full screen: chart large in a dialog (button at the top right of every chart) ---
const dialog = chartDialog($('#chart-dialog'));
const fullHeight = () => Math.round(Math.min(720, Math.max(240, innerHeight - (innerWidth < 600 ? 150 : 190))));

document.addEventListener('chart-expand', (e) => {
  const { cfg, data, units: u, button } = e.detail;
  $('#chart-dialog-title').textContent = cfg.title;
  $('#chart-dialog-sub').textContent = $('#updated').textContent.split(' · ')[0];
  const chart = document.createElement('wx-chart');
  chart.id = `chart-full-${cfg.id}`;
  $('#chart-dialog-body').replaceChildren(chart);
  dialog.open(button);
  chart.update({ ...cfg, expandable: false, height: fullHeight() }, data, u);
});
// Device rotated / window resized: adjust the height (debounced; ignore small changes such as the
// address bar showing/hiding, otherwise the chart would be redrawn all the time)
let resizeTimer;
addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    const chart = $('#chart-dialog-body wx-chart');
    const h = fullHeight();
    if (dialog.el.open && chart?.last && Math.abs(h - chart.last.cfg.height) > 60) {
      chart.update({ ...chart.last.cfg, height: h }, chart.last.data, chart.last.units);
    }
  }, 200);
});
dialog.el.addEventListener('close', () => $('#chart-dialog-body').replaceChildren());

addEventListener('hashchange', show);
show();
