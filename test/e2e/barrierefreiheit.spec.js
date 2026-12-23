import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { check, MIN } from '../../scripts/contrast.mjs';
import { t, reEsc } from './site.js';

// Accessibility (axe-core, like Lighthouse) on all pages and in all sky themes.
// axe does not know the sky gradient (fixed layer) and uses --sky-1; the brightest
// part of the gradient is covered by the token test below.
const PAGES = ['', 'verlauf.html', 'statistik.html', 'archiv.html', 'webcam.html', 'astronomie.html', 'info.html', 'impressum.html', 'datenschutz.html'];
const SKIES = ['day', 'night', 'dusk', 'dark'];

test('design colours: contrast ≥ 4.5:1 on all surfaces over the whole sky gradient', () => {
  const bad = check().filter((r) => r.ratio < MIN).map((r) => `${r.theme} ${r.text} ${r.ratio.toFixed(2)} (${r.where})`);
  expect(bad, 'node scripts/contrast.mjs shows all values').toEqual([]);
});

for (const p of PAGES) {
  test(`axe: ${p || 'index.html'} without violations in all sky themes`, async ({ page }) => {
    await page.goto(`/beta/${p}`);
    await page.waitForSelector('[data-loaded]', { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(300);
    const found = [];
    for (const sky of SKIES) {
      // force the theme; transitions off so axe sees the final colours
      await page.evaluate((s) => {
        document.documentElement.dataset.sky = s;
        document.documentElement.style.setProperty('transition', 'none');
      }, sky);
      await page.addStyleTag({ content: '*,*::before{transition:none!important;animation:none!important}' });
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).analyze();
      for (const v of violations) {
        for (const n of v.nodes.slice(0, 3)) found.push(`${sky}: ${v.id} ${n.target.join(' ')} ${n.any[0]?.data?.contrastRatio ?? ''}`);
      }
    }
    expect(found).toEqual([]);
  });
}

test('a table that scrolls sideways is keyboard reachable, a non-scrolling one is not', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/beta/statistik.html');
  await page.waitForSelector('[data-loaded]');
  await page.evaluate(() => {
    const wide = document.createElement('div');
    wide.className = 'glass table-wrap'; wide.id = 'wide';
    wide.innerHTML = `<table class="table"><tr>${'<td>column with content</td>'.repeat(20)}</tr></table>`;
    const narrow = document.createElement('div');
    narrow.className = 'glass table-wrap'; narrow.id = 'narrow';
    narrow.innerHTML = '<table class="table"><tr><td>short</td></tr></table>';
    document.querySelector('main').append(wide, narrow);
  });
  await expect(page.locator('#wide')).toHaveAttribute('tabindex', '0');
  await expect(page.locator('#wide')).toHaveAttribute('role', 'region');
  await expect(page.locator('#wide')).toHaveAttribute('aria-label', new RegExp(reEsc(t('common.scrollable', { label: '' }).trim())));
  await expect(page.locator('#narrow')).not.toHaveAttribute('tabindex', '0');
  const { violations } = await new AxeBuilder({ page }).withRules(['scrollable-region-focusable']).analyze();
  expect(violations).toEqual([]);
});
