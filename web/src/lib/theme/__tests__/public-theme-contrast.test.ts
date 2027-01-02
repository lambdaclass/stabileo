import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const CSS = read('../../../components/site/public-base.css') + read('../../../components/landing/landing.css') + read('../../../styles/tokens.css');

function block(selector: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = new RegExp(`(?:^|\\n|\\})\\s*${selector.replace(/[[\]()'.*]/g, (c) => `\\${c}`)}\\s*\\{([^}]*)\\}`, 'g');
  for (const m of CSS.matchAll(re)) for (const d of m[1].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out[d[1]] = d[2].trim();
  return out;
}

const root = block(':root');
const light = block(":root[data-theme='light']");
const THEMES = {
  dark: { ...root, ...block('.landing .sec--ink') },
  light: { ...root, ...block('.landing .sec--ink'), ...light, ...block(":root[data-theme='light'] .landing .sec--ink") },
};

function resolve(vars: Record<string, string>, name: string, depth = 0): string {
  const v = vars[name];
  if (!v || depth > 8) throw new Error(`${name} is not defined`);
  const ref = /^var\((--[\w-]+)\)$/.exec(v);
  return ref ? resolve(vars, ref[1], depth + 1) : v;
}

function rgb(c: string): number[] {
  const h = /^#([0-9a-f]{6})$/i.exec(c);
  if (!h) throw new Error(`not an opaque hex colour: ${c}`);
  return [0, 2, 4].map((i) => parseInt(h[1].slice(i, i + 2), 16));
}

const lum = (c: string) => {
  const [r, g, b] = rgb(c).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

const GROUNDS = ['--lp-ground', '--lp-ink-2'];
const NEEDS: Array<[string, number, string[]?]> = [
  ['--lp-on-ground', 7],
  ['--fg', 7],
  ['--lp-slate-2', 4.5],
  ['--fg-2', 4.5],
  ['--accent-text', 4.5, ['--lp-ground']],
  ['--ok', 4.5],
  ['--dev', 4.5],
  ['--rs-link', 4.5],
  ['--rs-warn-text', 4.5],
  ['--tool-tension', 4.5],
  ['--tool-compression', 4.5],
  ['--rs-plot-exact', 3],
  ['--rs-plot-run', 3],
  ['--rs-plot-ref', 3],
  ['--rs-plot-variant', 3],
];

describe.each(Object.entries(THEMES))('the public pages in the %s theme read on their grounds', (_, vars) => {
  it.each(NEEDS)('%s clears %f:1', (token, min, grounds = GROUNDS) => {
    const low = grounds.map((g) => ({ g, r: contrast(resolve(vars, token), resolve(vars, g)) })).filter(({ r }) => r < min);
    expect(low.map(({ g, r }) => `${g} ${r.toFixed(2)}`)).toEqual([]);
  });
});

describe('the small uppercase labels of the hero', () => {
  it.each(['.landing .hf-row .hf-tag', '.landing .hero-community-map'])('%s takes the accent that reads as text on its ground', (selector) => {
    const rule = new RegExp(`\\n${selector.replace(/\./g, '\\.')} \\{([^}]*)\\}`).exec(read('../../../components/landing/landing.css'));
    expect(rule?.[1]).toMatch(/text-transform: uppercase;/);
    expect(/\n\s*color: ([^;]+);/.exec(rule![1])?.[1]).toBe('var(--accent-text)');
  });
});

describe('the light theme of the public pages', () => {
  it('the research prose is body text on the light ground', () => {
    expect(contrast(light['--rs-text-prose'], resolve(THEMES.light, '--lp-ground'))).toBeGreaterThanOrEqual(7);
  });

  it('every ground the light theme changes is light', () => {
    for (const t of ['--lp-ground', '--lp-ink-2', '--lp-ink-3']) expect(lum(resolve(THEMES.light, t)), t).toBeGreaterThan(0.8);
  });
});
