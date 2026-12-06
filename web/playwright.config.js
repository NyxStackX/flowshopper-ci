import { defineConfig, devices } from '@playwright/test';

// End-to-end tests run against the built store (npm run test:e2e builds it first),
// served by the real Express server, twice:
// - with the recommendation mock (mocks/reco-mock), on desktop and phone screens;
// - with no recommendation system at all, to prove the store works without suggestions.
const storePort = Number(process.env.E2E_PORT || 3100);
const noRecoPort = storePort + 1;
const mockPort = storePort + 2;
// Optional: path to an already installed Chrome or Chromium (useful offline).
const executablePath = process.env.PW_CHROMIUM_PATH || undefined;

// Test servers keep their data in memory and always use the test payment page,
// whatever the developer's .env says.
const TEST_SERVER_ENV = {
  DATA_FILE: '', STRIPE_SECRET_KEY: '', STRIPE_WEBHOOK_SECRET: '',
  DEMO_PASSWORD: 'flowshopper', BACKOFFICE_PASSWORD: 'test-backoffice', SESSION_SECRET: 'e2e-session-secret',
};

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { trace: 'on-first-retry', launchOptions: { executablePath } },
  projects: [
    { name: 'desktop', testIgnore: /without-reco/, use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${storePort}` } },
    { name: 'phone', testIgnore: /without-reco/, use: { ...devices['Pixel 7'], baseURL: `http://localhost:${storePort}` } },
    { name: 'without-reco', testMatch: /without-reco/, use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${noRecoPort}` } },
  ],
  webServer: [
    {
      command: 'node ../mocks/reco-mock/server.js',
      url: `http://localhost:${mockPort}/health`,
      env: { RECO_MOCK_PORT: String(mockPort) },
      reuseExistingServer: !process.env.CI,
    },
    {
      command: 'node server/index.js',
      url: `http://localhost:${storePort}/api/health`,
      env: { SITE_PORT: String(storePort), RECO_API_URL: `http://localhost:${mockPort}`, ...TEST_SERVER_ENV },
      reuseExistingServer: !process.env.CI,
    },
    {
      // Nothing listens on port 9: every call to the recommendation system fails.
      command: 'node server/index.js',
      url: `http://localhost:${noRecoPort}/api/health`,
      env: { SITE_PORT: String(noRecoPort), RECO_API_URL: 'http://localhost:9', RECO_TIMEOUT_MS: '300', ...TEST_SERVER_ENV },
      reuseExistingServer: !process.env.CI,
    },
  ],
});
