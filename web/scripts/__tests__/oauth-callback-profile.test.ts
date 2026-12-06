import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { createServer } from 'vite';
import { expect, it } from 'vitest';
import { createWebConfig } from '../../vite.config';
import profiles from '../../config/features.json';

it.each([false, true])('known wrong result: #2613 — OAuth resolves a saved Hungarian locale with research %s', async research => {
  const config = Object.fromEntries(Object.entries(profiles).map(([name, features]) => [name, { ...features, research }]));
  const server = await createServer({ ...createWebConfig(config), configFile: false, server: { middlewareMode: true } });
  try {
    const path = resolve(__dirname, '../../oauth-callback.html');
    const html = await server.transformIndexHtml('/oauth-callback.html', readFileSync(path, 'utf8'));
    const script = html.match(/<script>([\s\S]*?)<\/script>/)![1];
    const message = { textContent: '' };
    runInNewContext(script, {
      document: { documentElement: {}, getElementById: () => message }, navigator: { language: 'nl-BE' },
      localStorage: { getItem: (key: string) => key === 'stabileo-lang-manual' ? '1' : 'hu' },
      history: { replaceState() {} }, location: { search: '', pathname: '/' }, URLSearchParams, setTimeout() {},
    });
    expect(message.textContent).toBe(research ? 'Kész. Bezárhatja ezt az ablakot.' : 'Klaar. Je kunt dit venster sluiten.');
  } finally {
    await server.close();
  }
});

it.each([['nl-BE', 'nl'], ['ja', 'en'], ['it-CH', 'it']])('known wrong result: #2613 — announces the callback language for %s', async (language, expected) => {
  const server = await createServer({ ...createWebConfig(profiles), configFile: false, server: { middlewareMode: true } });
  try {
    const html = await server.transformIndexHtml('/oauth-callback.html', readFileSync(resolve(__dirname, '../../oauth-callback.html'), 'utf8'));
    const documentElement = { lang: '' };
    runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)![1], {
      document: { documentElement, getElementById: () => ({}) }, navigator: { language },
      history: { replaceState() {} }, location: { search: '', pathname: '/' }, URLSearchParams, setTimeout() {},
    });
    expect(documentElement.lang).toBe(expected);
  } finally {
    await server.close();
  }
});
