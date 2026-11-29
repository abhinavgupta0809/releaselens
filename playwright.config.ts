import { defineConfig } from '@playwright/test';

// End-to-end test of the real prototype: real stores, API, runner and UI.
// Uses its own data dir and ignores .env so test runs never spend model budget.
// Its own ports, so a running demo is never disturbed.
export const E2E_PORTS = { WEB_PORT: '3100', API_PORT: '3101', BASELINE_PORT: '4300', CANDIDATE_PORT: '4301', PREVIEW_PORT: '4400' };
const web = `http://127.0.0.1:${E2E_PORTS.WEB_PORT}`;

export default defineConfig({
  testDir: 'e2e',
  timeout: 180_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: web, viewport: { width: 1400, height: 1000 } },
  webServer: {
    command: 'pnpm dev:prototype',
    // Readiness through the Vite proxy: only answers once web, API and both stores are up.
    // Polling bare :3000 let the first test load the page while the API was still starting (HTTP 502).
    url: `${web}/health/ready`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { RL_DATA_DIR: '.e2e-data', RL_DISABLE_DOTENV: '1', ...E2E_PORTS },
    gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
  },
});
