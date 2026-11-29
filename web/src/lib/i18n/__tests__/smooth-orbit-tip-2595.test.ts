import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { allDictFor } from '../locales/all';

const LOCALES = ['en', 'es', 'pt', 'de', 'fr', 'tr', 'hu', 'zh', 'it'] as const;
const source = readFileSync(new URL('../../../components/toolbar/ToolbarConfig.svelte', import.meta.url), 'utf8');
const tipKey = source.match(/<HelpTip text=\{t\('([^']+)'\)\}>\s*<input type="checkbox" checked=\{uiStore\.smoothOrbit3D\}/)?.[1];

describe('smooth-orbit help (#2595)', () => {
  it('the toolbar checkbox has a help tip', () => {
    expect(tipKey).toBeDefined();
  });

  it.fails.each(LOCALES)('known wrong result: #2595 %s help describes the low-detail wireframe the checkbox forces, not camera inertia', (locale) => {
    const dict = allDictFor(locale);
    expect(dict[tipKey!]).toBe(dict['config.smoothOrbitHint']);
  });
});
