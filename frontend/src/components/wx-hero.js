// <wx-hero> – big temperature display at the top of the home page.
import { chartButton } from '../core/icons.js';
import { num, time, esc } from '../core/format.js';
import { skyFor } from '../core/sky.js';
import { PLACE } from '../core/config.js';
import { t } from '../core/i18n.js';

const riseSet = (rise, set) => `<dd><span class="visually-hidden">${t('hero.rise')} </span>↑ ${time(rise)}</dd>`
  + `<dd class="t"><span class="visually-hidden">${t('hero.set')} </span>↓ ${time(set)}</dd>`;

class WxHero extends HTMLElement {
  /** @param {object} c current.json */
  update(c) {
    const cur = c.current;
    const today = c.today.outTemp;
    const u = esc(c.units.temperature);
    const { text } = skyFor(c);
    this.innerHTML = `
      <p class="hero__place">${esc(PLACE)}</p>
      ${chartButton('temp', t('hero.temperature'))}
      <p class="hero__temp" data-testid="outTemp">${num(cur.outTemp, 1)}<span class="hero__unit">${u}</span></p>
      <p class="hero__cond">${text} · ${t('hero.feels')} <span data-testid="appTemp">${num(cur.appTemp, 1)}</span>${u}</p>
      <dl class="hero__range">
        <div><dt>${t('hero.low')}</dt><dd class="lo" data-testid="min">${num(today.min, 1)}${u}</dd><dd class="t">${time(today.min_time)}</dd></div>
        <div><dt>${t('hero.high')}</dt><dd class="hi" data-testid="max">${num(today.max, 1)}${u}</dd><dd class="t">${time(today.max_time)}</dd></div>
        <div data-testid="sun"><dt>${t('hero.sun')}</dt>${riseSet(c.almanac.sunrise, c.almanac.sunset)}</div>
        ${moon(c.almanac)}
      </dl>`;
  }
}
/** Moonrise/moonset; missing without pyephem. */
function moon(a) {
  if (!a.moonrise && !a.moonset) return '';
  const pct = a.moon_fullness != null
    ? ` <span class="hero__pct" data-testid="moon-pct" title="${t('hero.lit', { pct: a.moon_fullness })}">${a.moon_fullness} %</span>` : '';
  return `<div data-testid="moon"><dt>${t('hero.moon')}${pct}</dt>${riseSet(a.moonrise, a.moonset)}</div>`;
}

customElements.define('wx-hero', WxHero);
