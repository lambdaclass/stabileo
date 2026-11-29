import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { extname } from 'node:path';
import { chromium } from '@playwright/test';
import { artifactFile } from './route-build-artifact.mjs';
import { isAppDictionaryEntry } from './research-route-budget.mjs';
import { measuredLocales } from './route-locale-bytes.mjs';

export async function checkAppLocaleStartup(outDir, manifest) {
  const files = new Map();
  for (const locale of measuredLocales) {
    for (const [key, chunk] of Object.entries(manifest)) {
      if (isAppDictionaryEntry(key, locale)) files.set(chunk.file, locale);
    }
  }
  if (!files.size) return;

  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const origin = 'https://route.test';
  const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.wasm': 'application/wasm' };
  try {
    for (const locale of ['en', ...new Set(files.values())]) {
      const context = await browser.newContext({ locale, serviceWorkers: 'block' });
      try {
        const observed = new Set();
        const page = await context.newPage();
        await page.addInitScript(() => window.addEventListener('stabileo-app-ready', () => { window.__localeStartupReady = true; }));
        await context.route('**/*', async route => {
          const url = new URL(route.request().url());
          if (url.origin !== origin || route.request().method() !== 'GET') return route.abort();
          const file = url.pathname === '/app/basic' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
          if (!file) return route.fulfill({ status: 404 });
          const path = artifactFile(outDir, file);
          if (!statSync(path, { throwIfNoEntry: false })?.isFile()) return route.fulfill({ status: 404 });
          if (files.has(file)) observed.add(files.get(file));
          return route.fulfill({ path, contentType: types[extname(file)] });
        });
        await page.goto(origin + '/app/basic');
        await page.waitForFunction(() => window.__localeStartupReady);
        assert.deepEqual([...observed].sort(), locale === 'en' ? [] : [locale], locale + ' app startup dictionary requests');
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
}
