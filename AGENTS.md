# AGENTS.md – rules for development (for people and AI coding agents)

**Prism** – a weewx skin (`skins/prism/`, report `[[Prism]]`) that renders the data (JSON) and a static
website (`frontend/`, prebuilt into `skins/prism/www`) that loads the data via fetch. The station's settings
go into the prebuilt pages via `bin/user/prism_site.py` (weewx generator, also used by the Node build). Architecture: `docs/ARCHITECTURE.md`. Data format: `docs/DATA-SCHEMA.md`.
Configuration: `docs/CONFIGURATION.md`.

## Commands
- `npm test` – everything: neutral website → render weewx in Docker (data + website) → check schemas → fixtures →
  build for a site folder → Playwright (mobile + desktop)
- `npm run test:de` – the same against the German example site (`examples/de`)
- `npm run weewx` – only render the skin with fixed test data to `test/output/`
- `npm run dev` – website with fixtures (`frontend/fixtures/`) on http://localhost:5173/
- `npm run build:www` – neutral website → `skins/prism/www`; `npm run build` – plus filled in for `SITE_DIR` → `dist/`
- `./scripts/package-release.sh` – `release/weewx-prism.zip` (what `weectl extension install` gets; built by the
  release workflow on a tag `v*`)
- python3 is needed (the dev server and the build call `bin/user/prism_site.py`)
- Docker must be running (e.g. `colima start`); the extension weewx-climate-extremes must be next to the repo

## Hard rules
1. **Nothing station-specific in the repo.** Names, places, URLs, credentials, analytics IDs, legal texts
   belong in weewx.conf (`[[Prism]]` → `[[[Extras]]]`, `[[[Site]]]`) or a site folder (`SITE_DIR`) – never in
   code, templates or tests. `site/` and
   `examples/de/` contain example data only.
2. `/v2/*.json`: only **add** fields, never rename/remove. On a breaking change raise `schema_version`
   and update the schema in `docs/schema/` + `docs/DATA-SCHEMA.md` at the same time.
3. Numbers in `/v2/` are real JSON numbers, missing values `null`, times Unix seconds.
4. weewx never builds markup. Presentation (HTML structure, CSS, JS) belongs in the frontend; weewx only fills
   placeholders of the prebuilt pages with configuration values (`bin/user/prism_site.py`).
5. Frontend: vanilla JS + web components, no framework. `fetch` only in `src/core/api.js`,
   formatting only via `src/core/format.js` (station locale and time zone), configuration in `src/core/config.js`.
6. **Every visible text goes through i18n**: `frontend/src/i18n/en.json` + `de.json` (HTML: `{{t.key}}`,
   JS: `t('key')`), skin texts in `skins/prism/lang/*.conf` (`$gettext('key')`). Tests use `t()` too
   (`test/e2e/site.js`), so they pass in every language.
7. Glass effect only via the class `.glass` (`src/styles/glass.css`), colours only via tokens (`tokens.css`).
8. Every new display gets a `data-testid` and a Playwright test in `test/e2e/`.
9. New weewx fields: first create test data in `test/weewx/seed.py`, then template, schema, test.
10. `install.py` installs everything under `skins/prism/` (incl. `www/`) and `bin/user/prism_site.py`; a new file
    outside these must be added there (checked by `installer.spec.js`). Versions: `install.py`, `skin.conf`,
    `prism_site.py` and `package.json` together (the release workflow checks the tag).

## Extension
- Heat statistics and last rain: separate repo `oki02/weewx-climate-extremes` (locally next to this repo,
  `../weewx-climate-extremes`). Make changes there and check them with its `tests/run.sh`; this repo only
  mounts the file for `npm run weewx` (docker-compose, `CLIMATE_EXTREMES`).
- "Now" is always `timespan.stop` (report time), never `time.time()`/`date.today()`.

## Cheetah pitfalls
- `##` at the start of a line is a Cheetah comment → write Markdown headings as `\##`.
- Always output JSON values via the helpers `$n(...)`, `$t(...)`, `$s(...)` (`v2/helpers.inc`).
- Time series via `$span(...).obs.series(...).json()` (weewx ≥ 4.5), not with a loop.
- `#def` from included files does not work in Cheetah – use lambdas with `#set global` (`v2/series.inc`).
- Values with commas in `lang/*.conf` must be quoted (ConfigObj would make a list); use single quotes
  around values that contain double quotes.

## Pages
- Pages: `frontend/*.html` with placeholders (`{{t.home.h1}}`, `{{station.place}}`, `<!-- @head -->`,
  `<!-- @nav -->`, `<!-- @footer -->`, `<!-- @if features.x -->…<!-- @endif -->`), logic in
  `frontend/src/pages/<page>.js`, shared entry `src/page.js`. The placeholders are filled only by
  `bin/user/prism_site.py` (never duplicate that logic in JS); the JS reads the configuration at runtime
  from `<script id="prism-site">` (`src/core/site.js`). All paths relative (`./`) – the site works in any folder.
- New page: add it to `PAGES` in `bin/user/prism_site.py` → navigation, sitemap, enabled by a feature.
- New setting in weewx.conf: map it in `site_from_weewx()` (prism_site.py), document it in `docs/CONFIGURATION.md`,
  set it in `test/weewx/configure.py` and check it in `weewx-site.spec.js`.
- `prism_site.py` uses only the standard library and must import without weewx (CLI for Node and the tests).
- SEO matters: every page needs a unique `<title>` (15–62 characters, also with long place names and in
  German), a description (≥ 40), exactly one `<h1>`, static text without JS. Test: `unterseiten.spec.js` › SEO.
- CLS: data pages start with `body.is-loading` (content invisible until `loaded()`), the home page draws
  hero/tiles as placeholders; CLS test in unterseiten.spec.js. In the dev server CLS is always high because
  CSS is loaded via JS – only measure in the build.
- Page changes: sky via localStorage (`setSky`, inline script in head), `@view-transition`, the service worker
  serves data < 30 s from the cache, speculation rules (prerender, moderate; patterns absolute with the base
  path – Chrome ignores relative ones). Matomo only counts prerendered pages on `prerenderingchange`.
  Holding back the first paint with a `blocking=render` module with await does NOT work.
- Contrast (WCAG AA ≥ 4.5:1): colours only in `tokens.css`; `node scripts/contrast.mjs` computes every text
  colour on every glass stack over the whole sky gradient (axe/Lighthouse only see `--sky-1`). Glass is tinted
  dark, active states use `--glass-active`. New text colour/surface → add it to `STACKS`. Tests:
  `barrierefreiheit.spec.js` (tokens + axe on all pages × sky themes).
- Performance: `backdrop-filter` only on `.glass--strong` (nav/hero/banner); charts reserve their height
  (ApexCharts: height + 15 px), otherwise the page flickers/jumps while scrolling (test in startseite.spec.js).
- Charts: definitions in `src/core/charts.js`; time series templates use `v2/series.inc`.
- Expensive templates (year/month/NOAA) have `stale_age` in skin.conf – keep a report run with real data < 1 s.
- Deploy: `scripts/deploy.sh` (rclone **copy** / rsync without delete, never sync – the folder also holds the weewx data).
