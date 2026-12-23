// Central frontend configuration (values that used to live in skin.conf [[Appearance]] / [[Charts]]).
import site from './site.js';
import { t } from './i18n.js';

/** Folder that contains the weewx data v2/, archive/ (NOAA) and llms.txt – usually the site's own folder ("./"). */
export const DATA_ROOT = site.data_root || './';
/** Base URL of the data rendered by weewx. */
export const DATA_BASE = `${DATA_ROOT}v2/`;

/** How often weewx uploads new data (s), from the configuration → station.update_interval_min. */
export const UPDATE_INTERVAL_S = (site.station.update_interval_min ?? 5) * 60;

/** From this age (s) the data counts as outdated → "Data outdated" badge (5 missed uploads, at least 10 min). */
export const STALE_AFTER_S = Math.max(600, 5 * UPDATE_INTERVAL_S);

/** Place name in the big display. */
export const PLACE = site.station.place;

export const LOCALE = site.station.language;
export const TIME_ZONE = site.station.timezone;

/**
 * Order and content of the value tiles on the home page.
 * key: field in current.json → current; digits: decimals; trend: field in trend;
 * optional: only shown when there is data today; charts: chart ids (core/charts.js) for the history dialog.
 * Every tile shows min/max with time.
 */
export const TILES = [
  { key: 'outHumidity', unit: 'humidity', digits: 0, trend: 'outHumidity', charts: 'hum' },
  { key: 'barometer', unit: 'pressure', digits: 1, trend: 'barometer', charts: 'baro' },
  { key: 'windSpeed', unit: 'speed', digits: 0, kind: 'wind', charts: 'wind,dir' },
  { key: 'rain', unit: 'rain', digits: 1, kind: 'rain', charts: 'rain' },
  { key: 'dewpoint', unit: 'temperature', digits: 1, charts: 'temp' },
  { key: 'windchill', unit: 'temperature', digits: 1, charts: 'feel' },
  { key: 'heatindex', unit: 'temperature', digits: 1, charts: 'feel' },
  { key: 'UV', unit: 'uv', digits: 1, kind: 'uv', charts: 'uv' },
  { key: 'radiation', unit: 'radiation', digits: 0, charts: 'rad' },
  { key: 'cloudbase', unit: 'altitude', digits: 0, optional: true, charts: 'cloud' },
  { key: 'ET', unit: 'et', digits: 2, kind: 'et', optional: true, charts: 'et' },
].map((tile) => ({ ...tile, label: t(`tiles.${tile.key}`) }));
