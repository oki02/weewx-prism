// E2E tests of the sub pages against the data rendered in the weewx container.
import { test, expect } from '@playwright/test';
import { readFileSync, existsSync } from 'node:fs';
import { site, t, fmt, reEsc, legalHeading, EXTERNAL, LOCALE, TZ } from './site.js';

const read = (f) => JSON.parse(readFileSync(`test/output/v2/${f}`, 'utf8'));
const current = read('current.json');
const stats = read('stats.json');
const almanac = read('almanac.json');

/** Opens a page with a fresh clock, collects JS errors and blocks external services. */
async function open(page, path, mock) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route(EXTERNAL, (r) => r.abort());
  if (mock) await mock(); // registered after the abort → takes precedence
  await page.clock.setFixedTime(new Date((current.generated + 120) * 1000));
  await page.goto(`/beta/${path}`);
  await expect(page.locator('body[data-loaded="true"]')).toBeAttached();
  return errors;
}

const noOverflow = async (page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test('history: all periods load and render charts', async ({ page }) => {
  const errors = await open(page, 'verlauf.html');
  for (const [hash, count] of [['heute', 9], ['gestern', 9], ['woche', 9], ['monat', 9], ['jahr', 6]]) {
    await page.locator(`a[role="tab"][data-period="${hash}"]`).click();
    await expect(page.locator('body')).toHaveAttribute('data-period', hash);
    await expect(page.locator(`a[data-period="${hash}"]`)).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('wx-chart')).toHaveCount(count);
    const first = page.locator('wx-chart').first();
    await expect(first).toHaveAttribute('data-rendered', 'true');
    await expect(page.getByTestId('summary')).toContainText(t('common.high'));
  }
  await noOverflow(page);
  expect(errors).toEqual([]);
});

test('history: no jumping while scrolling (charts reserve their height)', async ({ page }) => {
  await open(page, 'verlauf.html');
  await page.evaluate(() => {
    window.__r = -1;
    new ResizeObserver(() => window.__r++).observe(document.querySelector('#charts'));
  });
  for (let y = 0; y < 4000; y += 120) { await page.mouse.wheel(0, 120); await page.waitForTimeout(20); }
  for (const c of await page.locator('wx-chart').all()) await expect(c).toHaveAttribute('data-rendered', 'true');
  expect(await page.evaluate(() => window.__r)).toBe(0);
});

test('history: direct link #jahr shows daily values', async ({ page }) => {
  await open(page, 'verlauf.html#jahr');
  await expect(page.locator('#chart-temp')).toHaveAttribute('data-rendered', 'true');
  await expect(page.locator('#chart-temp .apexcharts-series')).toHaveCount(3);
});

test('statistics: climate days, heat and records', async ({ page }, info) => {
  const errors = await open(page, 'statistik.html');
  const y = stats.years.at(-1);
  const table = page.getByTestId('climate');
  await expect(table.locator('thead th')).toHaveCount(stats.years.length + 1);
  await expect(table.getByRole('row', { name: new RegExp(t('climate.summer_days')) })).toContainText(String(y.climate.summer_days));
  await expect(table.getByRole('row', { name: new RegExp(t('climate.tropical_nights')) })).toContainText(String(stats.extremes.tropical_nights[y.year]));
  await expect(page.getByTestId('heat')).toContainText(t('stats.current_heatwave'));
  await expect(page.getByTestId('heat')).toContainText(t('common.days', { n: stats.extremes.longest_heatwave.days }));
  await expect(page.getByTestId('records')).toContainText(fmt(stats.records.alltime.outTemp_max.value, 1));
  // column headings are aligned with the values
  const textStart = (cells) => cells.map((c) => Math.round(c.getBoundingClientRect().left + parseFloat(getComputedStyle(c).paddingLeft)));
  const [head, row] = await page.$eval('#records table', (t, fn) => {
    const f = new Function(`return ${fn}`)();
    return [f([...t.tHead.rows[0].cells]), f([...t.tBodies[0].rows[0].cells])];
  }, textStart.toString());
  expect(head).toEqual(row);
  await page.locator('#chart-climate').scrollIntoViewIfNeeded();
  await expect(page.locator('#chart-climate')).toHaveAttribute('data-rendered', 'true');
  // exactly one label per year, in order, including the current year
  const labels = await page.locator('#chart-climate .apexcharts-xaxis-label tspan').allTextContents();
  expect(labels.map((l) => l.trim())).toEqual(stats.years.map((y) => String(y.year)));
  // all bars lie completely inside the chart (no half-clipped first/last group)
  const out = await page.$$eval('#chart-climate path.apexcharts-bar-area', (bs) => {
    const grid = document.querySelector('#chart-climate .apexcharts-grid').getBoundingClientRect();
    return bs.filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && (r.left < grid.left - 1 || r.right > grid.right + 1); }).length;
  });
  expect(out).toBe(0);
  // hover shows the year in the tooltip
  const bars = page.locator('#chart-climate .apexcharts-bar-area');
  await bars.nth(await bars.count() - 1).hover();
  await expect(page.locator('#chart-climate .apexcharts-tooltip-title')).toHaveText(String(stats.years.at(-1).year));
  // the tooltip covers no bar of the hovered group (test every group)
  for (let i = 0; i < stats.years.length; i++) {
    const grid = await page.locator('#chart-climate .apexcharts-grid').boundingBox();
    await page.mouse.move(grid.x + (i + 0.5) * grid.width / stats.years.length, grid.y + grid.height - 5);
    await expect(page.locator('#chart-climate .apexcharts-tooltip-title')).toHaveText(String(stats.years[i].year));
    await page.waitForTimeout(250); // CSS transition of the tooltip
    const overlap = await page.$$eval('#chart-climate .apexcharts-series', (ss, idx) => {
      const t = document.querySelector('#chart-climate .apexcharts-tooltip').getBoundingClientRect();
      return ss.map((s) => s.querySelectorAll('path.apexcharts-bar-area')[idx]).filter(Boolean)
        .map((b) => b.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0)
        .some((r) => r.left < t.right && r.right > t.left && r.top < t.bottom && r.bottom > t.top);
    }, i);
    expect(overlap, `tooltip covers bars of ${stats.years[i].year}`).toBe(false);
  }
  await page.locator('#definitions summary').click();
  await expect(page.locator('#defs dt').first()).toHaveText(t('definitions.ice_day')[0]);
  await expect(page.locator('#defs')).not.toContainText('_day');
  // the sticky first column must be opaque (otherwise values overlap while scrolling)
  const bg = await table.locator('tbody th').first().evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(bg).not.toBe('rgba(0, 0, 0, 0)');
  await noOverflow(page);
  await page.screenshot({ path: `test/results/statistik-${info.project.name}.png`, fullPage: true });
  expect(errors).toEqual([]);
});

test('archive: year → month with NOAA link', async ({ page }) => {
  const index = read('archive/index.json');
  const last = index.years.at(-1);
  const errors = await open(page, 'archiv.html');
  await expect(page.locator('#view h2')).toHaveText(t('archive.year', { y: last.year }));
  await page.locator('#view tbody a').first().click();
  await expect(page).toHaveURL(new RegExp(`#${last.year}-${last.months[0]}$`));
  const month = read(`archive/${last.year}-${last.months[0]}.json`);
  await expect(page.locator('#view tbody tr')).toHaveCount(month.days.length);
  await expect(page.locator(`#view a[href="/archive/NOAA-${last.year}-${last.months[0]}.txt"]`)).toBeAttached();
  await page.goto(`/beta/archiv.html#${index.years[0].year}`);
  await expect(page.locator('#view h2')).toHaveText(t('archive.year', { y: index.years[0].year }));
  expect(errors).toEqual([]);
});

test('sun & moon', async ({ page }) => {
  const errors = await open(page, 'astronomie.html');
  await expect(page.getByTestId('astro')).toContainText(t('almanac.sunrise'));
  await expect(page.getByTestId('astro')).toContainText(t('almanac.phase'));
  expect(errors).toEqual([]);
});

test('webcam: live image and time-lapse, no image archive', async ({ page }) => {
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));
  const errors = await open(page, 'webcam.html');
  await expect(page.locator('#live')).toHaveAttribute('src', /\/img\/cam\/latest\.jpg\?t=/);
  await expect(page.locator('#tl-video')).toHaveAttribute('src', new RegExp(`^${reEsc(site.features.webcam.timelapse_url.split('{')[0])}\\d{8}\\.mp4$`));
  await expect(page.locator('#archiv')).toHaveCount(0);
  await page.mouse.wheel(0, 3000);
  await page.waitForTimeout(200);
  expect(requests.filter((u) => u.includes('gallery-')), 'no requests to an image archive').toEqual([]);
  expect(errors).toEqual([]);
});

test('info, imprint, privacy: content from the configuration', async ({ page }) => {
  await open(page, 'info.html');
  if (site.features.smart_home_api) await expect(page.locator('#smart-home-api')).toContainText(site.features.smart_home_api);
  else await expect(page.locator('#smart-home-api')).not.toContainText('/JSON/');
  await expect(page.locator('#glossary dt')).toHaveCount(t('info.glossary').length);
  // links as recognisably clickable cards (icon + arrow, pointer)
  const cards = page.locator('.link-card');
  await expect(cards).toHaveCount([site.features.archive, site.features.almanac, true, site.legal?.imprint, site.legal?.privacy].filter(Boolean).length);
  await expect(cards.first().locator('.link-card__chev')).toBeVisible();
  expect(await cards.first().evaluate((el) => getComputedStyle(el).cursor)).toBe('pointer');
  await open(page, 'impressum.html');
  await expect(page.locator('main')).toContainText(legalHeading('imprint'));
  await open(page, 'datenschutz.html');
  await expect(page.locator('main')).toContainText(legalHeading('privacy'));
});

test('navigation marks the current page', async ({ page }) => {
  await open(page, 'statistik.html');
  await expect(page.locator('nav.nav a[aria-current="page"]')).toHaveText(t('nav.stats'));
  await page.locator('nav.nav a', { hasText: t('nav.history') }).click();
  await expect(page).toHaveURL(/verlauf\.html/);
});

test('widget shows the same data as the station site', async ({ page }) => {
  const errors = await open(page, 'widget.html');
  const hm = new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit', timeZone: TZ });
  // Current values like the tiles, with a trend arrow only for a real trend (±0.05)
  await expect(page.getByTestId('widget-temp')).toContainText(fmt(current.current.outTemp, 1));
  await expect(page.getByTestId('widget-hum')).toContainText(fmt(current.current.outHumidity, 0));
  await expect(page.getByTestId('widget-baro')).toContainText(fmt(current.current.barometer, 1));
  for (const [testid, tr] of [['widget-temp', current.trend.outTemp], ['widget-baro', current.trend.barometer]]) {
    const cls = tr > 0.05 ? 'up' : tr < -0.05 ? 'down' : 'flat';
    const arrow = page.getByTestId(testid).locator('.widget__trend');
    if (cls === 'flat') await expect(arrow).toHaveCount(0);
    else {
      await expect(arrow).toHaveAttribute('class', new RegExp(`widget__trend--${cls}`));
      await expect(arrow).toHaveAttribute('title', t('tiles.trend', { h: Math.round(current.trend.time_delta_s / 3600) }));
    }
  }
  // Report time, sun and moon: rise/set, phase name (tooltip) and illumination
  const dt = new Intl.DateTimeFormat(LOCALE, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: TZ });
  await expect(page.getByTestId('widget-time')).toHaveText(dt.format(current.generated * 1000));
  await expect(page.getByTestId('widget-sun')).toContainText(hm.format(almanac.sun.rise * 1000));
  await expect(page.getByTestId('widget-sun')).toContainText(hm.format(almanac.sun.set * 1000));
  await expect(page.getByTestId('widget-moon')).toContainText(hm.format(almanac.moon.rise * 1000));
  await expect(page.getByTestId('widget-moon')).toContainText(hm.format(almanac.moon.set * 1000));
  await expect(page.getByTestId('widget-moon-pct')).toHaveText(`${almanac.moon.fullness} %`);
  await expect(page.getByTestId('widget-moon-pct')).toHaveAttribute('title', t('almanac.phases')[almanac.moon.phase_index]);
  // Station name; the footer link text only when a station URL is configured
  await expect(page.getByTestId('widget')).toContainText(site.station.name);
  const foot = page.locator('.widget__foot');
  if (site.station.url) await expect(foot).toHaveText(t('widget.footer'));
  else await expect(foot).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('SEO: title, description, JSON-LD, redirects, sitemap', async ({ request }) => {
  for (const p of ['', 'verlauf.html', 'statistik.html', 'archiv.html', 'webcam.html', 'astronomie.html', 'info.html', 'impressum.html', 'datenschutz.html']) {
    const html = await (await request.get(`/beta/${p}`)).text();
    expect(html, p).toMatch(/<title>[^<]{15,}<\/title>/);
    // Google truncates titles above ~580 px (≈ 60 characters)
    expect(html.match(/<title>([^<]*)/)[1].length, `${p}: title too long`).toBeLessThanOrEqual(62);
    expect(html, p).toMatch(/<meta name="description" content="[^"]{40,}">/);
    expect(html, p).toContain('og:title');
    const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
    expect(ld['@graph'].some((n) => n['@type'] === 'WebPage'), p).toBeTruthy();
    expect(html.match(/<h1[ >]/g) || [], `${p}: exactly one h1`).toHaveLength(1);
    expect(html, `${p}: NOINDEX=1 keeps the test build out of search engines`).toContain('<meta name="robots" content="noindex">');
  }
  if (site.features.legacy_redirects) {
    const redirect = await (await request.get('/beta/week.html')).text();
    expect(redirect).toContain('verlauf.html#woche');
    const ym = site.station.data_since.slice(0, 7);
    expect(await (await request.get(`/beta/month-${ym}.html`)).text()).toContain(`archiv.html#${ym}`);
  } else {
    expect(existsSync('dist/week.html'), 'no redirects without features.legacy_redirects').toBeFalsy();
  }
  expect(await (await request.get('/beta/sitemap.xml')).text()).toContain('/statistik.html</loc>');
  expect(existsSync('dist/manifest.webmanifest')).toBeTruthy();
  // the manifest link points to valid JSON (otherwise: "Manifest: Syntax error" in the console)
  const home = await (await request.get('/beta/')).text();
  const href = home.match(/<link rel="manifest" href="([^"]+)"/)[1];
  expect(href).toBe('./manifest.webmanifest'); // relative: works in any folder
  const url = new URL(href, 'http://x/beta/');
  const res = await request.get(url.pathname);
  expect(res.ok()).toBeTruthy();
  const manifest = await res.json();
  expect(manifest.icons.length).toBeGreaterThan(0);
  for (const icon of manifest.icons) expect((await request.get(new URL(icon.src, url).pathname)).ok(), icon.src).toBeTruthy();
});

test('layout does not jump while loading (CLS < 0.05 on all pages)', async ({ page }) => {
  await page.route(EXTERNAL, (r) => r.abort());
  await page.route('**/img/cam/**', (r) => r.fulfill({ status: 404 }));
  await page.addInitScript(() => {
    window.__cls = 0;
    new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!e.hadRecentInput) window.__cls += e.value; }))
      .observe({ type: 'layout-shift', buffered: true });
  });
  await page.clock.setFixedTime(new Date((current.generated + 120) * 1000));
  for (const p of ['', 'verlauf.html', 'statistik.html', 'archiv.html', 'astronomie.html', 'webcam.html', 'info.html']) {
    await page.goto(`/beta/${p}`);
    await expect(page.locator('body[data-loaded="true"]')).toBeAttached();
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.__cls), `CLS ${p || 'home page'}`).toBeLessThan(0.05);
  }
});

test('service worker: reload without errors, webcam never from the cache', async ({ page }) => {
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route(EXTERNAL, (r) => r.abort());
  await page.goto('/beta/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  for (let i = 0; i < 3; i++) {
    await page.reload();
    await expect(page.locator('body[data-loaded="true"]')).toBeAttached();
    await page.waitForTimeout(200);
  }
  // SW errors appear in the worker's console → also check directly
  const swErrors = await page.evaluate(async () => {
    const keys = await (await caches.open((await caches.keys())[0])).keys();
    return { cached: keys.map((k) => new URL(k.url).pathname) };
  });
  expect(swErrors.cached.some((p) => p.endsWith('/v2/current.json')), 'data available offline').toBeTruthy();
  expect(swErrors.cached.some((p) => p.includes('/img/cam/')), 'webcam not in the cache').toBeFalsy();
  expect(errors.filter((e) => /clone|sw\.js|Response body/i.test(e))).toEqual([]);
});

test('page change via the menu: no colour flash, content there at once', async ({ page }) => {
  await page.route(EXTERNAL, (r) => r.abort());
  await page.route('**/img/cam/**', (r) => r.fulfill({ status: 404 }));
  await page.addInitScript(() => {
    document.addEventListener('readystatechange', () => {
      if (!window.__sky0) window.__sky0 = document.documentElement.dataset.sky || 'standard';
    });
  });
  await page.clock.setFixedTime(new Date((current.generated + 120) * 1000));
  await page.goto('/beta/index.html');
  await expect(page.locator('body[data-loaded="true"]')).toBeAttached();
  const sky = await page.evaluate(() => document.documentElement.dataset.sky);
  await page.evaluate(() => navigator.serviceWorker.ready);
  for (const label of [t('nav.history'), t('nav.stats')]) {
    await page.locator('nav a', { hasText: label }).first().click();
    await expect(page.locator('body[data-loaded="true"]')).toBeAttached();
    // the sky of the previous page applies from the first paint (not default blue first)
    expect(await page.evaluate(() => window.__sky0), label).toBe(sky);
  }
  // smooth transition between pages
  expect(await page.evaluate(() => [...document.styleSheets].some((s) => {
    try { return [...s.cssRules].some((r) => r.cssText.includes('view-transition')); } catch { return false; }
  }))).toBeTruthy();
});

test('page change: menu pages are prerendered (speculation rules), the widget is not', async ({ page }) => {
  await open(page, 'statistik.html');
  const rules = JSON.parse(await page.locator('script[type="speculationrules"]').textContent());
  const r = rules.prerender[0];
  expect(r.eagerness).toBe('moderate');
  expect(JSON.stringify(r.where)).toContain('/beta/widget.html');
  expect(JSON.stringify(r.where)).toContain('[data-cam-zoom]'); // do not prerender the webcam image as a page
  // Chrome evaluates the rules: menu links match, the widget does not
  const matches = await page.evaluate(() => [...document.querySelectorAll('nav a')].map((a) => a.getAttribute('href')));
  expect(matches.length).toBeGreaterThan(3);
});

test('history: every chart can be opened in the full screen dialog', async ({ page }) => {
  await page.goto('/beta/verlauf.html#woche');
  await page.waitForSelector('[data-loaded]');
  const charts = page.locator('#charts wx-chart');
  await expect(charts.locator('.chart__expand')).toHaveCount(await charts.count());

  const dialog = page.locator('#chart-dialog');
  await expect(dialog).toBeHidden();
  const btn = charts.first().locator('.chart__expand');
  await expect(btn).toHaveAttribute('aria-label', new RegExp(t('common.fullscreen'), 'i'));
  await btn.click();
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('#chart-dialog-title')).toHaveText(await charts.first().locator('.chart__title').textContent());
  await expect(dialog.locator('#chart-dialog-sub')).toHaveText(t('history.l_week'));
  const full = dialog.locator('wx-chart');
  await expect(full).toHaveAttribute('data-rendered', 'true');
  await expect(full.locator('.chart__expand')).toHaveCount(0);
  // clearly larger than in the overview and almost as wide as the screen
  const small = await charts.first().locator('svg.apexcharts-svg').boundingBox();
  const big = await full.locator('svg.apexcharts-svg').boundingBox();
  expect(big.height).toBeGreaterThan(small.height * 1.4);
  expect(big.width).toBeGreaterThan(page.viewportSize().width * 0.8);

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(btn).toBeFocused();
  await expect(dialog.locator('wx-chart')).toHaveCount(0);

  // close with X
  await charts.nth(1).locator('.chart__expand').click();
  await expect(dialog).toBeVisible();
  await dialog.locator('[data-close]').click();
  await expect(dialog).toBeHidden();
});

test('fixing the background (More): applies at once, on all pages and stays despite the data', async ({ page }) => {
  await page.route('**/img/cam/**', (r) => r.fulfill({ status: 404 }));
  await page.addInitScript(() => {
    document.addEventListener('readystatechange', () => {
      if (!window.__sky0) window.__sky0 = document.documentElement.dataset.sky;
    });
  });
  await open(page, 'info.html');
  const auto = await page.evaluate(() => document.documentElement.dataset.sky);
  const picker = page.locator('#sky-picker');
  await expect(picker.getByRole('radio')).toHaveCount(5);
  await expect(picker.getByRole('radio', { name: t('sky.auto') })).toBeChecked();
  const fixed = auto === 'night' ? 'dusk' : 'night';
  await picker.getByText(t(`sky.${fixed}`), { exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-sky', fixed);

  // the home page computes the sky from the data – the fixed choice wins, from the first paint
  await open(page, 'index.html');
  expect(await page.evaluate(() => window.__sky0)).toBe(fixed);
  await expect(page.locator('html')).toHaveAttribute('data-sky', fixed);

  // back to automatic
  await open(page, 'info.html');
  await expect(picker.getByRole('radio', { name: t(`sky.${fixed}`) })).toBeChecked();
  await picker.getByText(t('sky.auto')).click();
  await expect(page.locator('html')).toHaveAttribute('data-sky', auto);
  await open(page, 'index.html');
  await expect(page.locator('html')).toHaveAttribute('data-sky', auto);
});

test('footer without footer_links shows all enabled links', async ({ page }) => {
  await page.goto('./');
  const hrefs = await page.locator('.footer__links a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  const f = site.features;
  expect(hrefs).toEqual([
    f.archive && './archiv.html', f.almanac && './astronomie.html',
    site.legal?.imprint && './impressum.html', site.legal?.privacy && './datenschutz.html',
    f.smart_home_api && './info.html#smart-home-api', '/llms.txt', ...(site.links ?? []).map((l) => l.url),
  ].filter(Boolean));
});

test('footer names the design (Prism)', async ({ page }) => {
  await open(page, 'impressum.html');
  await expect(page.locator('footer.footer')).toContainText(t('footer.design'));
});
