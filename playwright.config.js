import { defineConfig, devices } from '@playwright/test';

// E2E: does not build by itself – `npm test` runs weewx (Docker) + the build first
// (BASE_PATH=/beta/, so the tests also cover a site in a sub folder).
// The preview serves the built frontend under /beta/ and the data freshly rendered by
// weewx (test/output) under /v2/ – like on a real web server.
// SITE_DIR selects the site configuration (default site/, German example: examples/de).
// Port 4174: test/output as weewx wrote it – data and the website completed by user.prism_site (weewx-site.spec.js).
export default defineConfig({
  testDir: 'test/e2e',
  outputDir: 'test/results',
  reporter: [['list'], ['html', { outputFolder: 'test/report', open: 'never' }]],
  use: { baseURL: 'http://localhost:4173', trace: 'retain-on-failure' },
  projects: [
    { name: 'mobile', use: { ...devices['iPhone 13'], browserName: 'chromium' } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } } },
  ],
  webServer: [{
    command: 'npx vite preview',
    env: { ...process.env, DATA_DIR: 'test/output', BASE_PATH: '/beta/', NOINDEX: '1' },
    url: 'http://localhost:4173/beta/',
    reuseExistingServer: !process.env.CI,
  }, {
    // What weewx itself produced (data + website from weewx.conf), served like a plain web server
    command: 'node scripts/serve-static.mjs test/output 4174',
    url: 'http://localhost:4174/',
    reuseExistingServer: !process.env.CI,
  }],
});
