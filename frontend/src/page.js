// Shared entry of every page: styles, service worker (PWA), optional analytics with consent.
import './styles/tokens.css';
import './styles/glass.css';
import './styles/layout.css';
import './styles/components.css';
import './styles/pages.css';
import site from './core/site.js';
import { initAnalytics } from './core/consent.js';
import { load } from './core/api.js';
import { t } from './core/i18n.js';

export { site };

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}));
}

initAnalytics(site.features.analytics);

// Sky (day/night/rain …) on sub pages, too, matching the current conditions
if (!document.querySelector('wx-hero')) {
  Promise.all([load('current.json'), import('./core/sky.js')])
    .then(([c, { skyFor, setSky }]) => setSky(skyFor(c).sky))
    .catch(() => {});
}

// Make tables that scroll sideways reachable by keyboard (WCAG "scrollable-region-focusable").
// Only if they actually overflow – otherwise it would be a needless tab stop.
const scrollRO = new ResizeObserver((entries) => {
  for (const { target: el } of entries) {
    if (el.scrollWidth > el.clientWidth + 1) {
      el.tabIndex = 0;
      el.setAttribute('role', 'region');
      if (!el.hasAttribute('aria-label')) {
        const label = el.closest('section, article')?.querySelector('h2')?.textContent?.trim()
          || el.querySelector('th')?.textContent?.trim() || t('common.table');
        el.setAttribute('aria-label', t('common.scrollable', { label }));
      }
    } else if (el.getAttribute('role') === 'region') {
      el.removeAttribute('tabindex');
      el.removeAttribute('role');
    }
  }
});
const watchWraps = (root) => root.querySelectorAll?.('.table-wrap').forEach((el) => scrollRO.observe(el));
watchWraps(document);
new MutationObserver((records) => {
  for (const r of records) for (const n of r.addedNodes) if (n.nodeType === 1) {
    if (n.matches('.table-wrap')) scrollRO.observe(n);
    watchWraps(n);
  }
}).observe(document.body, { childList: true, subtree: true });

// Pages with body.is-loading only show their content after the first data (no visible
// layout shifts). Safety net in case the data never arrives:
setTimeout(() => document.body.classList.remove('is-loading'), 1500);

/** Call after the first render: shows the content and sets body[data-loaded] (for tests). */
export function loaded() {
  document.body.classList.remove('is-loading');
  document.body.dataset.loaded = 'true';
}

/** Shows an error notice in an element. */
export function showError(el, err) {
  console.error(err);
  loaded();
  el.innerHTML = `<span class="badge badge--warn">${t('common.unavailable')}</span>`;
}
