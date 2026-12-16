import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

const windows = process.platform === 'win32';
const chromeInstalled =
  windows && existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe');
const edgeInstalled =
  windows && existsSync('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe');

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  timeout: 45000,
  expect: { timeout: 10000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [
    ['list'],
    ['html', { open: 'never' }],
    ['json', { outputFile: 'test-results/results.json' }],
  ],
  use: {
    baseURL: 'http://localhost:4174',
    viewport: { width: 1440, height: 1000 },
    trace: 'off',
    screenshot: 'off',
    video: 'off',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 1000 } },
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'], viewport: { width: 1440, height: 1000 } },
    },
    ...(chromeInstalled || process.env.TEST_CHROME === '1'
      ? [{ name: 'chrome', use: { channel: 'chrome', browserName: 'chromium' as const } }]
      : []),
    ...(edgeInstalled || process.env.TEST_EDGE === '1'
      ? [{ name: 'edge', use: { channel: 'msedge', browserName: 'chromium' as const } }]
      : []),
  ],
  webServer: {
    command: 'npm run preview -- --port 4174 --strictPort',
    url: 'http://localhost:4174',
    reuseExistingServer: false,
    timeout: 30000,
  },
});
