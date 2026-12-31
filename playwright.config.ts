import { existsSync, readFileSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

const MOCK = process.env.MOCK_URL ?? 'http://localhost:3101';
// Set E2E_URL when another program already uses port 3100.
const APP = process.env.E2E_URL ?? 'http://localhost:3100';

// Rewrites are fixed at build time, so the build under test has to point at the mock API.
const manifest = '.next/routes-manifest.json';
if (!existsSync(manifest) || !readFileSync(manifest, 'utf8').includes(`:${new URL(MOCK).port}/api/v1`)) {
  throw new Error(`Build for the tests first: API_URL=http://localhost:${new URL(MOCK).port} npm run build`);
}

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: 2,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: APP, trace: 'retain-on-failure', permissions: ['clipboard-read', 'clipboard-write'] },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    { command: 'npm run mock', url: `${MOCK}/__test/headers`, reuseExistingServer: false, env: { APP_URL: APP } },
    { command: 'npm start', url: `${APP}/login`, reuseExistingServer: false, env: { PORT: new URL(APP).port, APP_URL: APP } },
  ],
});
