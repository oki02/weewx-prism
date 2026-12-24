// E2E test of the home page against the data rendered in the weewx container.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { site, t, fmt, prefix, LOCALE, TZ, EXTERNAL } from './site.js';

const current = JSON.parse(readFileSync('test/output/v2/current.json', 'utf8'));

const CAM_TIME = new Date((current.generated - 200) * 1000);

/** Set the clock to "shortly after the last weewx run", so the data is fresh. */
async function openFresh(page) {
  // The webcam image comes from the camera in production; locally there is none → serve a 1×1 JPEG
  // capture time (Last-Modified) 3 min 20 s before the weewx run
  await page.route('**/img/cam/**', (r) => r.fulfill({ contentType: 'image/jpeg', headers: { 'Last-Modified': CAM_TIME.toUTCString() }, body: Buffer.from(
    '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64') }));
  await page.clock.setFixedTime(new Date((current.generated + 120) * 1000));
  await page.goto('/beta/');
  await expect(page.locator('body[data-loaded="true"]')).toBeAttached();
}

test('shows the current values from current.json', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

  await openFresh(page);

  await expect(page.getByTestId('outTemp')).toContainText(fmt(current.current.outTemp, 1));
  await expect(page.getByTestId('appTemp')).toHaveText(fmt(current.current.appTemp, 1));
  await expect(page.getByTestId('min')).toContainText(fmt(current.today.outTemp.min, 1));
  await expect(page.getByTestId('max')).toContainText(fmt(current.today.outTemp.max, 1));

  // cloud base/ET only with data (test data: none)
  await expect(page.locator('wx-tile')).toHaveCount(9);
  await expect(page.getByTestId('tile-dewpoint')).toContainText(fmt(current.current.dewpoint, 1));
  await expect(page.locator('#tile-dewpoint')).toContainText(fmt(current.today.dewpoint.max, 1));
  await expect(page.locator('#tile-rain')).toContainText(prefix('tiles.last_rain'));
  await expect(page.getByTestId('year-ago')).toContainText(fmt(current.year_ago.outTemp.max, 1));
  await expect(page.getByTestId('home-climate')).toContainText(t('climate.summer_days'));
  await expect(page.getByTestId('home-records')).toContainText(t('records.longest_heatwave'));
  await expect(page.getByTestId('tile-outHumidity')).toContainText(fmt(current.current.outHumidity, 0));
  await expect(page.getByTestId('tile-barometer')).toContainText(fmt(current.current.barometer, 1));
  await expect(page.getByTestId('tile-rain')).toContainText(fmt(current.today.rain.sum, 1));

  await expect(page.locator('#updated')).toContainText(prefix('common.as_of'));
  await expect(page.getByTestId('stale')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('background matches the weather', async ({ page }) => {
  await openFresh(page);
  // test data: 15 July 14:00, 32.6 °C, sunny → day sky (heat only in the text)
  await expect(page.locator('html')).toHaveAttribute('data-sky', 'day');
  await expect(page.locator('wx-hero')).toContainText(t('sky.hot_sunny'));
});

// Cloudiness is measured against the clear-sky radiation (maxSolarRad);
// same time as the test data, only radiation/temperature replaced
for (const [cur, text] of [
  [{ radiation: 180, maxSolarRad: 220, radiationMax30m: 185, outTemp: 2 }, 'sunny'],      // clear winter noon
  [{ radiation: 90, maxSolarRad: 220, radiationMax30m: 170, outTemp: 2 }, 'partly'],      // the sun came through briefly
  [{ radiation: 87, maxSolarRad: 212, radiationMax30m: 90, outTemp: 2 }, 'overcast'],     // bright but uniformly grey
  [{ radiation: 115, maxSolarRad: 220, radiationMax30m: 120, outTemp: 2 }, 'partly'],     // thin clouds, lots of light
  [{ radiation: 90, maxSolarRad: 220, radiationMax30m: null, outTemp: 2 }, 'partly'],     // older data without peak
  [{ radiation: 40, maxSolarRad: 220, radiationMax30m: 60, outTemp: 2 }, 'overcast'],
  [{ radiation: 400, maxSolarRad: 900, radiationMax30m: 700, outTemp: 31 }, 'partly'],    // hot but not sunny
  [{ radiation: 750, maxSolarRad: 900, radiationMax30m: 780, outTemp: 31 }, 'hot_sunny'],
  [{ radiation: 600, maxSolarRad: null, radiationMax30m: 620, outTemp: 20 }, 'sunny'],     // without maxSolarRad: fixed thresholds
]) {
  test(`cloudiness: ${cur.radiation}/${cur.maxSolarRad} W/m² (peak ${cur.radiationMax30m}), ${cur.outTemp} °C → ${text}`, async ({ page }) => {
    await page.route('**/v2/current.json*', (r) => r.fulfill({ json: { ...current, current: { ...current.current, ...cur } } }));
    await openFresh(page);
    await expect(page.locator('wx-hero')).toContainText(t(`sky.${text}`));
    if (text !== 'sunny' && text !== 'hot_sunny') await expect(page.locator('wx-hero')).not.toContainText(t('sky.sunny'));
  });
}

test('home page shows no charts – the history opens as a dialog per tile', async ({ page }) => {
  await openFresh(page);
  await expect(page.locator('main > section wx-chart, .col wx-chart')).toHaveCount(0);
  const dialog = page.locator('#chart-dialog');
  await expect(dialog).toBeHidden();

  // every tile has a history icon
  await expect(page.locator('wx-tile .tile__chart')).toHaveCount(await page.locator('wx-tile').count());

  await page.locator('#tile-windSpeed .tile__chart').click();
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('#chart-dialog-title')).toContainText(t('charts.wind'));
  await expect(dialog.locator('wx-chart')).toHaveCount(2); // wind/gusts + direction
  for (const c of await dialog.locator('wx-chart').all()) {
    await expect(c).toHaveAttribute('data-rendered', 'true');
    await expect(c.locator('svg.apexcharts-svg')).toBeVisible();
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.locator('#tile-windSpeed .tile__chart')).toBeFocused(); // focus returns

  // temperature via the icon in the big display, close with X
  await page.locator('wx-hero .tile__chart').click();
  await expect(dialog.locator('wx-chart')).toHaveCount(1);
  await expect(dialog.locator('wx-chart')).toHaveAttribute('data-rendered', 'true');
  await dialog.locator('[data-close]').click();
  await expect(dialog).toBeHidden();
});

test('glass layout and screenshot', async ({ page }, info) => {
  await openFresh(page);
  const hero = page.locator('wx-hero');
  const filter = await hero.evaluate((el) => getComputedStyle(el).backdropFilter || getComputedStyle(el).webkitBackdropFilter);
  expect(filter).toContain('blur');
  // nothing may overflow horizontally (mobile first)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: `test/results/startseite-${info.project.name}.png`, fullPage: true });
});

test('rain chart in the dialog contains the shower from the test data', async ({ page }) => {
  const day = JSON.parse(readFileSync('test/output/v2/day.json', 'utf8'));
  const total = day.series.rain.reduce((sum, [, v]) => sum + (v ?? 0), 0);
  expect(total).toBeGreaterThan(0);
  await openFresh(page);
  await page.locator('#tile-rain .tile__chart').click();
  await expect(page.locator('#chart-rain .apexcharts-bar-area').first()).toBeAttached();
});

test('warns about outdated data', async ({ page }) => {
  await page.clock.setFixedTime(new Date((current.generated + 3600) * 1000));
  await page.goto('/beta/');
  await expect(page.getByTestId('stale')).toBeVisible();
});

test('readable without JavaScript (AI crawlers)', async ({ request }) => {
  const html = await (await request.get('/beta/')).text();
  expect(html).toContain(site.texts.about);
  expect(html).toContain('application/ld+json');
  expect(html).toContain('href="/v2/now.md"');

  const md = await (await request.get('/v2/now.md')).text();
  expect(md).toContain(`${current.current.outTemp.toFixed(1)}°C`);

  const llms = await request.get('/llms.txt');
  expect(llms.ok()).toBeTruthy();
  expect(await llms.text()).toContain('/v2/current.json');
});

test('no jumping/flickering while scrolling', async ({ page }) => {
  await openFresh(page);
  await page.evaluate(() => {
    window.__resizes = -1; // first call = start of observation
    new ResizeObserver(() => window.__resizes++).observe(document.querySelector('main'));
  });
  for (let y = 0; y < 5000; y += 120) { await page.mouse.wheel(0, 120); await page.waitForTimeout(20); }
  expect(await page.evaluate(() => window.__resizes)).toBe(0);
  // blur only on a few layers (navigation, hero), not on every card
  const blurred = await page.$$eval('*', (els) => els.filter((e) => getComputedStyle(e).backdropFilter !== 'none').length);
  expect(blurred).toBeLessThanOrEqual(4);
});

test('desktop: temperature across the full width with the webcam on the right, mobile without', async ({ page }, info) => {
  await openFresh(page);
  const cam = page.getByTestId('hero-cam');
  if (info.project.name === 'desktop') {
    await expect(cam).toBeVisible();
    const [hero, img] = await Promise.all([page.locator('wx-hero').boundingBox(), cam.boundingBox()]);
    expect(img.x).toBeGreaterThan(hero.x + hero.width); // to the right
    expect(Math.abs(img.y - hero.y)).toBeLessThan(2); // same row
    expect(img.x + img.width - hero.x).toBeGreaterThan(1100); // whole page width
    // time = capture time of the image (Last-Modified), not the load time of the page
    const hm = CAM_TIME.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', timeZone: TZ });
    await expect(page.locator('#hero-cam-time')).toHaveText(t('home.cam_time', { time: hm }));
  } else {
    await expect(cam).toBeHidden();
    // mobile: webcam card before the readings
    const [card, tiles] = await Promise.all([page.locator('#webcam-card').boundingBox(), page.locator('#tiles').boundingBox()]);
    expect(card.y).toBeLessThan(tiles.y);
    // collapsed: the label is vertically centred in the card
    const label = await page.locator('#webcam-card summary').boundingBox();
    expect(Math.abs((label.y + label.height / 2) - (card.y + card.height / 2))).toBeLessThanOrEqual(1);
  }
});

test('history icon keeps its distance to the card edge, nothing overflows', async ({ page }) => {
  await openFresh(page);
  const r = await page.$$eval('wx-tile', (ts) => ts.map((t) => {
    const c = t.getBoundingClientRect(); const b = t.querySelector('.tile__chart').getBoundingClientRect();
    return { id: t.id, top: b.top - c.top, right: c.right - b.right, overflow: t.scrollWidth > t.clientWidth };
  }));
  for (const x of r) {
    expect(x.top, x.id).toBeGreaterThanOrEqual(14);
    expect(x.right, x.id).toBeGreaterThanOrEqual(14);
    expect(x.overflow, x.id).toBe(false);
  }
});

test('link "week, month and year" opens the week view directly', async ({ page }) => {
  await openFresh(page);
  await page.getByRole('link', { name: t('home.history_more').replace(' →', '') }).click();
  await expect(page).toHaveURL(/verlauf\.html#woche$/);
  await expect(page.locator('body')).toHaveAttribute('data-period', 'woche');
  await expect(page.locator('a[data-period="woche"]')).toHaveAttribute('aria-selected', 'true');
});

test('polls in step with the station: shortly after the expected upload, not more often', async ({ page }) => {
  await page.route(EXTERNAL, (r) => r.abort());
  await page.route('**/img/cam/**', (r) => r.fulfill({ status: 404 }));
  let calls = 0;
  page.on('request', (r) => r.url().endsWith('/v2/current.json') && calls++);
  // loaded 10 s after rendering → next upload in ~50 s (+20 s buffer)
  await page.clock.install({ time: new Date((current.generated + 10) * 1000) });
  await page.goto('/beta/');
  await expect(page.locator('body[data-loaded="true"]')).toBeAttached();
  expect(calls).toBe(1);
  await page.clock.runFor(50_000);
  expect(calls, 'not before the expected upload').toBe(1);
  await page.clock.runFor(25_000);
  await expect.poll(() => calls, { message: 'after the expected upload' }).toBe(2);
  // data stays the same (station stuck) → ask again in 30 s steps
  await page.clock.runFor(31_000);
  await expect.poll(() => calls).toBe(3);
});

test('"week, month and year" link keeps its distance to the tiles', async ({ page }) => {
  await openFresh(page);
  const [tiles, more] = await Promise.all([page.locator('#tiles').boundingBox(), page.locator('#tiles ~ .more, .tiles + .more').first().boundingBox()]);
  expect(more.y - (tiles.y + tiles.height)).toBeGreaterThanOrEqual(10);
});

test('webcam: loads the smaller version matching the display width, otherwise the full image', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'the live image next to the temperature is desktop only');
  const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64');
  const requested = [];
  let variants = true;
  await page.route('**/img/cam/**', (r) => {
    const name = new URL(r.request().url()).pathname.split('/').pop();
    if (r.request().method() === 'GET') requested.push(name);
    if (!variants && name !== 'latest.jpg') return r.fulfill({ status: 404 });
    return r.fulfill({ contentType: 'image/jpeg', body: JPEG });
  });
  await page.goto('/beta/');
  const img = page.locator('#hero-cam img');
  await expect.poll(() => img.evaluate((el) => el.complete && el.currentSrc)).toBeTruthy();
  const shown = await img.evaluate((el) => el.getBoundingClientRect().width);
  expect(shown).toBeLessThan(800);
  expect(await page.locator('#hero-cam source').getAttribute('srcset')).toContain('latest-720.jpg');
  expect(requested, 'no full image for a small display').not.toContain('latest.jpg');
  expect(requested.some((n) => /latest-\d+\.jpg/.test(n))).toBeTruthy();

  // smaller versions missing (cam-variants.sh not running) → full image, no error message
  variants = false;
  requested.length = 0;
  await page.reload();
  await expect.poll(() => requested).toContain('latest.jpg');
  await expect.poll(() => img.evaluate((el) => el.complete && el.currentSrc)).toMatch(/\/latest\.jpg/);
  await expect(page.locator('#hero-cam source')).toHaveCount(0);
  await expect(page.locator('#hero-cam')).not.toHaveClass(/hero-cam--error/);
  await expect(page.locator('#hero-cam-time')).not.toContainText(t('home.cam_error'));
});

test('home page loaded in advance/in the background: values and webcam are already there', async ({ page }, info) => {
  // the page starts "invisible" (as when prerendered via speculation rules or in a background tab)
  await page.addInitScript(() => {
    let state = 'hidden';
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => state === 'hidden' });
    window.__show = () => { state = 'visible'; document.dispatchEvent(new Event('visibilitychange')); };
  });
  await openFresh(page); // waits for data-loaded → readings loaded despite "hidden"
  await expect(page.getByTestId('outTemp')).toContainText(fmt(current.current.outTemp, 1));
  if (info.project.name === 'desktop') {
    await expect(page.getByTestId('hero-cam')).toBeVisible();
    await expect.poll(() => page.locator('#hero-cam img').evaluate((el) => el.currentSrc)).toMatch(/\/latest(-\d+)?\.jpg/);
  }
  await page.evaluate(() => window.__show());
  if (info.project.name === 'desktop') await expect(page.getByTestId('hero-cam')).toBeVisible();
});

test('click on the webcam image opens it large in a dialog', async ({ page }, info) => {
  await openFresh(page);
  let trigger;
  if (info.project.name === 'desktop') {
    trigger = page.locator('#hero-cam [data-cam-zoom]');
  } else {
    await page.locator('#webcam-card summary').click();
    trigger = page.locator('#webcam-card [data-cam-zoom]');
  }
  const small = await trigger.locator('img').boundingBox();
  await trigger.click();
  const dialog = page.locator('#cam-dialog');
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(/\/beta\/$/); // no page change
  const img = dialog.locator('img');
  await expect(img).toHaveAttribute('src', /latest\.jpg/);
  await dialog.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished))); // fade-in done
  const big = await img.boundingBox();
  if (info.project.name === 'desktop') expect(big.width).toBeGreaterThan(small.width * 1.3);
  else expect(big.width).toBeGreaterThanOrEqual(page.viewportSize().width - 3); // portrait: edge to edge (apart from the frame)
  expect(big.y + big.height).toBeLessThanOrEqual(page.viewportSize().height + 1); // fully visible
  const hm = CAM_TIME.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', timeZone: TZ });
  await expect(dialog.locator('#cam-dialog-time')).toHaveText(t('webcam.live_at', { time: hm }));
  if (info.project.name !== 'desktop') {
    // landscape: the image fills almost the whole height and is fully visible
    const { width, height } = page.viewportSize();
    await page.setViewportSize({ width: height, height: width });
    const q = await img.boundingBox();
    expect(q.height).toBeGreaterThan(width * 0.6);
    expect(q.y + q.height).toBeLessThanOrEqual(width + 1);
    await page.setViewportSize({ width, height });
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  // open a second time, close with X
  await trigger.click();
  await expect(dialog).toBeVisible();
  await dialog.locator('[data-close]').click();
  await expect(dialog).toBeHidden();
});

test('LCP: webcam image is in the HTML with high priority (desktop), not loaded on mobile', async ({ page, request }, info) => {
  const html = await (await request.get('/beta/')).text();
  const pic = html.match(/<picture>[\s\S]*?<\/picture>/)[0];
  expect(pic).toMatch(/<source media="\(min-width: 900px\)" srcset="\/img\/cam\/latest-720\.jpg 720w, [^"]*\/img\/cam\/latest\.jpg 1920w"/);
  expect(pic).toContain('fetchpriority="high"');
  expect(pic).not.toContain('loading="lazy"');

  const cam = [];
  page.on('request', (r) => r.url().includes('/img/cam/') && cam.push(r));
  await openFresh(page);
  if (info.project.name === 'desktop') {
    expect(cam.length).toBeGreaterThan(0);
    expect(cam[0].url()).not.toContain('?t='); // from the HTML, not via script
    expect(new URL(cam[0].url()).pathname).toBe('/img/cam/latest-720.jpg'); // 650 px display → 720 version
  } else {
    expect(cam, 'no webcam image on mobile while the card is closed').toHaveLength(0);
  }
});

test('hero shows sun and moon rise/set with arrows', async ({ page }) => {
  await openFresh(page);
  const sun = page.getByTestId('sun');
  await expect(sun).toContainText(/↑ \d\d:\d\d/);
  await expect(sun).toContainText(/↓ \d\d:\d\d/);
  const moon = page.getByTestId('moon');
  await expect(moon).toContainText(t('hero.moon'));
  await expect(moon).toContainText(/↑ \d\d:\d\d/);
  await expect(moon).toContainText(/↓ \d\d:\d\d/);
  await expect(page.getByTestId('moon-pct')).toHaveText(`${current.almanac.moon_fullness} %`);
});

test('desktop without webcam: temperature uses the full width', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'two-column hero only on desktop');
  await openFresh(page);
  await page.evaluate(() => document.getElementById('hero-cam')?.remove()); // like a site with features.webcam disabled
  const [row, hero] = await Promise.all([page.locator('.hero-row').boundingBox(), page.locator('wx-hero').boundingBox()]);
  expect(Math.abs(hero.width - row.width)).toBeLessThan(2);
});
