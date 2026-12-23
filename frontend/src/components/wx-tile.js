// <wx-tile key="…"> – one value tile. Configuration comes from TILES (core/config.js).
import { num, signed, time, compass, uvLevel, since } from '../core/format.js';
import { chartButton } from '../core/icons.js';
import { t } from '../core/i18n.js';

class WxTile extends HTMLElement {
  /**
   * @param {object} cfg entry of TILES
   * @param {object} c current.json
   */
  update(cfg, c) {
    const cur = c.current;
    const unit = c.units[cfg.unit] ?? '';
    const day = c.today[cfg.key];
    const minmax = (r, d = cfg.digits) => (r && (r.min !== null || r.max !== null)
      ? `<span class="lo">↓ ${num(r.min, d)} <small>${time(r.min_time)}</small></span> <span class="hi">↑ ${num(r.max, d)} <small>${time(r.max_time)}</small></span>`
      : '');
    let value = cur[cfg.key];
    let extra = '';
    let sub = '';

    switch (cfg.kind) {
      case 'wind': {
        const dir = cur.windDir;
        extra = dir === null
          ? ''
          : `<svg class="tile__arrow" viewBox="0 0 24 24" aria-label="${t('tiles.wind_from', { dir: compass(dir) })}" role="img"
               style="transform: rotate(${dir + 180}deg)"><path d="M12 2 19 21 12 17 5 21Z" fill="currentColor"/></svg>`;
        const w = c.today.wind;
        sub = `${t('common.from_dir', { dir: compass(dir) })} · ${t('tiles.gust', { v: num(cur.windGust, 0) })}`
          + `<br>${t('tiles.avg_today', { v: `${num(w.avg, 0)} ${unit}` })} · `
          + `${t('tiles.max', { v: num(w.max, 0) })} ${t('common.from_dir', { dir: compass(w.max_dir) })} <small>${time(w.max_time)}</small>`;
        break;
      }
      case 'rain':
        value = c.today.rain.sum;
        sub = t('tiles.rate', { v: `${num(cur.rainRate, 1)} ${c.units.rain_rate}` })
          + (c.today.rainRate.max ? ` · ${t('tiles.max', { v: num(c.today.rainRate.max, 1) })} <small>${time(c.today.rainRate.max_time)}</small>` : '')
          + (c.last_rain ? `<br>${t('tiles.last_rain', { ago: since(c.generated - c.last_rain) })}` : '');
        break;
      case 'uv':
        sub = `${uvLevel(value)} · ${t('tiles.max', { v: num(day?.max, 1) })} <small>${time(day?.max_time)}</small>`;
        break;
      case 'et':
        value = c.today.ET.sum;
        sub = c.today.ET.max ? `${t('tiles.max', { v: `${num(c.today.ET.max, 2)} ${unit}/h` })} <small>${time(c.today.ET.max_time)}</small>` : '';
        break;
      default:
        sub = minmax(day);
    }

    let trend = '';
    if (cfg.trend && c.trend[cfg.trend] === undefined) {
      trend = '<span class="tile__trend tile__trend--flat">–</span>'; // placeholder
    } else if (cfg.trend && c.trend[cfg.trend] !== null) {
      const tr = c.trend[cfg.trend];
      const cls = tr > 0.05 ? 'up' : tr < -0.05 ? 'down' : 'flat';
      const hours = Math.round(c.trend.time_delta_s / 3600);
      trend = `<span class="tile__trend tile__trend--${cls}" title="${t('tiles.trend', { h: hours })}">${signed(tr, cfg.digits)}</span>`;
    }

    this.classList.add('tile', 'glass');
    this.innerHTML = `
      <h3 class="tile__label"><span>${cfg.label}</span>${cfg.charts ? `<span class="tile__tools">${chartButton(cfg.charts, cfg.label)}</span>` : ''}</h3>
      <p class="tile__value" data-testid="tile-${cfg.key}">${extra}${num(value, cfg.digits)}<span class="tile__unit">${unit}</span> ${trend}</p>
      <p class="tile__sub">${sub}</p>`;
  }
}
customElements.define('wx-tile', WxTile);
