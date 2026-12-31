"""Prism website: fills the prebuilt pages with the configuration of the station.

The release contains the website already built (skins/prism/www): pages with placeholders, the
JavaScript/CSS bundles, fonts, icons and the UI texts (www/i18n/*.json). This module is the only
place where the station's configuration goes into the pages – used in three ways:

1. by weewx, as a report generator (skin.conf: user.prism_site.SiteGenerator). The configuration
   comes from weewx.conf [StdReport] [[Prism]] ([[[Extras]]] and [[[Site]]]). Pages are rendered
   into HTML_ROOT next to the data; unchanged files are not written again.
2. by the Node build and the dev server (vite.config.js) with a site.config.json:
       python3 bin/user/prism_site.py build --www skins/prism/www --site site/site.config.json --out dist
       python3 bin/user/prism_site.py page  --site … --i18n frontend/src/i18n --page index.html < in > out
3. by the tests:  python3 bin/user/prism_site.py site --site … --i18n …   (prints the loaded site)

Placeholders in the pages:
    {{t.home.h1}}          UI text in the site's language (www/i18n/<lang>.json, trusted HTML)
    {{station.name}}       value from the configuration (HTML-escaped)
    <!-- @head -->         shared <head> tags (icons, manifest, JSON-LD, configuration for the JavaScript)
    <!-- @nav -->, <!-- @footer -->
    <!-- @include legal.imprint -->              HTML file named in the configuration
    <!-- @dl info.glossary -->                   [term, text] list from the UI texts → <dt>/<dd>
    <!-- @if features.webcam.enabled --> … <!-- @endif -->   kept if the value is truthy (`!path` negates)

Needs only the Python standard library (plus weewx for the generator).
"""
import copy
import hashlib
import html as _html
import json
import os
import re
import shutil
import sys
import time
from datetime import date
from urllib.parse import urlparse

VERSION = '0.1.0'

# ---------------------------------------------------------------------------------------------
# Configuration and UI texts
# ---------------------------------------------------------------------------------------------


def get(obj, path):
    for k in path.split('.'):
        if not isinstance(obj, dict):
            return None
        obj = obj.get(k)
    return obj


def merge(base, over):
    """Deep merge of dicts (lists and strings are replaced, not merged)."""
    if not isinstance(over, dict):
        return base if over is None else over
    out = dict(base or {})
    for k, v in over.items():
        out[k] = merge(out[k], v) if isinstance(v, dict) and isinstance(out.get(k), dict) else v
    return out


def ui_language(site):
    s = site.get('station', {})
    return str(s.get('ui_language') or s.get('language') or 'en')[:2].lower()


def _js_str(v):
    """Like String(v) in JavaScript for the values that occur in the configuration."""
    if v is None:
        return ''
    if isinstance(v, bool):
        return 'true' if v else 'false'
    if isinstance(v, float) and v.is_integer():
        return str(int(v))
    if isinstance(v, list):
        return ','.join(_js_str(x) for x in v)
    return str(v)


def fill(text, site, vars=None):
    """Inserts {{path}} (configuration) and {name} (runtime value) placeholders into a text."""
    vars = vars or {}
    text = re.sub(r'\{\{([\w.]+)\}\}', lambda m: _js_str(get(site, m.group(1))), str(text))
    return re.sub(r'\{(\w+)\}', lambda m: _js_str(vars[m.group(1)]) if m.group(1) in vars else m.group(0), text)


def make_t(site):
    def t(key, vars=None):
        v = get(site['i18n'], key)
        if v is None:
            return key
        return fill(v, site, vars) if isinstance(v, str) else v
    return t


def read_json(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def load_site(cfg, i18n_dir):
    """Completes a configuration (site.config.json structure): UI texts, defaults, computed values."""
    site = copy.deepcopy(cfg)
    for key in ('station', 'texts', 'features'):
        site.setdefault(key, {})
    site['lang'] = ui_language(site)
    lang_file = os.path.join(i18n_dir, '%s.json' % site['lang'])
    texts = merge(read_json(os.path.join(i18n_dir, 'en.json')), read_json(lang_file) if os.path.exists(lang_file) else {})
    site['i18n'] = merge(texts, site.get('i18n') or {})
    t = make_t(site)
    st = site['station']
    n = st.get('update_interval_min')
    n = 5 if n is None else n
    st['update_text'] = t('common.every_minute') if n == 1 else t('common.every_n_minutes', {'n': n})
    if not site['texts'].get('description'):
        site['texts']['description'] = t('seo.default_description')
    if not site['texts'].get('about'):
        site['texts']['about'] = t('seo.default_about')
    cam = site['features'].get('webcam')
    if cam:
        # srcset of the live image for the HTML (no cache buster, so the browser loads it while parsing)
        cam['srcset'] = '' if not cam.get('enabled') else ', '.join(
            ['%s %sw' % (re.sub(r'(\.\w+)$', r'-%s\1' % w, cam['live_image']), w) for w in cam.get('live_widths') or []]
            + ['%s 1920w' % cam['live_image']])
    return site


# ---------------------------------------------------------------------------------------------
# Pages
# ---------------------------------------------------------------------------------------------

PAGES = [
    {'file': 'index.html', 'label': 'nav.home', 'nav': True, 'icon': '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'},
    {'file': 'verlauf.html', 'label': 'nav.history', 'nav': True, 'icon': '<path d="M3 20h18M5 16l4-6 4 3 6-8"/>'},
    {'file': 'statistik.html', 'label': 'nav.stats', 'nav': True, 'icon': '<path d="M6 20V10M12 20V4M18 20v-7"/>'},
    {'file': 'webcam.html', 'label': 'nav.webcam', 'nav': True, 'feature': 'features.webcam.enabled', 'icon': '<rect x="3" y="6" width="18" height="13" rx="3"/><circle cx="12" cy="12.5" r="3.5"/><path d="M8 6l1.5-2h5L16 6"/>'},
    {'file': 'info.html', 'label': 'nav.more', 'nav': True, 'icon': '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>'},
    {'file': 'archiv.html', 'label': 'nav.archive', 'feature': 'features.archive'},
    {'file': 'astronomie.html', 'label': 'nav.almanac', 'feature': 'features.almanac'},
    {'file': 'impressum.html', 'label': 'nav.imprint', 'feature': 'legal.imprint'},
    {'file': 'datenschutz.html', 'label': 'nav.privacy', 'feature': 'legal.privacy'},
    {'file': 'widget.html', 'label': 'nav.widget', 'standalone': True},
]
PAGE_FILES = [p['file'] for p in PAGES]


def enabled_pages(site):
    return [p for p in PAGES if not p.get('feature') or get(site, p['feature'])]


def esc(s):
    return _html.escape(_js_str(s), quote=False).replace('"', '&quot;')


def home_file(base):
    """Link to the home page. Some static hosts (e.g. Cloudflare R2) only serve index.html for the domain
    root, not for folders – in a sub folder the links therefore point to index.html."""
    return '' if base == '/' else 'index.html'


def _json(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(',', ':'))


_SECRET_KEY = re.compile(r'password|passwd|token|secret|credential|apikey|api_key|private_key', re.I)


def _redact(obj):
    """The `site` command prints the configuration for the build – keys that look like credentials stay out of it."""
    if isinstance(obj, dict):
        return {k: ('[redacted]' if _SECRET_KEY.search(k) else _redact(v)) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_redact(v) for v in obj]
    return obj


def _script_json(obj):
    """JSON inside a <script> element: no "</script>" or "<!--" possible."""
    return _json(obj).replace('<', '\\u003c')


def head(site, current, page_html, opts):
    s = site['station']
    t = make_t(site)
    base, data_root = opts['base'], opts['data_root']
    page = next((p for p in PAGES if p['file'] == current), None)
    url = '%s/%s' % (s.get('url', ''), '' if current == 'index.html' else current)
    m = re.search(r'<title>([^<]*)</title>', page_html)
    title = m.group(1) if m else esc(s.get('name'))
    m = re.search(r'<meta name="description" content="([^"]*)"', page_html)
    desc = m.group(1) if m else esc(site['texts'].get('description'))
    site_url = s.get('url', '')
    graph = [
        {'@type': 'WebSite', '@id': site_url + '/#website', 'name': s.get('name'), 'url': site_url + '/', 'inLanguage': s.get('language')},
        {'@type': 'Place', '@id': site_url + '/#place', 'name': s.get('name'),
         'address': {'@type': 'PostalAddress', 'addressLocality': s.get('place'), 'addressRegion': s.get('region'), 'addressCountry': s.get('country')},
         'geo': {'@type': 'GeoCoordinates', 'latitude': s.get('latitude'), 'longitude': s.get('longitude'), 'elevation': s.get('altitude_m')}},
        {'@type': 'WebPage', '@id': url, 'url': url, 'name': _html.unescape(title), 'description': _html.unescape(desc),
         'inLanguage': s.get('language'), 'isPartOf': {'@id': site_url + '/#website'}, 'about': {'@id': site_url + '/#place'}},
    ]
    if current in ('index.html', 'statistik.html'):
        ds = {'@type': 'Dataset', 'name': t('seo.dataset', {'name': s.get('name')}), 'description': site['texts'].get('description'),
              'temporalCoverage': '%s/..' % s.get('data_since'), 'isAccessibleForFree': True}
        if s.get('data_license'):
            ds['license'] = s['data_license']
        ds.update({'creator': {'@type': 'Organization', 'name': s.get('name'), 'url': site_url + '/'},
                   'spatialCoverage': {'@id': site_url + '/#place'}, 'variableMeasured': t('seo.variables'),
                   'distribution': [{'@type': 'DataDownload', 'encodingFormat': 'application/json', 'contentUrl': site_url + '/v2/current.json'},
                                    {'@type': 'DataDownload', 'encodingFormat': 'application/json', 'contentUrl': site_url + '/v2/stats.json'}]})
        graph.append(ds)
    if current != 'index.html' and page:
        graph.append({'@type': 'BreadcrumbList', 'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': t('nav.home'), 'item': site_url + '/'},
            {'@type': 'ListItem', 'position': 2, 'name': t('nav.info' if page['label'] == 'nav.more' else page['label']), 'item': url}]})
    noindex = (page or {}).get('standalone') or opts['noindex']
    # Configuration for the JavaScript (src/core/site.js) – without the legal texts
    public = {k: v for k, v in site.items() if k not in ('legal', '$comment')}
    public.update({'base': base, 'data_root': data_root})
    # Prerender navigation targets as soon as the pointer/finger is on the link (Chrome/Edge). Patterns must be
    # absolute (Chrome ignores relative ones); not: widget, the webcam zoom link, images/JSON
    rules = {'prerender': [{'source': 'document', 'eagerness': 'moderate', 'where': {'and': [
        {'href_matches': base + '*'}, {'not': {'href_matches': base + 'widget.html'}},
        {'not': {'selector_matches': '[data-cam-zoom]'}}, {'not': {'href_matches': base + '*.(jpg|png|json|txt|md|xml)'}}]}}]}
    lang = s.get('language') or 'en'
    return '\n  '.join([
        '<meta name="robots" content="noindex">' if noindex else '<link rel="canonical" href="%s">' % esc(url),
        '<meta name="theme-color" content="%s">' % esc((site.get('theme') or {}).get('color') or '#1b6fb3'),
        # Apply the sky of the previous page before the first paint → no colour flash when switching pages
        "<script>try{var s=localStorage.getItem('wx-sky-fix')||localStorage.getItem('wx-sky');if(/^(day|night|dusk|dark)$/.test(s))document.documentElement.dataset.sky=s}catch(e){}</script>",
        '<script type="speculationrules">%s</script>' % _json(rules),
        # Without JavaScript nothing stays hidden (body.is-loading, see pages.css)
        '<noscript><style>.is-loading main > *, .is-loading .footer { visibility: visible !important; }</style></noscript>',
        '<meta property="og:type" content="website">',
        '<meta property="og:site_name" content="%s">' % esc(s.get('name')),
        '<meta property="og:locale" content="%s">' % esc(lang.replace('-', '_')),
        '<meta property="og:title" content="%s">' % title,
        '<meta property="og:description" content="%s">' % desc,
        '<meta property="og:url" content="%s">' % esc(url),
        '<meta property="og:image" content="%s">' % esc(site_url + '/img/icon-512.png'),
        '<meta name="twitter:card" content="summary">',
        '<meta name="geo.region" content="%s">' % esc(s.get('country')),
        '<meta name="geo.placename" content="%s">' % esc(s.get('place')),
        '<meta name="geo.position" content="%s;%s">' % (_js_str(s.get('latitude')), _js_str(s.get('longitude'))),
        '<link rel="preload" href="./fonts/Rubik-Regular.woff2" as="font" type="font/woff2" crossorigin>',
        '<link rel="icon" href="./img/favicon.ico">',
        '<link rel="apple-touch-icon" href="./img/apple-touch-icon.png">',
        '<link rel="manifest" href="./manifest.webmanifest">',
        '<link rel="alternate" type="text/markdown" href="%sv2/now.md" title="%s">' % (data_root, esc(t('seo.alt_text'))),
        '<link rel="alternate" type="application/json" href="%sv2/current.json" title="%s">' % (data_root, esc(t('seo.alt_json'))),
        '<script type="application/ld+json">%s</script>' % _script_json({'@context': 'https://schema.org', '@graph': graph}),
        '<script type="application/json" id="prism-site">%s</script>' % _script_json(public),
    ])


def nav(site, current, base):
    t = make_t(site)
    cur_page = next((p for p in PAGES if p['file'] == current), {})
    items = []
    for p in enabled_pages(site):
        if not p.get('nav'):
            continue
        cur = p['file'] == current or (p['file'] == 'info.html' and not cur_page.get('nav'))
        items.append('<a href="./%s"%s><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">%s</svg><span>%s</span></a>'
                     % (home_file(base) if p['file'] == 'index.html' else p['file'], ' aria-current="page"' if cur else '', p['icon'], esc(t(p['label']))))
    return '<nav class="nav glass glass--strong" aria-label="%s">%s</nav>' % (esc(t('nav.label')), ''.join(items))


# Names for the option footer_links, in the default order
FOOTER_LINKS = ('archive', 'almanac', 'imprint', 'privacy', 'api', 'llms', 'links')
FOOTER_PAGES = {'archiv.html': 'archive', 'astronomie.html': 'almanac', 'impressum.html': 'imprint', 'datenschutz.html': 'privacy'}


def footer(site, data_root):
    t = make_t(site)
    s = site['station']
    # Name → links; what is switched off (no page, no API) is missing here
    groups = {FOOTER_PAGES[p['file']]: ['<a href="./%s">%s</a>' % (p['file'], esc(t(p['label'])))]
              for p in enabled_pages(site) if p['file'] in FOOTER_PAGES}
    if site['features'].get('smart_home_api'):
        groups['api'] = ['<a href="./info.html#smart-home-api">%s</a>' % esc(t('footer.json_api'))]
    groups['llms'] = ['<a href="%sllms.txt">llms.txt</a>' % data_root]
    groups['links'] = ['<a href="%s" rel="noopener">%s</a>' % (esc(link['url']), esc(link['label'])) for link in site.get('links') or []]
    names = site.get('footer_links')
    names = FOOTER_LINKS if names is None else names
    unknown = [n for n in names if n not in FOOTER_LINKS]
    if unknown:
        raise ValueError('footer_links: unknown name %s (possible: %s)' % (', '.join(map(str, unknown)), ', '.join(FOOTER_LINKS)))
    links = [link for n in names for link in groups.get(n, [])]
    parts = [esc(x) for x in (s.get('name'), s.get('hardware'), s.get('software')) if x]
    return '<footer class="footer">\n    <p>%s</p>\n    <p class="footer__links">%s</p>\n  </footer>' % (
        ' · '.join(parts + [esc(t('footer.design'))]),
        ' · '.join(links))


def conditionals(page_html, site):
    """Keeps <!-- @if path --> … <!-- @endif --> blocks whose configuration value is truthy (`!path` negates)."""
    return re.sub(r'<!-- @if (!?)([\w.]+) -->([\s\S]*?)<!-- @endif -->',
                  lambda m: m.group(3) if bool(get(site, m.group(2))) != bool(m.group(1)) else '', page_html)


def render_page(page_html, site, current, opts):
    """Fills all placeholders of a page. opts: base (URL path of the site, e.g. "/"), data_root (where
    v2/ and llms.txt are, e.g. "./"), noindex (bool), include_dir (folder of the legal texts)."""
    base, data_root = opts['base'], opts['data_root']

    def text(m):
        v = get(site['i18n'], m.group(1))
        if not isinstance(v, str):
            raise ValueError('%s: missing UI text "%s"' % (current, m.group(1)))
        return v

    def include(m):
        with open(os.path.join(opts['include_dir'], get(site, m.group(1))), encoding='utf-8') as f:
            return f.read()

    out = conditionals(page_html, site)
    out = out.replace('<html lang="en"', '<html lang="%s"' % esc(site['station'].get('language') or 'en'), 1)
    out = out.replace('<!-- @nav -->', nav(site, current, base)).replace('<!-- @footer -->', footer(site, data_root))
    out = re.sub(r'<!-- @include ([\w.]+) -->', include, out)
    out = re.sub(r'<!-- @dl ([\w.]+) -->', lambda m: '\n        '.join(
        '<dt>%s</dt><dd>%s</dd>' % (dt, dd) for dt, dd in get(site['i18n'], m.group(1)) or []), out)
    # UI texts first (trusted HTML, may contain {{station.*}}), then the configuration values (escaped)
    out = re.sub(r'\{\{t\.([\w.]+)\}\}', text, out)
    out = re.sub(r'\{\{([\w.]+)\}\}', lambda m: esc(get(site, m.group(1))), out)
    out = out.replace('<!-- @head -->', head(site, current, out, opts))
    # Links to the weewx data (/v2/…, /llms.txt) point into the data folder
    return re.sub(r'(href|src)="/(v2/|llms\.txt)', lambda m: '%s="%s%s' % (m.group(1), data_root, m.group(2)), out)


# ---------------------------------------------------------------------------------------------
# Extra files: manifest, sitemap, robots.txt, redirects of the old weewx skins
# ---------------------------------------------------------------------------------------------

def legacy_redirects(site, today=None):
    """URLs of the weewx Seasons/Standard skins → Prism pages (only with features.legacy_redirects)."""
    if not site['features'].get('legacy_redirects'):
        return {}
    today = today or date.today()
    redirects = {
        'week.html': 'verlauf.html#woche', 'month.html': 'verlauf.html#monat', 'year.html': 'verlauf.html#jahr',
        'yesterday.html': 'verlauf.html#gestern', 'statistics.html': 'statistik.html', 'archive.html': 'archiv.html',
        'almanac.html': 'astronomie.html', 'information.html': 'info.html', 'webcam_archive.html': 'webcam.html',
    }
    y0, m0 = [int(x) for x in str(site['station']['data_since']).split('-')[:2]]
    for y in range(y0, today.year + 1):
        redirects['year-%d.html' % y] = 'archiv.html#%d' % y
        for m in range(m0 if y == y0 else 1, (today.month if y == today.year else 12) + 1):
            redirects['month-%d-%02d.html' % (y, m)] = 'archiv.html#%d-%02d' % (y, m)
    return redirects


def redirect_html(site, target):
    t = make_t(site)
    return ('<!doctype html><html lang="%s"><head><meta charset="utf-8">\n'
            '<title>%s</title><link rel="canonical" href="./%s">\n'
            '<meta http-equiv="refresh" content="0; url=./%s"><script>location.replace(\'./%s\')</script></head>\n'
            '<body><p>%s <a href="./%s">%s</a></p></body></html>\n') % (
        esc(site['station'].get('language') or 'en'), esc(t('seo.redirect_title')), target.split('#')[0],
        target, target, esc(t('seo.redirect_text')), target, esc(t('seo.redirect_link')))


def manifest_json(site, base):
    """Web app manifest (PWA). Relative paths, so it works in a sub folder and at the root."""
    s = site['station']
    color = (site.get('theme') or {}).get('color') or '#1b6fb3'
    icons = [{'src': 'img/icon-%s.png' % n, 'sizes': '%sx%s' % (n.split('-')[0], n.split('-')[0]), 'type': 'image/png',
              'purpose': 'maskable' if 'maskable' in n else 'any'} for n in ('192', '192-maskable', '512', '512-maskable')]
    return json.dumps({'name': s.get('name'), 'short_name': s.get('short_name') or s.get('name'), 'lang': s.get('language'),
                       'start_url': './' + home_file(base), 'scope': './', 'display': 'standalone',
                       'theme_color': color, 'background_color': color, 'icons': icons}, ensure_ascii=False, indent=2)


def site_files(site, opts, today=None):
    """All files of the website: {name: text} (pages are rendered from www/)."""
    files = {'manifest.webmanifest': manifest_json(site, opts['base'])}
    url = site['station'].get('url', '')
    pages = [p for p in enabled_pages(site) if not p.get('standalone')]
    files['sitemap.xml'] = ('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n%s\n</urlset>\n'
                            % '\n'.join('  <url><loc>%s/%s</loc></url>' % (url, '' if p['file'] == 'index.html' else p['file']) for p in pages))
    files['robots.txt'] = ('User-agent: *\nDisallow: /\n' if opts['noindex']
                           else 'User-agent: *\nAllow: /\nSitemap: %s/sitemap.xml\n' % url)
    for src, target in legacy_redirects(site, today).items():
        files[src] = redirect_html(site, target)
    for p in enabled_pages(site):
        with open(os.path.join(opts['www'], p['file']), encoding='utf-8') as f:
            files[p['file']] = render_page(f.read(), site, p['file'], opts)
    return files


def static_files(www):
    """Files of the prebuilt website that are copied as they are (bundles, fonts, icons, service worker)."""
    out = []
    for root, dirs, names in os.walk(www):
        rel = os.path.relpath(root, www)
        dirs[:] = [d for d in dirs if not (rel == '.' and d == 'i18n')]
        for n in names:
            path = os.path.normpath(os.path.join(rel, n))
            if path not in PAGE_FILES and not n.startswith('.'):
                out.append(path)
    return sorted(out)


def write_if_changed(path, data):
    """Writes a file only if its content changes (keeps uploads small). Returns True if written."""
    if isinstance(data, str):
        data = data.encode('utf-8')
    try:
        with open(path, 'rb') as f:
            if f.read() == data:
                return False
    except OSError:
        pass
    os.makedirs(os.path.dirname(path) or '.', exist_ok=True)
    tmp = path + '.tmp'
    with open(tmp, 'wb') as f:
        f.write(data)
    os.replace(tmp, path)
    return True


def build(site, opts, out_dir, today=None):
    """Writes the complete website to out_dir. Returns the number of files written."""
    n = 0
    for name, text in site_files(site, opts, today).items():
        n += write_if_changed(os.path.join(out_dir, name), text)
    keep = set()
    for rel in static_files(opts['www']):
        keep.add(rel)
        with open(os.path.join(opts['www'], rel), 'rb') as f:
            n += write_if_changed(os.path.join(out_dir, rel), f.read())
    # Bundles of older versions (hashed names) are removed – assets/ belongs to the website only
    assets = os.path.join(out_dir, 'assets')
    if os.path.isdir(assets):
        for name in os.listdir(assets):
            if os.path.join('assets', name) not in keep:
                os.remove(os.path.join(assets, name))
    return n


# ---------------------------------------------------------------------------------------------
# weewx: configuration from weewx.conf and the report generator
# ---------------------------------------------------------------------------------------------

def _bool(v, default=False):
    if v is None or v == '':
        return default
    return v if isinstance(v, bool) else str(v).strip().lower() in ('1', 'true', 'yes', 'on')


def _num(v):
    if v is None or v == '':
        return None
    f = float(v)
    return int(f) if f.is_integer() else f


def _list(v):
    if v is None or v == '':
        return []
    return list(v) if isinstance(v, (list, tuple)) else [x.strip() for x in str(v).split(',') if x.strip()]


def _plain(section):
    """ConfigObj section → plain dict (nested)."""
    return {k: _plain(v) if isinstance(v, dict) else v for k, v in section.items()}


def local_timezone():
    """IANA name of the system time zone (e.g. Europe/Vienna), or UTC."""
    if os.environ.get('TZ', '').count('/'):
        return os.environ['TZ'].lstrip(':')
    try:
        with open('/etc/timezone', encoding='utf-8') as f:
            name = f.read().strip()
            if name:
                return name
    except OSError:
        pass
    try:
        target = os.path.realpath('/etc/localtime')
        if 'zoneinfo/' in target:
            return target.split('zoneinfo/', 1)[1]
    except OSError:
        pass
    return 'UTC'


def site_from_weewx(report, station=None, weewx_root='.', weewx_version='5'):
    """Builds the site configuration from a weewx report section ([[Prism]], merged with skin.conf).

    station: dict with latitude, longitude, altitude_m, location from weewx's station information.
    Returns (site, include_dir).
    """
    extras = report.get('Extras', {})
    cfg = report.get('Site', {})
    station = station or {}
    if cfg.get('config_file'):
        # Advanced: the whole configuration as JSON (the same as site.config.json of the Node build)
        path = os.path.join(weewx_root, cfg['config_file'])
        return read_json(path), os.path.dirname(path)
    lang = str(report.get('lang') or 'en')[:2]
    st = {
        'name': extras.get('station_name') or 'Weather Station',
        'short_name': cfg.get('short_name') or None,
        'place': cfg.get('place') or station.get('location') or '',
        'region': cfg.get('region') or None,
        'country': cfg.get('country') or None,
        'latitude': _num(cfg.get('latitude')) if cfg.get('latitude') else station.get('latitude'),
        'longitude': _num(cfg.get('longitude')) if cfg.get('longitude') else station.get('longitude'),
        'altitude_m': _num(cfg.get('altitude_m')) if cfg.get('altitude_m') else station.get('altitude_m'),
        'hardware': extras.get('hardware') if extras.get('hardware') not in (None, '', 'unknown') else None,
        'software': cfg.get('software') or 'WeeWX %s' % str(weewx_version).split('.')[0],
        'data_since': extras.get('data_since') or '2024-01-01',
        'update_interval_min': _num(extras.get('update_interval_min')) or 5,
        'url': str(extras.get('station_url') or '').rstrip('/'),
        'language': cfg.get('language') or ('de-DE' if lang == 'de' else 'en-GB'),
        'ui_language': cfg.get('ui_language') or None,
        'timezone': cfg.get('timezone') or local_timezone(),
        'data_license': cfg.get('data_license') or None,
    }
    site = {
        'station': {k: v for k, v in st.items() if v is not None},
        'texts': {k: cfg.get(k) for k in ('description', 'about', 'about_measurements') if cfg.get(k)},
        'theme': {'color': cfg.get('theme_color') or '#1b6fb3'},
        'features': {
            'archive': _bool(cfg.get('archive'), True),
            'almanac': _bool(cfg.get('almanac'), True),
            'legacy_redirects': _bool(cfg.get('legacy_redirects')),
        },
        'seo': {'noindex': _bool(cfg.get('noindex'))},
        'links': [{'label': k, 'url': v} for k, v in (cfg.get('links') or {}).items()],
        'legal': {k: cfg.get(k) for k in ('imprint', 'privacy') if cfg.get(k)},
    }
    if cfg.get('footer_links') is not None:
        site['footer_links'] = _list(cfg['footer_links'])  # empty → no links
    if extras.get('smart_home_api'):
        site['features']['smart_home_api'] = extras['smart_home_api']
    cam = cfg.get('webcam') or {}
    if _bool(cam.get('enabled')):
        site['features']['webcam'] = {
            'enabled': True,
            'live_image': cam.get('live_image') or 'img/cam/latest.jpg',
            'live_widths': [int(w) for w in _list(cam.get('live_widths'))],
            'refresh_s': _num(cam.get('refresh_s')) or 60,
            'timelapse_url': cam.get('timelapse_url') or '',
            'timelapse_since': cam.get('timelapse_since') or '',
        }
    mt = cfg.get('matomo') or {}
    if mt.get('url') and mt.get('site_id'):
        site['features']['analytics'] = {'matomo': {
            'url': mt['url'], 'site_id': str(mt['site_id']), 'require_consent': _bool(mt.get('require_consent'), True),
            **{k: mt[k] for k in ('cookie_domain', 'privacy_url') if mt.get(k)}}}
    if cfg.get('texts'):
        site['i18n'] = _plain(cfg['texts'])
    return site, weewx_root


try:
    import weewx
    import weewx.reportengine

    import logging
    log = logging.getLogger(__name__)

    class SiteGenerator(weewx.reportengine.ReportGenerator):
        """Renders the prebuilt website (skin folder www/) into HTML_ROOT, next to the data.

        Runs on every report cycle but only writes when something changed (configuration, a new
        Prism version, a new month for the redirects) – usually it costs a fraction of a millisecond.
        """

        def run(self):
            report = self.skin_dict
            cfg = report.get('Site', {})
            if not _bool(cfg.get('enable'), True):
                return
            root = self.config_dict.get('WEEWX_ROOT', '.')
            www = os.path.join(root, report['SKIN_ROOT'], report['skin'], 'www')
            if not os.path.exists(os.path.join(www, 'index.html')):
                if self.first_run:
                    log.info('No prebuilt website in %s – only the data is generated. Install Prism from a '
                             'release (weewx-prism.zip) or build the website yourself (see README).', www)
                return
            start = time.time()
            stn = self.stn_info
            station = {'location': getattr(stn, 'location', ''), 'latitude': round(getattr(stn, 'latitude_f', 0), 4),
                       'longitude': round(getattr(stn, 'longitude_f', 0), 4)}
            try:
                alt = stn.altitude_vt
                station['altitude_m'] = round(alt[0] * (0.3048 if alt[1] == 'foot' else 1))
            except (AttributeError, TypeError, IndexError):
                pass
            cfg_site, include_dir = site_from_weewx(report, station, root, getattr(weewx, '__version__', '5'))
            site = load_site(cfg_site, os.path.join(www, 'i18n'))
            path = urlparse(site['station'].get('url') or '').path.rstrip('/')
            opts = {'base': path + '/', 'data_root': './', 'www': www, 'include_dir': include_dir,
                    'noindex': _bool(get(site, 'seo.noindex'))}
            out = os.path.join(root, report['HTML_ROOT'])
            today = date.fromtimestamp(self.gen_ts) if self.gen_ts else date.today()
            # Skip the work if nothing changed since the last run
            stamp = hashlib.sha1(_json([site, opts, today.strftime('%Y-%m'), VERSION,
                                        sorted((n, os.path.getmtime(os.path.join(www, n))) for n in os.listdir(www))]).encode()).hexdigest()
            stamp_file = os.path.join(out, '.prism-site')
            try:
                with open(stamp_file, encoding='utf-8') as f:
                    if f.read() == stamp and os.path.exists(os.path.join(out, 'index.html')):
                        return
            except OSError:
                pass
            try:
                n = build(site, opts, out, today)
            except (OSError, ValueError, KeyError) as e:
                log.error('Website not generated: %s', e)
                return
            write_if_changed(stamp_file, stamp)
            log.info('Generated %d website files in %.2f seconds', n, time.time() - start)

except ImportError:
    pass  # used without weewx (Node build, tests)


# ---------------------------------------------------------------------------------------------
# Command line (Node build, dev server, tests)
# ---------------------------------------------------------------------------------------------

def _main(argv):
    import argparse
    p = argparse.ArgumentParser(description='Prism website renderer')
    p.add_argument('command', choices=['build', 'page', 'site'])
    p.add_argument('--site', required=True, help='site.config.json')
    p.add_argument('--www', help='prebuilt website (folder with the pages and i18n/)')
    p.add_argument('--i18n', help='folder with the UI texts (default: <www>/i18n)')
    p.add_argument('--out', help='output folder (build)')
    p.add_argument('--page', help='page file name (page)')
    p.add_argument('--base', default='/', help='URL path of the website, e.g. /weather/')
    p.add_argument('--data-root', default='./', help='where v2/ and llms.txt are, e.g. ./ or /')
    p.add_argument('--noindex', action='store_true')
    a = p.parse_args(argv)
    i18n = a.i18n or os.path.join(a.www or '.', 'i18n')
    site = load_site(read_json(a.site), i18n)
    opts = {'base': a.base, 'data_root': a.data_root, 'www': a.www, 'include_dir': os.path.dirname(os.path.abspath(a.site)),
            'noindex': a.noindex or _bool(os.environ.get('NOINDEX')) or _bool(get(site, 'seo.noindex'))}
    if a.command == 'site':
        print(_json(_redact(site)))
    elif a.command == 'page' and a.page == 'manifest.webmanifest':
        sys.stdout.write(manifest_json(site, a.base))
    elif a.command == 'page':
        sys.stdout.write(render_page(sys.stdin.read(), site, a.page, opts))
    else:
        n = build(site, opts, a.out)
        print('%d files written to %s' % (n, a.out))


if __name__ == '__main__':
    _main(sys.argv[1:])
