import { defineConfig } from '@playwright/test';

// Linux'ta dil ortamı boşsa Chromium Türkçe harfli dosya adlarını "download" diye kaydeder.
process.env.LANG ||= 'C.UTF-8';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  use: {
    baseURL: 'http://127.0.0.1:4173/',
    // iPhone 17 Pro Max görünümü (tarif: 430×932).
    viewport: { width: 430, height: 932 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    locale: 'tr-TR',
  },
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort --host 127.0.0.1',
    url: 'http://127.0.0.1:4173/',
    // Eski derlemeyi sunan bir sunucuya bağlanmamak için her seferinde yeniden derlenir.
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
