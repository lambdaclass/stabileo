import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const CSS = readFileSync(fileURLToPath(new URL('../../../styles/tokens.css', import.meta.url)), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

function block(selector: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = new RegExp(`${selector.replace(/[[\]()'.*]/g, (c) => `\\${c}`)}\\s*\\{([^}]*)\\}`, 'g');
  for (const m of CSS.matchAll(re)) for (const d of m[1].matchAll(/(--st-[\w-]+)\s*:\s*([^;]+);/g)) out[d[1]] = d[2].trim();
  return out;
}

const base = block(':root');
const THEMES = {
  dark: { ...base, ...block(":root[data-theme='dark']") },
  light: { ...base, ...block(":root[data-theme='light']") },
};

function resolve(vars: Record<string, string>, name: string, depth = 0): string {
  const v = vars[name];
  if (!v || depth > 8) throw new Error(`${name} is not defined`);
  const ref = /^var\((--st-[\w-]+)\)$/.exec(v);
  return ref ? resolve(vars, ref[1], depth + 1) : v;
}

function rgb(c: string): [number, number, number] {
  const h = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c);
  if (!h) throw new Error(`not an opaque hex colour: ${c}`);
  const x = h[1].length === 3 ? [...h[1]].map((d) => d + d).join('') : h[1];
  return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16)) as [number, number, number];
}

const lum = (c: string) => {
  const [r, g, b] = rgb(c).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

const GROUNDS = ['--st-bg', '--st-surface', '--st-surface-2', '--st-surface-3'];
const NEEDS: Array<[string, number, string[]]> = [
  ['--st-text', 7, GROUNDS],
  ['--st-text-2', 4.5, GROUNDS],
  ['--st-text-3', 3, ['--st-bg', '--st-surface', '--st-surface-2']],
  ['--st-ok', 3, GROUNDS],
  ['--st-warn', 3, GROUNDS],
  ['--st-danger', 3, GROUNDS],
  ['--st-info', 3, GROUNDS],
  ['--st-value', 3, GROUNDS],
  ['--st-interactive', 3, GROUNDS],
  ['--st-accent', 3, ['--st-bg', '--st-surface', '--st-surface-2']],
];

describe.each(Object.entries(THEMES))('the %s theme reads on its own grounds', (_, vars) => {
  it.each(NEEDS)('%s clears %f:1', (token, min, grounds) => {
    const low = grounds.map((g) => ({ g, r: contrast(resolve(vars, token), resolve(vars, g)) })).filter(({ r }) => r < min);
    expect(low.map(({ g, r }) => `${g} ${r.toFixed(2)}`)).toEqual([]);
  });
});

const SRC = fileURLToPath(new URL('../../../', import.meta.url));

function svelteFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === '__tests__' || name === 'admin' ? [] : svelteFiles(p);
    return name.endsWith('.svelte') ? [p] : [];
  });
}

function onAccentGrounds(): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  for (const p of [join(SRC, 'App.svelte'), ...svelteFiles(join(SRC, 'components'))]) {
    const css = [...readFileSync(p, 'utf8').matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
    for (const [rule] of css.matchAll(/\{[^{}]*\}/g)) {
      if (!/(^|[\s;{])color\s*:\s*var\(--st-text-on-accent\b/.test(rule)) continue;
      for (const bg of rule.matchAll(/background(?:-color)?\s*:([^;}]*)/g)) {
        for (const v of bg[1].matchAll(/var\((--st-[\w-]+)/g)) out.push([relative(SRC, p), v[1]]);
      }
    }
  }
  return out;
}

describe.each(Object.entries(THEMES))('white-on-colour labels in the %s editor theme', (_, vars) => {
  it('--st-text-on-accent clears 4.5:1 on every ground a component paints under it', () => {
    const grounds = onAccentGrounds();
    expect(grounds.length).toBeGreaterThan(20);
    const low = grounds
      .map(([file, g]) => ({ file, g, r: contrast(resolve(vars, '--st-text-on-accent'), resolve(vars, g)) }))
      .filter(({ r }) => r < 4.5);
    expect(low.map(({ file, g, r }) => `${file} ${g} ${r.toFixed(2)}`)).toEqual([]);
  });

  it('--st-text-on-accent clears 4.5:1 on the filled accent and its hover', () => {
    for (const g of ['--st-accent-fill', '--st-accent-fill-hover']) {
      expect(contrast(resolve(vars, '--st-text-on-accent'), resolve(vars, g)), g).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('outlines in the light theme', () => {
  it('a plan footprint outline clears 3:1 on the light grounds', () => {
    const low = GROUNDS.map((g) => ({ g, r: contrast(resolve(THEMES.light, '--st-plan-outline'), resolve(THEMES.light, g)) })).filter(({ r }) => r < 3);
    expect(low.map(({ g, r }) => `${g} ${r.toFixed(2)}`)).toEqual([]);
  });
});

describe('the light editor theme is light', () => {
  it.each(GROUNDS)('%s is a light ground', (g) => {
    expect(lum(resolve(THEMES.light, g))).toBeGreaterThan(0.7);
    expect(lum(resolve(THEMES.dark, g))).toBeLessThan(0.1);
  });
});

describe('the two editor themes define the same semantic tokens', () => {
  it('every token the light theme changes, the dark one has a value for', () => {
    const light = block(":root[data-theme='light']");
    const missing = Object.keys(light).filter((k) => !(k in THEMES.dark));
    expect(missing).toEqual([]);
  });
});
