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

const WHITE_LABEL = /(^|[\s;{])color\s*:\s*(?:white|#fff|#ffffff|var\(--st-text-on-accent\))\s*(?=;|\}|$)/i;
const STATE = /:(?:hover|focus-visible|focus|active)\b|:not\([^)]*\)/g;

export function whiteLabelGrounds(css: string): string[] {
  const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]*)\{([^{}]*)\}/g)].map((m) => ({
    selectors: m[1].split(',').map((x) => x.trim()).filter(Boolean),
    body: m[2],
  }));
  const whiteBases = new Set(rules.filter((r) => WHITE_LABEL.test(r.body)).flatMap((r) => r.selectors.map((x) => x.replace(STATE, ''))));
  const out: string[] = [];
  for (const { selectors, body } of rules) {
    const ownColours = [...body.matchAll(/(?:^|[\s;{])color\s*:\s*([^;}]*)/g)].map((m) => m[1].trim());
    const white = ownColours.length ? WHITE_LABEL.test(`{color: ${ownColours[ownColours.length - 1]}}`) : selectors.some((x) => whiteBases.has(x.replace(STATE, '')));
    const overrides = [...body.matchAll(/--st-text-on-accent\s*:\s*([^;}]*)/g)].map((m) => m[1].trim());
    if (overrides.length) out.push(...overrides.map((v) => `--st-text-on-accent: ${v}`));
    if (!white) continue;
    for (const bg of body.matchAll(/background(?:-color)?\s*:([^;}]*)/g)) {
      for (const v of bg[1].matchAll(/var\((--st-[\w-]+)/g)) out.push(v[1]);
    }
  }
  return out;
}

function onAccentGrounds(): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  const sheets = readdirSync(join(SRC, 'styles')).filter((n) => n.endsWith('.css') && n !== 'tokens.css').map((n) => join(SRC, 'styles', n));
  for (const p of [join(SRC, 'App.svelte'), ...svelteFiles(join(SRC, 'components')), ...sheets]) {
    const text = readFileSync(p, 'utf8');
    const css = p.endsWith('.css') ? text : [...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
    for (const g of whiteLabelGrounds(css)) out.push([relative(SRC, p), g]);
  }
  return out;
}

function groundContrast(vars: Record<string, string>, g: string): number {
  if (g.startsWith('--st-text-on-accent:')) return 0;
  const ground = resolve(vars, g);
  if (!/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(ground)) return 0;
  return Math.min(contrast('#ffffff', ground), contrast(resolve(vars, '--st-text-on-accent'), ground));
}

describe('the white-label scan', () => {
  it('finds a white label on the accent, in its own rule or inherited by a state rule', () => {
    expect(whiteLabelGrounds('.a { background: var(--st-accent); color: white; }')).toEqual(['--st-accent']);
    expect(whiteLabelGrounds('.a { background: var(--st-accent, #4a90d9); color: #fff; }')).toEqual(['--st-accent']);
    expect(whiteLabelGrounds('.a { background: color-mix(in srgb, var(--st-accent) 85%, #000); color: #FFFFFF; }')).toEqual(['--st-accent']);
    expect(whiteLabelGrounds('.a { background: var(--st-accent-fill); color: var(--st-text-on-accent); }')).toEqual(['--st-accent-fill']);
    expect(whiteLabelGrounds('.a { color: white; background: none; }\n.a:hover:not(:disabled) { background: var(--st-danger); }')).toEqual(['--st-danger']);
    expect(whiteLabelGrounds('.a { background: var(--st-accent-fill); color: var(--st-text-on-accent); color: white; }')).toEqual(['--st-accent-fill']);
  });

  it('reports a cascade override of the label colour', () => {
    expect(whiteLabelGrounds('.a { --st-text-on-accent: white; }')).toEqual(['--st-text-on-accent: white']);
  });

  it('leaves out labels in another colour and states that set their own', () => {
    expect(whiteLabelGrounds('.a { background: var(--st-accent); color: var(--st-text); }')).toEqual([]);
    expect(whiteLabelGrounds('.a { color: white; }\n.a:hover { background: var(--st-surface); color: var(--st-text); }')).toEqual([]);
    expect(whiteLabelGrounds('.a { background: var(--st-accent); border-color: white; }')).toEqual([]);
  });
});

describe.each(Object.entries(THEMES))('white-on-colour labels in the %s editor theme', (_, vars) => {
  it('a white label clears 4.5:1 on every ground a component paints under it', () => {
    const grounds = onAccentGrounds();
    expect(grounds.length).toBeGreaterThan(20);
    const low = grounds
      .map(([file, g]) => ({ file, g, r: groundContrast(vars, g) }))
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
