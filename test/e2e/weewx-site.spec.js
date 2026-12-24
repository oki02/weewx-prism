// The website as weewx itself produces it: prebuilt pages (skins/prism/www) completed by user.prism_site
// with the settings from weewx.conf ([[Prism]] → [[[Extras]]], [[[Site]]], see test/weewx/configure.py).
// test/output is served like a plain web server on port 4174 – data and website in the same folder.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { site, fmt } from './site.js';

const BASE = 'http://localhost:4174/';
const current = JSON.parse(readFileSync('test/output/v2/current.json', 'utf8'));

test('weewx renders the website with the settings from weewx.conf', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.clock.setFixedTime(new Date((current.generated + 120) * 1000));
  await page.goto(BASE);
  await expect(page.locator('body[data-loaded="true"]')).toBeAttached();

  // values from the data next to the pages (data_root "./")
  await expect(page.getByTestId('outTemp')).toContainText(fmt(current.current.outTemp, 1));
  // settings from weewx.conf: place ([[[Site]]]), name and hardware ([[[Extras]]]), language
  await expect(page).toHaveTitle(/Exampleton/);
  await expect(page.locator('html')).toHaveAttribute('lang', site.station.language);
  const footer = page.locator('footer');
  await expect(footer).toContainText('Example Weather Station');
  await expect(footer).toContainText('Ecowitt GW1000 (WS69)');
  await expect(footer.getByRole('link', { name: 'Blitzortung' })).toHaveAttribute('href', 'https://map.blitzortung.org/');
  // footer_links: only these, in this order; the archive page still exists and is linked on "More"
  await expect(footer.locator('.footer__links a')).toHaveCount(3);
  expect(await footer.locator('.footer__links a').evaluateAll((as) => as.map((a) => a.getAttribute('href'))))
    .toEqual(['https://map.blitzortung.org/', './impressum.html', './astronomie.html']);
  expect(await (await page.request.get(`${BASE}info.html`)).text()).toContain('href="./archiv.html"');
  // webcam = false → no webcam page in the navigation; home link at the domain root
  await expect(page.locator('nav a[href="./webcam.html"]')).toHaveCount(0);
  await expect(page.locator('nav a').first()).toHaveAttribute('href', './');
  expect(errors).toEqual([]);
});

test('weewx: imprint from the file named in weewx.conf, SEO for a public site', async ({ page, request }) => {
  await page.goto(`${BASE}impressum.html`);
  await expect(page.locator('main')).toContainText('Example Street 1');

  const html = await (await request.get(BASE)).text();
  expect(html).toContain('<link rel="canonical" href="https://weather.example.com/">');
  expect(html).not.toContain('<meta name="robots" content="noindex">');
  // coordinates and altitude of the station come from weewx.conf [Station]
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
  const place = ld['@graph'].find((n) => n['@type'] === 'Place');
  expect(place.geo).toMatchObject({ latitude: 47.8, longitude: 13.04, elevation: 430 });
  expect(await (await request.get(`${BASE}robots.txt`)).text()).toContain('Sitemap: https://weather.example.com/sitemap.xml');
  expect((await request.get(`${BASE}webcam.html`)).status(), 'disabled page is not written').toBe(404);
});
