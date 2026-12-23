// Translation helpers without dependencies – used by the build (Node), the frontend and the tests.
//
// Texts live in i18n/<lang>.json. English is the fallback for every missing key; a site can
// override single texts in site.config.json → "i18n": { "home": { "h1": "…" } }.
// Placeholders: {{station.place}} → value from the site configuration, {name} → runtime value.

const get = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);

/** Deep merge of plain objects (arrays and strings are replaced, not merged). */
export function merge(base, over) {
  if (!over || typeof over !== 'object' || Array.isArray(over)) return over ?? base;
  const out = { ...base };
  for (const [k, v] of Object.entries(over)) {
    out[k] = v && typeof v === 'object' && !Array.isArray(v) && base?.[k] && typeof base[k] === 'object' ? merge(base[k], v) : v;
  }
  return out;
}

/** Two-letter UI language from the site configuration ("de-AT" → "de"). */
export const uiLanguage = (site) => String(site.station.ui_language || site.station.language || 'en').slice(0, 2).toLowerCase();

/** Inserts {{site.path}} and {name} placeholders into a text. */
export function fill(text, site, vars = {}) {
  return String(text)
    .replace(/\{\{([\w.]+)\}\}/g, (_, k) => String(get(site, k) ?? ''))
    .replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

/**
 * @param {object} dict merged dictionary
 * @param {object} site site configuration (for {{…}} placeholders)
 * @returns {(key: string, vars?: object) => any} strings are filled, arrays/objects returned as they are
 */
export function makeT(dict, site) {
  return (key, vars) => {
    const v = get(dict, key);
    if (v === undefined) return key;
    return typeof v === 'string' ? fill(v, site, vars) : v;
  };
}
