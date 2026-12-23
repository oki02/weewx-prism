// Formatting (numbers, times, directions) – the same everywhere, in the station's locale and time zone.
import { LOCALE, TIME_ZONE } from './config.js';
import { t } from './i18n.js';

const numFmt = new Map();

/** Number with fixed decimals, null/undefined → "–". */
export function num(value, digits = 1) {
  if (value === null || value === undefined || Number.isNaN(value)) return '–';
  if (!numFmt.has(digits)) {
    numFmt.set(digits, new Intl.NumberFormat(LOCALE, { minimumFractionDigits: digits, maximumFractionDigits: digits }));
  }
  return numFmt.get(digits).format(value);
}

/** Signed number for trends: "+1.2" / "−0.4" / "±0". */
export function signed(value, digits = 1) {
  if (value === null || value === undefined) return '–';
  const rounded = Number(value.toFixed(digits));
  if (rounded === 0) return '±0';
  return (rounded > 0 ? '+' : '−') + num(Math.abs(rounded), digits);
}

const timeFmt = new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit', timeZone: TIME_ZONE });
const dateTimeFmt = new Intl.DateTimeFormat(LOCALE, {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: TIME_ZONE,
});

/** Unix seconds → "14:05" */
export const time = (unix) => (unix ? timeFmt.format(unix * 1000) : '–');
/** Unix seconds → "15.07.2026, 14:05" (depending on the locale) */
export const dateTime = (unix) => (unix ? dateTimeFmt.format(unix * 1000) : '–');

const COMPASS = t('format.compass');

/** Degrees → compass point (16 points, in the UI language). */
export function compass(deg) {
  if (deg === null || deg === undefined) return '–';
  return COMPASS[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
}

/** UV index → exposure category (WHO). */
export function uvLevel(uv) {
  if (uv === null || uv === undefined) return '';
  const [low, moderate, high, veryHigh, extreme] = t('format.uv');
  if (uv < 3) return low;
  if (uv < 6) return moderate;
  if (uv < 8) return high;
  if (uv < 11) return veryHigh;
  return extreme;
}

const dateFmt = new Intl.DateTimeFormat(LOCALE, { day: '2-digit', month: '2-digit', timeZone: TIME_ZONE });
const dateLongFmt = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', year: 'numeric', timeZone: TIME_ZONE });
const weekdayFmt = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: TIME_ZONE });
const monthFmt = new Intl.DateTimeFormat(LOCALE, { month: 'long', timeZone: 'UTC' });

/** Unix seconds → "15.07." */
export const date = (unix) => (unix ? dateFmt.format(unix * 1000) : '–');
/** Unix seconds → "15 July 2026" */
export const dateLong = (unix) => (unix ? dateLongFmt.format(unix * 1000) : '–');
/** ISO date "2026-07-15" → "15 July 2026" */
export const isoLong = (iso) => (iso ? dateLongFmt.format(new Date(`${iso}T12:00:00Z`)) : '–');
/** ISO date → "Wed, 15/07" */
export const isoWeekday = (iso) => weekdayFmt.format(new Date(`${iso}T12:00:00Z`));
/** Month number (1–12) → "July" (de-AT: "Jänner", locale-dependent) */
export const monthName = (m) => monthFmt.format(new Date(Date.UTC(2000, m - 1, 1)));
/** Seconds → "15 h 42 min" */
export function duration(s) {
  if (s === null || s === undefined) return '–';
  const h = Math.floor(s / 3600);
  const m = Math.round((s % 3600) / 60);
  return `${h} h ${String(m).padStart(2, '0')} min`;
}
/** HTML escaping for texts from data/configuration */
export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/** Seconds → "3 days", "5 hours", "12 minutes" (for "… ago") */
export function since(s) {
  if (s === null || s === undefined || s < 0) return '–';
  const unit = (n, key) => `${n} ${t(`format.${key}`)[n === 1 ? 0 : 1]}`;
  const d = Math.floor(s / 86400);
  if (d >= 1) return unit(d, 'day');
  const h = Math.floor(s / 3600);
  if (h >= 1) return unit(h, 'hour');
  return unit(Math.max(1, Math.round(s / 60)), 'minute');
}
