// Chart definitions. Keys = series in the /v2/ time series JSON files.
import { compass } from './format.js';
import { t } from './i18n.js';

const C = { feel: '#ff9f6a', chill: '#9fc4ff', heat: '#ff8a6a', dir: '#8ff0b4', cloud: '#e6eef8', et: '#b8f0a0', temp: '#ffcf8a', dew: '#a9dcff', hum: '#8fd3ff', baro: '#d9c2ff', wind: '#8ff0b4', gust: '#ffffff',
  rain: '#7cc4ff', rad: '#ffe08a', uv: '#ff9fb2', min: '#a9dcff', max: '#ffb38a' };
const s = (key, name, color) => ({ key, name: t(`charts.s_${name}`), color });

/** Short periods (today, yesterday, week, month): averages per interval. */
export const SHORT_CHARTS = [
  { id: 'temp', title: t('charts.temp'), type: 'area', unit: 'temperature', digits: 1,
    series: [s('outTemp', 'temp', C.temp), s('appTemp', 'feel', C.feel), s('dewpoint', 'dew', C.dew)] },
  { id: 'feel', title: t('charts.feel'), type: 'line', unit: 'temperature', digits: 1, optional: true,
    series: [s('windchill', 'windchill', C.chill), s('heatindex', 'heatindex', C.heat)] },
  { id: 'hum', title: t('charts.hum'), type: 'area', unit: 'humidity', digits: 0,
    series: [s('outHumidity', 'hum', C.hum)] },
  { id: 'baro', title: t('charts.baro'), type: 'line', unit: 'pressure', digits: 1,
    series: [s('barometer', 'baro', C.baro)] },
  { id: 'wind', title: t('charts.wind'), type: 'area', unit: 'speed', digits: 0, min: 0,
    series: [s('windSpeed', 'wind', C.wind), s('windGust', 'gusts', C.gust)] },
  { id: 'dir', title: t('charts.dir'), type: 'scatter', unit: 'direction', digits: 0, min: 0, max: 360, yTicks: 4,
    yLabels: (v) => compass(v), tip: (v) => `${compass(v)} (${Math.round(v)}°)`,
    series: [s('windDir', 'dir', C.dir)] },
  { id: 'rain', title: t('charts.rain'), type: 'bar', unit: 'rain', digits: 1, min: 0,
    series: [s('rain', 'rain', C.rain)] },
  { id: 'rad', title: t('charts.rad'), type: 'area', unit: 'radiation', digits: 0, min: 0,
    series: [s('radiation', 'rad', C.rad)] },
  { id: 'uv', title: t('charts.uv'), type: 'area', unit: 'uv', digits: 1, min: 0,
    series: [s('UV', 'uv', C.uv)] },
  { id: 'cloud', title: t('charts.cloud'), type: 'area', unit: 'altitude', digits: 0, min: 0, optional: true,
    series: [s('cloudbase', 'cloud', C.cloud)] },
  { id: 'et', title: t('charts.et'), type: 'bar', unit: 'et', digits: 2, min: 0, optional: true,
    series: [s('ET', 'et', C.et)] },
];

/** Year: daily values (min/max/mean). */
export const DAILY_CHARTS = [
  { id: 'temp', title: t('charts.daily_temp'), type: 'line', unit: 'temperature', digits: 1,
    series: [s('outTemp_max', 'max', C.max), s('outTemp', 'mean', C.temp), s('outTemp_min', 'min', C.min)] },
  { id: 'rain', title: t('charts.rain_daily'), type: 'bar', unit: 'rain', digits: 1, min: 0,
    series: [s('rain', 'rain', C.rain)] },
  { id: 'hum', title: t('charts.daily_hum'), type: 'line', unit: 'humidity', digits: 0,
    series: [s('outHumidity', 'hum', C.hum)] },
  { id: 'baro', title: t('charts.daily_baro'), type: 'line', unit: 'pressure', digits: 1,
    series: [s('barometer', 'baro', C.baro)] },
  { id: 'wind', title: t('charts.daily_wind'), type: 'line', unit: 'speed', digits: 0, min: 0,
    series: [s('windSpeed', 'wind', C.wind), s('windGust', 'gust', C.gust)] },
  { id: 'rad', title: t('charts.daily_rad'), type: 'line', unit: 'radiation', digits: 0, min: 0,
    series: [s('radiation', 'rad', C.rad)] },
];

/** Home page: 24 h charts for the history dialog of the tiles. */
export const HOME_CHARTS = SHORT_CHARTS.map((c) => (c.id === 'rain' ? { ...c, title: t('charts.rain_hourly') } : c));
