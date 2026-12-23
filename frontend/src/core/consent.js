// Optional Matomo visitor statistics (features.analytics.matomo): without consent cookieless,
// with consent (banner) with cookies. Uses Matomo's standard consent cookie names.
import { t } from './i18n.js';

const CONSENT = 'mtm_cookie_consent';
const DECLINED = 'mtm_consent_declined=true';

function setCookie(value, days, domain) {
  const expires = new Date(Date.now() + days * 864e5).toUTCString();
  document.cookie = `${value}; expires=${expires}; path=/;${domain ? ` domain=${domain};` : ''} SameSite=Lax; Secure`;
}

export function initAnalytics(cfg) {
  const m = cfg?.matomo;
  if (!m?.url || location.hostname === 'localhost' || navigator.webdriver) return;
  // Prerendered (speculation rules) but not opened yet → only count once it is shown
  if (document.prerendering) {
    document.addEventListener('prerenderingchange', () => initAnalytics(cfg), { once: true });
    return;
  }

  const paq = (window._paq = window._paq || []);
  if (m.cookie_domain) {
    paq.push(['setDomains', [`*${m.cookie_domain}`]]);
    paq.push(['setCookieDomain', m.cookie_domain]);
  }
  paq.push(['setSecureCookie', true], ['setCookieSameSite', 'Lax'], ['setCookiePath', '/']);
  if (m.require_consent) paq.push(['requireCookieConsent']);
  paq.push(['trackPageView'], ['enableLinkTracking'], ['setTrackerUrl', `${m.url}matomo.php`], ['setSiteId', m.site_id]);
  const s = Object.assign(document.createElement('script'), { async: true, src: `${m.url}matomo.js` });
  document.head.append(s);

  if (!m.require_consent) return;
  const decided = document.cookie.includes(CONSENT) || document.cookie.includes(DECLINED);
  if (decided) return;

  const banner = document.createElement('aside');
  banner.className = 'consent glass glass--strong';
  banner.setAttribute('aria-label', t('consent.label'));
  const privacy = m.privacy_url ?? './datenschutz.html';
  banner.innerHTML = `<p>${t('consent.text')} <a href="${privacy}">${t('consent.privacy')}</a></p>
    <div class="consent__actions"><button type="button" data-a="no">${t('consent.no')}</button>
    <button type="button" data-a="yes" class="primary">${t('consent.yes')}</button></div>`;
  banner.addEventListener('click', (e) => {
    const a = e.target.dataset?.a;
    if (!a) return;
    if (a === 'yes') {
      paq.push(['rememberCookieConsentGiven', 395], ['setCookieConsentGiven']);
      setCookie(`${CONSENT}=true`, 365, m.cookie_domain);
    } else {
      paq.push(['forgetCookieConsentGiven']);
      setCookie(DECLINED, 30, m.cookie_domain);
    }
    banner.remove();
  });
  document.body.append(banner);
}
