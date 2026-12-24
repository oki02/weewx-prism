# Configuration

Everything about your station is set in `weewx.conf`, in the report section `[StdReport] [[Prism]]`.
The installer adds it with example values. After a change, restart weewx; the website is updated on the
next report run (only changed files are written, so uploads stay small).

```ini
[StdReport]
    [[Prism]]
        skin = prism
        HTML_ROOT = public_html/prism
        lang = en
        enable = true
        [[[Extras]]]          # the station – used by the data files and the website
            …
        [[[Site]]]            # the website
            …
```

| Option in `[[Prism]]` | Meaning |
|---|---|
| `HTML_ROOT` | where data and website are written (relative to `WEEWX_ROOT`) |
| `lang` | `en` or `de`: texts in `now.md`, `llms.txt` and the definitions in `stats.json` |

Every option of `skins/prism/skin.conf` can be overridden here, as usual in weewx. Expensive templates
(year, month, statistics, NOAA) have a `stale_age` in skin.conf, so a report run stays well below a second.
Units come from `[StdReport] [[Defaults]] [[[Units]]]`.

## `[[[Extras]]]` – the station

| Option | Example | Notes |
|---|---|---|
| `station_name` | `My Weather Station` | page titles, footer, data files |
| `station_url` | `https://weather.example.com/prism` | public URL of `HTML_ROOT`, without a trailing slash – canonical links, sitemap, and the URL path of the website (`/prism/`) |
| `hardware` | `Davis Vantage Pro2` | footer, "More" page, `llms.txt` |
| `data_since` | `2024-01-01` | first day of your records (statistics, archive, redirects) |
| `update_interval_min` | `5` | how often weewx runs the reports (archive interval) – polling interval of the website and its "data outdated" warning |
| `smart_home_api` | `/JSON/current.json` | optional: an additional, stable JSON API of your own – linked on the "More" page and in `llms.txt` |

## `[[[Site]]]` – the website

All options are optional.

| Option | Default | Notes |
|---|---|---|
| `language` | `en-GB` (`de-DE` with `lang = de`) | website language **and** number/date format: `en-GB`, `en-US`, `de-AT`, `de-DE` … |
| `ui_language` | from `language` | force the UI language (`en`, `de`) independently of the number format |
| `timezone` | system time zone | IANA name, e.g. `Europe/London` – all times are shown in this zone |
| `place` | `[Station] location` | place name in headings and titles |
| `region`, `country` | – | SEO (schema.org `Place`, `geo.*` meta tags), e.g. `Bavaria`, `DE` |
| `latitude`, `longitude`, `altitude_m` | from `[Station]` | only for SEO; override if the public position should be rounded |
| `short_name` | `station_name` | name on the home screen (installed web app) |
| `software` | `WeeWX 5` | footer |
| `description` | generated | meta description of the home page (search results, at least 40 characters) |
| `about` | generated | paragraph "About the station" (home page and "More") |
| `about_measurements` | – | second paragraph on the home page |
| `theme_color` | `#1b6fb3` | browser/OS theme colour (address bar, web app) |
| `archive` | `true` | archive page with monthly/yearly values and NOAA reports |
| `almanac` | `true` | sun & moon page |
| `legacy_redirects` | `false` | redirect pages for the URLs of the Seasons/Standard skins (`week.html`, `month-YYYY-MM.html` …) – when Prism replaces an existing site |
| `imprint`, `privacy` | – | HTML snippets (from `<h2>` on) for an imprint and a privacy page, path relative to `WEEWX_ROOT`, e.g. `prism/imprint.html`. Leave out → no page. Some countries require an imprint for any website |
| `footer_links` | all | which links the footer shows, and in which order – see [below](#footer_links--links-in-the-footer) |
| `data_license` | – | license of your data in the schema.org `Dataset`, e.g. `https://creativecommons.org/licenses/by/4.0/` |
| `noindex` | `false` | `true`: keep search engines out (test or beta copies) |
| `enable` | `true` | `false`: only the data is generated (if you build and host the website yourself) |
| `config_file` | – | advanced: the whole website configuration as a JSON file (structure of `site.config.json`, see below), path relative to `WEEWX_ROOT` – the other options of `[[[Site]]]` are then ignored |

### `[[[[webcam]]]]`

```ini
        [[[Site]]]
            [[[[webcam]]]]
                enabled = true
                live_image = img/cam/latest.jpg      # inside HTML_ROOT, or a full URL
                live_widths = 720, 1080, 1440         # smaller versions, see below
                refresh_s = 60
                timelapse_url = https://cdn.example.com/timelapse/{DD}{MM}{YYYY}.mp4
                timelapse_since = 2024-02-05
```

`enabled = false` (default) removes the webcam page, its navigation entry and the image on the home page.
`live_widths`: smaller versions `latest-720.jpg` … made by `scripts/cam-variants.sh` after each new image;
leave it empty if you do not create them. The capture time shown comes from the image's `Last-Modified`
header. `timelapse_url` is optional (one video per day, placeholders `{DD}`, `{MM}`, `{YYYY}`).

### `[[[[matomo]]]]` – optional statistics

```ini
            [[[[matomo]]]]
                url = https://analytics.example.com/
                site_id = 1
                cookie_domain = .example.com
                require_consent = true
                privacy_url = ./datenschutz.html
```

Without `url` and `site_id` nothing is tracked and no banner is shown. With `require_consent` visitors are
counted without cookies until they accept cookies in a banner.

### `[[[[links]]]]` – extra links in the footer

```ini
            [[[[links]]]]
                Blitzortung = https://map.blitzortung.org/
```

### `footer_links` – links in the footer

Selection and order of the footer links, directly in `[[[Site]]]` (before the first `[[[[…]]]]` section):

```ini
        [[[Site]]]
            footer_links = imprint, privacy, links
```

| Name | Link |
|---|---|
| `archive`, `almanac` | archive, sun & moon |
| `imprint`, `privacy` | imprint, privacy page |
| `api` | your JSON API (`smart_home_api`) |
| `llms` | `llms.txt` |
| `links` | all your own links from `[[[[links]]]]` |

Without the option all of them are shown, in this order; an empty value (`footer_links = ""`) shows none.
Links to pages that are switched off are left out. The option only affects the footer: the pages still exist and
stay linked on the "More" page. An unknown name is reported in the weewx log and the website is not updated.
If your country requires an imprint, keep it in the list – it usually has to be reachable from every page.

### `[[[[texts]]]]` – replace texts of the website

Every UI text can be replaced, using the keys of `frontend/src/i18n/en.json` as sections:

```ini
            [[[[texts]]]]
                [[[[[home]]]]]
                    h1 = Weather in {{station.place}}
                [[[[[sky]]]]]
                    overcast = Grey
```

`{{station.place}}` and other `{{…}}` placeholders insert values from the configuration.

## SEO (automatic)

Every page gets a unique `<title>` and description (from the UI texts), canonical URL, Open Graph,
`geo.*` meta tags and JSON-LD (`WebSite`, `Place`, `WebPage`, `BreadcrumbList`; on the home and statistics
page a `Dataset`). Prism also writes `sitemap.xml`, `robots.txt` and `manifest.webmanifest`. All text is
in the HTML (readable without JavaScript); current values for crawlers are in `v2/now.md`.

Some static hosts (e.g. Cloudflare R2) do not serve `…/folder/` as `…/folder/index.html`. In a sub
folder the links therefore point to `index.html` explicitly.

## Building the website yourself

Only needed for changes to the design or code, or to host the website somewhere else than the data.
The configuration is then a folder with `site.config.json` and the legal texts: copy `site/` (English
example) or `examples/de/` (German example). A folder `sites/` inside the repo is ignored by git.

```sh
npm ci
SITE_DIR=sites/my-station npm run dev                 # preview with example data
SITE_DIR=sites/my-station BASE_PATH=/prism/ npm run build   # → dist/, copy it into HTML_ROOT
```

Set `[[[Site]]] enable = false` in weewx.conf, so weewx does not overwrite your build. Copy, never sync
with delete – the folder also holds the weewx data (`scripts/deploy.sh` does it right).

| Variable | Default | Meaning |
|---|---|---|
| `SITE_DIR` | `site` | folder with `site.config.json` |
| `BASE_PATH` | `/` | URL path of the website, e.g. `/prism/` (absolute paths for prerendering) |
| `DATA_ROOT` | `./` | URL path of the weewx output (`v2/`, `archive/`, `llms.txt`), e.g. `/` if the data is at the domain root |
| `NOINDEX` | – | `1`: every page gets `noindex` and robots.txt blocks crawlers |

`site.config.json` has the same options as `weewx.conf`, grouped as JSON:

| Section | Options (→ meaning as in the tables above) |
|---|---|
| `station` | `name`, `short_name`, `place`, `region`, `country`, `latitude`, `longitude`, `altitude_m`, `hardware`, `software`, `data_since`, `update_interval_min`, `url`, `language`, `ui_language`, `timezone`, `data_license` |
| `texts` | `description`, `about`, `about_measurements` |
| `theme` | `color` |
| `features` | `archive`, `almanac`, `legacy_redirects`, `smart_home_api`, `webcam` { `enabled`, `live_image`, `live_widths` [list], `refresh_s`, `timelapse_url`, `timelapse_since` }, `analytics.matomo` { `url`, `site_id`, `cookie_domain`, `require_consent`, `privacy_url` } |
| `links` | `[{ "label": "Blitzortung", "url": "https://map.blitzortung.org/" }]` |
| `footer_links` | list of names, e.g. `["imprint", "privacy", "links"]` |
| `legal` | `imprint`, `privacy`: paths relative to the site folder |
| `seo` | `noindex` |
| `i18n` | replaced texts, e.g. `{ "home": { "h1": "Weather in {{station.place}}" } }` |
