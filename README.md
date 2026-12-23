# Prism – a fast, modern website for your weewx weather station

**Prism** is a weewx extension that gives your station a fast, mobile-first website in a "glass" design –
installed with one command and configured in `weewx.conf`. No Node, no build step, no server-side code.

- **Data:** instead of whole HTML pages the skin renders small JSON, Markdown and text files
  (`v2/current.json`, `v2/day.json`, `v2/stats.json`, NOAA reports …). A report run takes milliseconds,
  and the data is an open API for smart home systems and AI assistants.
- **Website:** comes prebuilt with the extension. weewx fills in your station's name, place, language and
  texts, writes it next to the data, and the browser loads the data from there.

![Prism home page with example data](docs/screenshot.png)

Features: current conditions with trends and daily min/max · 24 h charts per value · history for
today, yesterday, week, month and year · climate statistics (summer, hot, frost, ice days, tropical
nights, heat waves, records) · monthly/yearly archive with NOAA reports · sun & moon · optional webcam
with time-lapse · embeddable widget · offline support (PWA) · SEO and accessibility (WCAG AA) built in ·
**English and German UI** (more languages welcome).

## How it works

```
weewx report run (every archive interval)
  ├─ data:     HTML_ROOT/v2/*.json, v2/now.md, llms.txt, archive/NOAA-*.txt
  └─ website:  HTML_ROOT/index.html, verlauf.html, … , assets/   (only rewritten when something changed)
                                    ▲
                    your web server (or weewx's FTP/rsync upload) serves HTML_ROOT as static files;
                    the browser loads v2/*.json and draws everything
```

## Requirements

- **weewx 5** (weewx ≥ 4.5 should work), with `ephem` (pyephem) installed for moon and twilight times.
- The weewx extension **[weewx-climate-extremes](https://github.com/oki02/weewx-climate-extremes)**
  (heat waves, tropical nights, last rain) – Prism's statistics need it.
- A web server or static hosting for `HTML_ROOT` – the same as for any weewx skin.

## Installation

### 1. Install the extensions

```sh
weectl extension install https://github.com/oki02/weewx-climate-extremes/archive/refs/heads/main.zip
weectl extension install https://github.com/oki02/weewx-prism/releases/latest/download/weewx-prism.zip
```

The Prism package contains the skin, the prebuilt website and the module `bin/user/prism_site.py`, and
adds a report `[[Prism]]` to `weewx.conf`.

### 2. Adapt `weewx.conf`

```ini
[StdReport]
    [[Prism]]
        skin = prism
        HTML_ROOT = public_html/prism     # data and website go here
        lang = en                         # en or de: texts of the data files (now.md, llms.txt, stats.json)
        enable = true
        [[[Extras]]]
            station_name = My Weather Station
            station_url = https://weather.example.com/prism   # public URL of HTML_ROOT
            hardware = Davis Vantage Pro2
            data_since = 2024-01-01       # first day of your records
            update_interval_min = 5       # archive interval in minutes
        [[[Site]]]
            language = en-GB              # website language and number/date format: en-GB, en-US, de-AT, de-DE …
            place = Exampleton            # default: [Station] location
            country = GB
            description = Weather station in Exampleton: current conditions, history and climate statistics.
            about = A private weather station in Exampleton, run since 2024.
            imprint = prism/imprint.html  # optional legal pages (HTML snippets, relative to WEEWX_ROOT)
            [[[[webcam]]]]
                enabled = false
```

Everything else has sensible defaults: coordinates and altitude from `[Station]`, the time zone of the
system, units from `[StdReport] [[Defaults]]`. All options (webcam, Matomo analytics, links, own texts,
redirects for the old Seasons pages …): [docs/CONFIGURATION.md](docs/CONFIGURATION.md).

### 3. Restart weewx

```sh
sudo systemctl restart weewx
```

After the next archive interval the website is at `station_url` (e.g. `public_html/prism/index.html`).
Older periods are rendered once; the first run on a large database can take a while. When you change
`weewx.conf` again, restart weewx – the website is updated on the next report run.

> **Where does it go?** Prism can live next to the standard Seasons skin (in a sub folder, as above) or
> replace it (`HTML_ROOT = public_html`, `station_url` without `/prism`, and disable `[[SeasonsReport]]`).
> All links are relative, so the website works in any folder.

### Optional: webcam

Enable it in `[[[Site]]] [[[[webcam]]]]` and put the latest image at `live_image` (default
`img/cam/latest.jpg` inside `HTML_ROOT`). For faster loading create smaller versions after each new image
with [`scripts/cam-variants.sh`](scripts/cam-variants.sh) (needs ImageMagick). Time-lapse videos are
loaded from `timelapse_url` (placeholders `{DD}`, `{MM}`, `{YYYY}`).

### Building the website yourself (optional)

For changes to the design or code, or to host the website somewhere else than the data: Node.js ≥ 20 and
python3, then `npm ci` and `SITE_DIR=<folder with site.config.json> npm run build` → `dist/`. The same
options as in `weewx.conf`, as JSON: see [site/site.config.json](site/site.config.json) and
[docs/CONFIGURATION.md](docs/CONFIGURATION.md#building-the-website-yourself).

## Data and API

| URL | Content |
|---|---|
| `/v2/current.json` | current values, trends, today's min/max, almanac |
| `/v2/day.json`, `yesterday.json`, `week.json`, `month.json`, `year.json` | time series |
| `/v2/stats.json` | climate days per year, records, heat statistics |
| `/v2/archive/…` | monthly and yearly summaries |
| `/v2/now.md`, `/llms.txt` | plain text for people without JavaScript and AI crawlers |
| `/archive/NOAA-YYYY[-MM].txt` | NOAA climate reports |

Format and rules (real numbers, `null` for missing values, Unix seconds): [docs/DATA-SCHEMA.md](docs/DATA-SCHEMA.md),
JSON schemas in [docs/schema/](docs/schema/).

## Languages

The website language follows `language` in `[[[Site]]]` (`de-…` → German, everything else → English;
force one with `ui_language`). Numbers and dates use the full locale (`en-US` → 12-hour clock). Single
texts can be replaced in `[[[Site]]] [[[[texts]]]]`. The texts of the data files are chosen with
`lang = en|de` in `[[Prism]]`.

To add a language, copy `frontend/src/i18n/en.json` and `skins/prism/lang/en.conf` – pull requests welcome.

## Development

```sh
npm run dev           # website with the fixtures (frontend/fixtures/) on http://localhost:5173/
npm test              # website → weewx in Docker (data + website) → schemas → Playwright (mobile + desktop)
npm run test:de       # the same against the German example site (examples/de)
npm run weewx         # only run weewx with the fixed test data → test/output/ (after npm run build:www)
./scripts/package-release.sh   # release/weewx-prism.zip (built automatically for a tag v*)
node scripts/contrast.mjs   # colour contrast of every text on every surface
```

`npm test` needs Node.js ≥ 20, python3, Docker (Docker Desktop or Colima) and the extension checked out next to this repo
(`../weewx-climate-extremes`, or `CLIMATE_EXTREMES=/path`). Architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
Rules for contributions (also for AI coding agents): [AGENTS.md](AGENTS.md).

## License

[GPL-3.0](LICENSE), like weewx. The font Rubik is licensed under the SIL Open Font License 1.1.
The app icon (`frontend/public/img/`) was generated with ChatGPT; use it freely – or replace it with your own.
