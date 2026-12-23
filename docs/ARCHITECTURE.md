# Architecture

```
release (GitHub Action on a tag v*):  vite build → skins/prism/www (neutral pages with placeholders, bundles, i18n)
                                       → weewx-prism.zip = install.py + skins/prism + bin/user/prism_site.py

weewx (your station), report [[Prism]]
 ├─ CheetahGenerator ── every run        ─►  v2/current.json, v2/now.md
 │                      every 15 min     ─►  v2/day.json, week, stats, archive of the current month/year
 │                      less often       ─►  yesterday, month, year, almanac, llms.txt, NOAA  (stale_age)
 └─ SiteGenerator (user.prism_site) ─────►  index.html, verlauf.html, …, assets/, manifest, sitemap
       fills www/ with weewx.conf [[[Extras]]]/[[[Site]]]; writes only when something changed
                                                ▼
                               HTML_ROOT, served as static files
```

- **Data and design are separate.** weewx renders small data files (milliseconds instead of complete HTML
  pages). The website is built once per release; weewx only inserts the station's values into the
  prebuilt pages (`bin/user/prism_site.py`), never markup of its own.
- **One renderer.** `prism_site.py` is used by weewx, by `npm run build` (for a `site.config.json`), by the
  dev server and by the tests – the placeholder logic exists only there. The JavaScript gets the
  configuration from `<script type="application/json" id="prism-site">` in every page.
- **Relative paths.** Pages, bundles and data links are relative (`./`), so the website works in any
  folder; only the prerender rules need the absolute path (from `station_url`).
- **Local = production:** the dev server serves `/v2/` from `frontend/fixtures/`; the E2E tests run against
  a build for a site folder (`dist/`, data from `test/output/`) and against `test/output/` exactly as weewx
  wrote it (data + website, `weewx-site.spec.js`).
- **Test environment:** `test/weewx/` builds weewx 5 with the simulator station. While building the
  image, `seed.py` writes deterministic data in **US units** (2025-01-01 – 2026-07-15 14:00) with built-in
  scenarios (heat waves, data gap, edge cases of the night window, ongoing heat wave, thunderstorm).
  `weectl report run` takes the last record as "now", so every output is reproducible.
- **Heat statistics and last rain:** separate extension
  [weewx-climate-extremes](https://github.com/oki02/weewx-climate-extremes)
  (`user.climate_extremes.ClimateExtremes`, `user.climate_extremes.LastRain`). It works on the normal
  weewx database connection (no extra tables); its tests run in its own repo.
- **"Now"** is always the report time (`timespan.stop`), never the wall clock – reproducible and
  correct when reports are re-run.

## Frontend

| File | Purpose |
|---|---|
| `bin/user/prism_site.py` | fills the pages: configuration, UI texts, SEO tags, navigation, footer, sitemap, manifest, redirects; weewx generator `SiteGenerator`; command line for Node and the tests |
| `build/site-plugin.js` | Vite plugin: ships the UI texts with the neutral build, calls `prism_site.py` in the dev server |
| `frontend/*.html` | page templates with placeholders (`{{t.…}}`, `{{station.…}}`, `<!-- @head -->`, `<!-- @if … -->`) |
| `src/core/site.js` | the configuration of the station at runtime (from the page) |
| `frontend/src/i18n/*.json` | UI texts per language (`en.json` is the fallback) |
| `src/core/config.js` | tiles, intervals, data path |
| `src/core/api.js` | loading + polling in step with the station's uploads (the only place that calls `fetch`) |
| `src/core/format.js` | numbers, times, compass points in the station's locale and time zone |
| `src/core/charts.js` | chart definitions |
| `src/core/sky.js` | background mood by time of day (day/night/dusk), can be fixed on "More" (plus dark) |
| `src/components/wx-*.js` | web components (light DOM) |
| `src/styles/*.css` | tokens → glass → layout → components → pages |

ApexCharts is only loaded when a chart becomes visible. A service worker caches the app shell and
serves the last data offline.

Page file names and the hash names of the history (`#heute`, `#woche` …) are the same in every language,
so links keep working when the language changes.
