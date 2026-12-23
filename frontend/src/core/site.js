// Configuration of the station. bin/user/prism_site.py writes it into every page
// (<script type="application/json" id="prism-site">) – from weewx.conf or a site.config.json.
const el = typeof document !== 'undefined' ? document.getElementById('prism-site') : null;

/** @type {{station: object, texts: object, features: object, i18n: object, lang: string, base: string, data_root: string}} */
const site = el ? JSON.parse(el.textContent) : { station: {}, texts: {}, features: {}, i18n: {}, lang: 'en', base: '/', data_root: '/' };
export default site;
