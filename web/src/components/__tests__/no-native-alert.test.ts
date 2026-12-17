import { expect, it } from 'vitest';

it('the app says things in its own notices, never in a browser alert or confirm', () => {
  const files = import.meta.glob(['../**/*.svelte', '../../App.svelte'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
  expect(Object.keys(files).length).toBeGreaterThan(400);
  expect(Object.entries(files).filter(([, text]) => /(?<![\w.])(window\.)?(alert\(|confirm\((?!\)))/.test(text)).map(([path]) => path)).toEqual([]);
});
