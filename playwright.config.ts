import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';

const baseURL = 'http://127.0.0.1:4387';
const localLibs = homedir() + '/.cache/wwms-playwright/usr/lib/x86_64-linux-gnu';
if (process.platform === 'linux' && existsSync(localLibs)) {
  process.env.LD_LIBRARY_PATH = [localLibs, process.env.LD_LIBRARY_PATH].filter(Boolean).join(':');
  process.env.FONTCONFIG_FILE = fileURLToPath(new URL('./e2e/fonts.conf', import.meta.url));
}

export default defineConfig({
  testDir: './e2e',
  reporter: [['list'], ['html', { open: 'never' }]],
  workers: 2,
  forbidOnly: true,
  updateSnapshots: 'none',
  expect: { toHaveScreenshot: { animations: 'disabled', fullPage: true } },
  use: {
    baseURL, locale: 'ja-JP', timezoneId: 'Asia/Tokyo',
    serviceWorkers: 'block', screenshot: 'only-on-failure', trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1366, height: 768 } } },
    { name: 'mobile', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  ],
  webServer: {
    command: 'node node_modules/astro/astro.js dev --config e2e/astro.config.mjs --host 127.0.0.1 --port 4387',
    url: baseURL,
    env: {
      PUBLIC_API_BASE_URL: baseURL + '/mock',
      PUBLIC_FIREBASE_API_KEY: 'test-only',
      PUBLIC_FIREBASE_AUTH_DOMAIN: 'test.invalid',
      PUBLIC_FIREBASE_PROJECT_ID: 'demo-local',
      PUBLIC_FIREBASE_APP_ID: 'test-app',
      ASTRO_TELEMETRY_DISABLED: '1',
    },
  },
});
