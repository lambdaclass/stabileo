import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Counts may only go down and a new file starts at zero; re-record with UPDATE_THEME_BASELINE=1. */

const SRC = fileURLToPath(new URL('../../../', import.meta.url));
const BASELINE = fileURLToPath(new URL('./theme-guards.baseline.json', import.meta.url));
const UNTHEMED = /\/(admin|__tests__)\//;

function files(dir: string, ext: RegExp): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...files(p, ext));
    else if (ext.test(name)) out.push(p);
  }
  return out;
}

const rel = (p: string) => relative(SRC, p);
const themed = (p: string) => !UNTHEMED.test(`/${rel(p)}`);

/** Literal colours in a component's styles, leaving out black shadows and scrims, which read on either ground, and the fallbacks of tokens. */
function styleLiterals(path: string): number {
  const text = readFileSync(path, 'utf8');
  const css = (path.endsWith('.svelte') ? [...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n') : text)
    .replace(/var\((--[\w-]+)\s*,\s*(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\))\s*\)/g, 'var($1)');
  return (css.match(/#[0-9a-fA-F]{3,8}\b|rgba?\((?!\s*0\s*,\s*0\s*,\s*0\s*[,)])[^)]*\)/g) ?? []).length;
}

/** Three.js colour numbers not passed through `ink3`, which the light theme would leave as they are. */
function sceneLiterals(path: string): number {
  return readFileSync(path, 'utf8').split('\n')
    .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))
    .reduce((n, l) => n + (l.replace(/ink3\(0x[0-9a-fA-F]{6}\)/g, '').match(/0x[0-9a-fA-F]{6}\b/g)?.length ?? 0), 0);
}

/** 2D contexts not handed straight to `themeCanvas`, nor taken with `themedContext`, so the light theme cannot reach their colours. */
function rawContextsIn(text: string): number {
  let n = 0;
  for (const m of text.matchAll(/\bgetContext\s*(?:\?\.\s*)?\(\s*(['"`])2d\1\s*[,)]/g)) {
    const before = text.slice(0, m.index).replace(/\s*\??\.\s*$/, '');
    const receiver = /([\w$.!?\])]+)$/.exec(before)?.[1] ?? '';
    const wrapped = new RegExp(`themeCanvas\\(\\s*${receiver.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`).test(before);
    if (!wrapped) n++;
  }
  return n;
}

const rawContexts = (path: string) => rawContextsIn(readFileSync(path, 'utf8'));

function census() {
  const styles: Record<string, number> = {};
  for (const p of [...files(join(SRC, 'components'), /\.(svelte|css)$/), ...files(join(SRC, 'styles'), /\.css$/), join(SRC, 'App.svelte')]) {
    if (!themed(p) || p.endsWith('tokens.css')) continue;
    const n = styleLiterals(p);
    if (n) styles[rel(p)] = n;
  }
  const scene: Record<string, number> = {};
  for (const dir of ['lib/three', 'lib/viewport3d']) {
    for (const p of files(join(SRC, dir), /\.ts$/)) {
      if (!themed(p)) continue;
      const n = sceneLiterals(p);
      if (n) scene[rel(p)] = n;
    }
  }
  const contexts: Record<string, number> = {};
  for (const p of [...files(join(SRC, 'components'), /\.svelte$/), ...files(join(SRC, 'lib'), /\.ts$/)]) {
    if (!themed(p)) continue;
    const n = rawContexts(p);
    if (n) contexts[rel(p)] = n;
  }
  return { styles, scene, contexts };
}

type Census = ReturnType<typeof census>;

describe('the raw-context census', () => {
  it('counts every way of asking for a 2D context, and none that goes through the theme', () => {
    expect(rawContextsIn(`const a = c.getContext('2d');`)).toBe(1);
    expect(rawContextsIn(`const a = c.getContext("2d");`)).toBe(1);
    expect(rawContextsIn(`const a = c.getContext('2d', { willReadFrequently: true });`)).toBe(1);
    expect(rawContextsIn(`const a = c.getContext( "2d" , opts);`)).toBe(1);
    expect(rawContextsIn(`const a = themeCanvas(c.getContext("2d")!);`)).toBe(0);
    expect(rawContextsIn(`const a = themeCanvas(\n  this.canvas.getContext('2d')!,\n);`)).toBe(0);
  });

  it('counts a call split across lines', () => {
    expect(rawContextsIn(`const a = c.getContext(\n  '2d',\n  { alpha: false },\n);`)).toBe(1);
    expect(rawContextsIn(`const a = c\n  .getContext('2d');`)).toBe(1);
    expect(rawContextsIn(`const a = c?.getContext(\n'2d');`)).toBe(1);
    expect(rawContextsIn(`const a = c.getContext ('2d');`)).toBe(1);
    expect(rawContextsIn(`const a = c.getContext\n  ('2d');`)).toBe(1);
    expect(rawContextsIn(`const a = c.getContext?.('2d');`)).toBe(1);
    expect(rawContextsIn(`const a = themeCanvas(c.getContext ('2d')!);`)).toBe(0);
    expect(rawContextsIn(`const a = themeCanvas(\n  c\n    .getContext(\n      '2d',\n    )!,\n);`)).toBe(0);
  });

  it('exempts only the call themeCanvas wraps, not a raw one beside it', () => {
    expect(rawContextsIn(`const a = themeCanvas(c.getContext('2d')!), b = d.getContext('2d');`)).toBe(1);
    expect(rawContextsIn(`const b = d.getContext('2d'); const a = themeCanvas(c.getContext('2d')!);`)).toBe(1);
    expect(rawContextsIn(`themeCanvas(x); const b = d.getContext('2d');`)).toBe(1);
    expect(rawContextsIn(`const n = themedContext(c); const b = d.getContext('2d');`)).toBe(1);
    expect(rawContextsIn(`const a = c.getContext('webgl2');`)).toBe(0);
    expect(rawContextsIn(`const a = c.getContext('2dx');`)).toBe(0);
  });
});

const stripComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, ' ');

const tokensCss = stripComments(readFileSync(join(SRC, 'styles/tokens.css'), 'utf8'));

function parseTokens(css: string): Tokens {
  const light = new Map<string, string>(), lightConditional = new Map<string, string[]>(), base = new Map<string, string[]>(), always = new Set<string>();
  const push = (m: Map<string, string[]>, k: string, v: string) => m.set(k, [...(m.get(k) ?? []), v]);
  const stack: Array<{ selector: string; body: number; children: Array<[number, number]> }> = [];
  let start = 0;
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (c === '{') { stack.push({ selector: css.slice(start, i).trim(), body: i + 1, children: [] }); start = i + 1; }
    else if (c === ';') start = i + 1;
    else if (c === '}') {
      const block = stack.pop();
      start = i + 1;
      if (!block) continue;
      stack.at(-1)?.children.push([block.body - 1, i + 1]);
      let own = '', at = block.body;
      for (const [from, to] of block.children) { own += css.slice(at, from) + ';'; at = to; }
      own += css.slice(at, i);
      const chain = [...stack.map((b) => b.selector), block.selector];
      const conditional = chain.some((sel) => sel.startsWith('@'));
      const selector = chain.filter((sel) => !sel.startsWith('@')).at(-1);
      const decls = [...own.matchAll(/(--[\w-]+)\s*:([^;}]*)/g)].map((m) => [m[1]!, m[2]!.trim()] as const);
      if (selector === ":root[data-theme='light']") for (const [k, v] of decls) { if (conditional) push(lightConditional, k, v); else { light.set(k, v); always.add(k); } }
      else if (selector === ':root') for (const [k, v] of decls) { push(base, k, v); if (!conditional) always.add(k); }
    }
  }
  return { light, lightConditional, base, conditional: new Set([...base.keys(), ...lightConditional.keys()].filter((k) => !always.has(k))) };
}

const CSS_WIDE = /^(?:initial|inherit|unset|revert|revert-layer)$/i;

type Tokens = { light: ReadonlyMap<string, string>; lightConditional?: ReadonlyMap<string, readonly string[]>; base: ReadonlyMap<string, readonly string[]>; conditional?: ReadonlySet<string> };
const TOKENS: Tokens = parseTokens(tokensCss);
const DARK_INK = /^--st-ink(?:-\d)?$/;

type VarRef = { name: string; fallback: string | null };

function varRefs(text: string): VarRef[] {
  const out: VarRef[] = [];
  const re = /\bvar\(/g;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    let depth = 1, i = re.lastIndex, comma = -1;
    for (; i < text.length && depth > 0; i++) {
      const c = text[i];
      if (c === '(') depth++;
      else if (c === ')') depth--;
      else if (c === ',' && depth === 1 && comma < 0) comma = i;
    }
    const end = depth === 0 ? i - 1 : text.length;
    const name = text.slice(re.lastIndex, comma < 0 ? end : comma).trim();
    out.push({ name, fallback: comma < 0 ? null : text.slice(comma + 1, end) });
    re.lastIndex = end;
  }
  return out;
}

function setsInitial(texts: readonly string[]): Set<string> {
  const out = new Set<string>();
  for (const t of texts.map(stripComments)) {
    for (const m of t.matchAll(/(--[\w-]+)\s*[:=]\s*["']?\s*(initial|unset|revert-layer|revert)\s*["']?\s*(?:!important\s*)?[;}"'\n]/gi)) out.add(m[1]!);
    for (const m of t.matchAll(/setProperty\(\s*['"`](--[\w-]+)['"`]\s*,\s*['"`]\s*(?:initial|unset|revert-layer|revert)\s*['"`]/gi)) out.add(m[1]!);
  }
  return out;
}

const referenced = (text: string): string[] => varRefs(text).flatMap((r) => [r.name, ...(r.fallback === null ? [] : referenced(r.fallback))]);

const valuesOf = (name: string, tokens: Tokens): readonly string[] => {
  const light = tokens.light.get(name);
  const also = tokens.lightConditional?.get(name) ?? [];
  return light !== undefined ? [light, ...also] : [...tokens.base.get(name) ?? [], ...also];
};

function inCycle(name: string, tokens: Tokens): boolean {
  const reached = new Set<string>();
  const stack = valuesOf(name, tokens).flatMap(referenced);
  while (stack.length) {
    const next = stack.pop()!;
    if (next === name) return true;
    if (reached.has(next)) continue;
    reached.add(next);
    stack.push(...valuesOf(next, tokens).flatMap(referenced));
  }
  return false;
}

function token(name: string, invalidated: ReadonlySet<string>, tokens: Tokens, seen: ReadonlySet<string>): { valid: boolean; dark: number } {
  if (invalidated.has(name) || seen.has(name) || inCycle(name, tokens)) return { valid: false, dark: 0 };
  const values = valuesOf(name, tokens);
  const inside = new Set([...seen, name]);
  return values.reduce<{ valid: boolean; dark: number }>((acc, value) => {
    if (value === '' || CSS_WIDE.test(value)) return { valid: false, dark: acc.dark };
    const r = read(value, invalidated, tokens, inside);
    return { valid: acc.valid && r.valid, dark: acc.dark + r.dark };
  }, { valid: values.length > 0 && !tokens.conditional?.has(name), dark: 0 });
}

function read(text: string, invalidated: ReadonlySet<string>, tokens: Tokens, seen: ReadonlySet<string>): { valid: boolean; dark: number } {
  return varRefs(text).reduce<{ valid: boolean; dark: number }>((acc, r) => {
    if (DARK_INK.test(r.name)) {
      const rest = r.fallback === null ? { valid: true, dark: 0 } : read(r.fallback, invalidated, tokens, seen);
      return { valid: acc.valid, dark: acc.dark + 1 + rest.dark };
    }
    const t = token(r.name, invalidated, tokens, seen);
    if (t.valid) return { valid: acc.valid, dark: acc.dark + t.dark };
    if (r.fallback === null) return { valid: false, dark: acc.dark + t.dark };
    const rest = read(r.fallback, invalidated, tokens, seen);
    return { valid: acc.valid && rest.valid, dark: acc.dark + t.dark + rest.dark };
  }, { valid: true, dark: 0 });
}

function darkInkIn(text: string, invalidated: ReadonlySet<string>, tokens: Tokens = TOKENS): number {
  return read(text, invalidated, tokens, new Set()).dark;
}

const componentInitials = () => setsInitial(files(SRC, /\.(svelte|css|ts)$/).filter((p) => themed(p) && !p.endsWith('styles/tokens.css')).map((p) => readFileSync(p, 'utf8')));

function darkInk(text: string, invalidated: ReadonlySet<string> = new Set(), tokens: Tokens = TOKENS): number {
  return darkInkIn(stripComments(text), invalidated, tokens);
}

describe('the dark ink guard', () => {
  it('finds --st-ink with spaces, with a fallback, and in a script\'s inline style', () => {
    expect(darkInk('a { color: var(--st-ink); }')).toBe(1);
    expect(darkInk('a { color: var( --st-ink ); }')).toBe(1);
    expect(darkInk('a { color: var(--st-ink, #000); }')).toBe(1);
    expect(darkInk('a { color: var(--st-ink-2,#111); }')).toBe(1);
    expect(darkInk("el.style.background = 'var(--st-ink-3)';")).toBe(1);
  });

  it('exempts a fallback only behind a token the light theme sets', () => {
    expect(TOKENS.light.get('--st-surface')).toBeTruthy();
    expect(darkInk('a { background: var(--st-surface, var(--st-ink)); }')).toBe(0);
    expect(darkInk('a { background: var( --st-surface , var( --st-ink-2 ) ); }')).toBe(0);
    expect(darkInk('a { background: var(--my-own, var(--st-ink)); }')).toBe(1);
    expect(TOKENS.light.has('--st-ink')).toBe(false);
    expect(darkInk('a { background: var(--st-ink, var(--st-ink-2)); }')).toBe(2);
  });

  it('a light token whose value depends on an undefined or cyclic token does not shield the fallback', () => {
    const tokens = (light: Record<string, string>, base: Record<string, string>): Tokens => ({ light: new Map(Object.entries(light)), base: new Map(Object.entries(base).map(([k, v]) => [k, [v]])) });
    const ref = 'a { background: var(--st-surface, var(--st-ink)); }';
    expect(darkInk(ref, new Set(), tokens({ '--st-surface': 'var(--missing)' }, {}))).toBe(1);
    expect(darkInk(ref, new Set(), tokens({ '--st-surface': 'var(--missing, #fff)' }, {}))).toBe(0);
    expect(darkInk(ref, new Set(), tokens({ '--st-surface': 'var(--st-a)', '--st-a': 'var(--st-surface)' }, {}))).toBe(1);
    expect(darkInk(ref, new Set(), tokens({ '--st-surface': 'var(--st-a)', '--st-a': 'var(--missing)' }, {}))).toBe(1);
    expect(darkInk(ref, new Set(), tokens({ '--st-surface': 'var(--base)' }, { '--base': '#fff' }))).toBe(0);
    expect(darkInk(ref, new Set(), tokens({ '--st-surface': 'var(--st-a)', '--st-a': '#fff' }, {}))).toBe(0);
  });

  it('a light token that refers to itself through a fallback is cyclic and shields nothing, without recursing forever', () => {
    const tokens = (light: Record<string, string>, base: Record<string, string>): Tokens => ({ light: new Map(Object.entries(light)), base: new Map(Object.entries(base).map(([k, v]) => [k, [v]])) });
    const ref = 'a { background: var(--st-surface, var(--st-ink)); }';
    expect(darkInk(ref, new Set(), tokens({ '--st-surface': 'var(--st-surface, #fff)' }, {}))).toBe(1);
    expect(darkInk(ref, new Set(), tokens({ '--st-surface': 'var(--st-a, #fff)', '--st-a': 'var(--st-b, #fff)', '--st-b': 'var(--st-surface, #fff)' }, {}))).toBe(1);
    expect(darkInk(ref, new Set(), tokens({ '--st-surface': 'var(--st-a, var(--st-a, #fff))', '--st-a': '#fff' }, {}))).toBe(0);
  });

  it('a light token aliasing a base token reads the base token\'s own value', () => {
    const tokens = (light: Record<string, string>, base: Record<string, string>): Tokens => ({ light: new Map(Object.entries(light)), base: new Map(Object.entries(base).map(([k, v]) => [k, [v]])) });
    const ref = 'a { background: var(--st-surface, var(--st-ink)); }';
    expect(darkInk(ref, new Set(), tokens({ '--st-surface': 'var(--base)' }, { '--base': 'var(--missing)' }))).toBe(1);
    expect(darkInk(ref, new Set(), tokens({ '--st-surface': 'var(--base)' }, { '--base': 'var(--base)' }))).toBe(1);
    expect(darkInk(ref, new Set(), tokens({ '--st-surface': 'var(--base)' }, { '--base': 'var(--st-ink)' }))).toBe(1);
    expect(darkInk(ref, new Set(), tokens({ '--st-surface': 'var(--base)' }, { '--base': 'var(--missing, #fff)' }))).toBe(0);
    expect(darkInk(ref, new Set(), tokens({ '--st-surface': 'var(--base)' }, {}))).toBe(1);
  });

  it('a token defined only inside a media query does not shield the fallback at the viewports it does not reach', () => {
    const ref = 'a { background: var(--st-surface, var(--st-ink)); }';
    expect(darkInk(ref, new Set(), parseTokens(':root { --x: 1px; }\n@media (min-width: 900px) {\n  :root { --st-surface: #fff; }\n}'))).toBe(1);
    expect(darkInk(ref, new Set(), parseTokens(':root { --st-surface: #fff; }\n@media (min-width: 900px) {\n  :root { --st-surface: #eee; }\n}'))).toBe(0);
    expect(darkInk(ref, new Set(), parseTokens(':root { --st-surface: #fff; }\n@media (min-width: 900px) {\n  :root { --st-surface: var(--st-ink); }\n}'))).toBe(1);
    expect(darkInk(ref, new Set(), parseTokens(":root { --x: 1px; }\n:root[data-theme='light'] { --st-surface: #fff; }"))).toBe(0);
  });

  it('a media query nested inside :root is as conditional as one around it', () => {
    const ref = 'a { background: var(--st-surface, var(--st-ink)); }';
    expect(darkInk(ref, new Set(), parseTokens(':root { --x: 1px; @media (min-width: 900px) { --st-surface: #fff; } }'))).toBe(1);
    expect(darkInk(ref, new Set(), parseTokens(':root { --st-surface: #fff; @media (min-width: 900px) { --st-surface: var(--st-ink); } }'))).toBe(1);
    expect(darkInk(ref, new Set(), parseTokens(':root { --st-surface: #fff; @media (min-width: 900px) { --st-surface: #eee; } }'))).toBe(0);
  });

  it('a light rule inside a media query is read: its dark ink counts, and it does not make the token unconditional', () => {
    const ref = 'a { background: var(--st-surface, #fff); }';
    expect(darkInk(ref, new Set(), parseTokens(":root[data-theme='light'] { --st-surface: #fff; }\n@media (min-width: 900px) { :root[data-theme='light'] { --st-surface: var(--st-ink); } }"))).toBe(1);
    expect(darkInk(ref, new Set(), parseTokens(":root[data-theme='light'] { --st-surface: #fff; @media (min-width: 900px) { --st-surface: var(--st-ink-2); } }"))).toBe(1);
    expect(darkInk(ref, new Set(), parseTokens(":root[data-theme='light'] { --st-surface: #fff; }\n@media (min-width: 900px) { :root[data-theme='light'] { --st-surface: #eee; } }"))).toBe(0);
    expect(darkInk('a { background: var(--st-surface, var(--st-ink)); }', new Set(), parseTokens(":root { --x: 1px; }\n@media (min-width: 900px) { :root[data-theme='light'] { --st-surface: #fff; } }"))).toBe(1);
  });

  it('a valid token that resolves to dark ink is dark ink, and its fallback is never read', () => {
    const tokens = (light: Record<string, string>, base: Record<string, string>): Tokens => ({ light: new Map(Object.entries(light)), base: new Map(Object.entries(base).map(([k, v]) => [k, [v]])) });
    expect(darkInk('a { background: var(--st-surface); }', new Set(), tokens({ '--st-surface': 'var(--base, #fff)' }, { '--base': 'var(--st-ink)' }))).toBe(1);
    expect(darkInk('a { background: var(--base, #fff); }', new Set(), tokens({}, { '--base': 'var(--st-ink)' }))).toBe(1);
    expect(darkInk('a { background: var(--base, #fff); }', new Set(), tokens({}, { '--base': '#000' }))).toBe(0);
    expect(darkInk('a { background: var(--st-surface, var(--st-ink)); }', new Set(), tokens({ '--st-surface': 'var(--st-ink-2)' }, {}))).toBe(1);
    expect(darkInk('a { background: var(--base, var(--st-ink-3)); }', new Set(), tokens({}, { '--base': 'var(--st-ink)' }))).toBe(1);
  });

  it('does not read another token that starts the same', () => {
    expect(darkInk('a { color: var(--st-inkwell); border: var(--st-ink-strong); }')).toBe(0);
  });

  it('reads a reference with comments inside it, and not one that is wholly a comment', () => {
    expect(darkInk('a { color: var(/* colour */ --st-ink); }')).toBe(1);
    expect(darkInk('a { color: var(--st-ink /* dark */, #000); }')).toBe(1);
    expect(darkInk('a { background: var(--st-surface /* light */, /* x */ var( /* y */ --st-ink-2)); }')).toBe(0);
    expect(darkInk('a { background: var(--my-own /* x */, var(/* y */--st-ink)); }')).toBe(1);
    expect(darkInk('/* a { color: var(--st-ink); } */ a { color: var(--st-surface); }')).toBe(0);
    expect(darkInk('a { background: var(--st-surface, var(--x, var(--st-ink))); }')).toBe(0);
    expect(darkInk('a { background: var(--my-own, var(--x, var(--st-ink))); }')).toBe(1);
  });

  it('exempts a fallback only behind a token whose light value is valid and that no component sets to initial', () => {
    expect(darkInk('a { background: var(--st-surface, var(--st-ink)); }', new Set(['--st-surface']))).toBe(1);
    expect(setsInitial(['.x { --st-surface: initial; }', '.y { --st-text: /* c */ initial }', '<div style="--st-bg: initial">', 'el.style.setProperty(\'--st-accent\', \'initial\')', '.z { --st-border: #fff; }'])).toEqual(new Set(['--st-surface', '--st-text', '--st-bg', '--st-accent']));
    expect([...TOKENS.light].filter(([, v]) => v === '' || CSS_WIDE.test(v))).toEqual([]);
    expect([...componentInitials()].filter((n) => TOKENS.light.has(n))).toEqual([]);
  });
});

const updating = process.env.UPDATE_THEME_BASELINE === '1';

describe('new code follows the theme, in the editor and on the public pages', () => {
  const now = census();
  if (updating) writeFileSync(BASELINE, `${JSON.stringify(now, null, 1)}\n`);
  const base = JSON.parse(readFileSync(BASELINE, 'utf8')) as Census;

  it('the baseline is checked, not rewritten, in this run', () => {
    expect(updating, 'the baseline was re-recorded; run again without UPDATE_THEME_BASELINE to check it').toBe(false);
  });

  const grew = (kind: keyof Census) => Object.entries(now[kind])
    .filter(([f, n]) => n > (base[kind][f] ?? 0))
    .map(([f, n]) => `${f}: ${base[kind][f] ?? 0} → ${n}`);

  it('components read colour tokens instead of writing colours', () => {
    expect(grew('styles'), 'use var(--st-…) from styles/tokens.css, or on a public page the ground variables (--bg, --fg, --fg-2, --hair, --card) and --lp-*; a colour literal stays the same in both themes').toEqual([]);
  });

  it('3D colours go through ink3 or the shared palette', () => {
    expect(grew('scene'), 'wrap a Three.js colour in ink3(…) from lib/theme/ink, or add it to COLORS').toEqual([]);
  });

  it('2D canvases are themed', () => {
    expect(grew('contexts'), 'take the context with themedContext(canvas) from lib/theme/ink').toEqual([]);
  });
  it('no component paints with the dark ink palette, which has no light value', () => {
    const initials = componentInitials();
    const raw = files(SRC, /\.(svelte|css|ts)$/).filter((p) => themed(p) && !p.endsWith('styles/tokens.css'))
      .filter((p) => darkInk(readFileSync(p, 'utf8'), initials) > 0)
      .map(rel);
    expect(raw, 'use --st-bg or --st-surface…, which styles/tokens.css gives a value in each theme').toEqual([]);
  });
});

describe('a context kept across draws is taken again after a theme switch', () => {
  const callers = [...files(join(SRC, 'components'), /\.svelte$/), ...files(join(SRC, 'lib'), /\.ts$/)]
    .filter((p) => themed(p) && !p.endsWith('theme/ink.ts') && /\bthemeCanvas\(/.test(readFileSync(p, 'utf8')))
    .map(rel);

  it('only the 2D viewport keeps a themed context; every other caller takes it per draw with themedContext', () => {
    expect(callers).toEqual(['components/Viewport.svelte']);
    expect(readFileSync(join(SRC, 'components/Viewport.svelte'), 'utf8')).toMatch(/onMount\(\(\) => \{[^]*?ctx = themeCanvas\(canvas\.getContext\('2d'\)!\);/);
  });

  it('the 2D viewport remounts under the painted theme, after the ink theme is set', () => {
    const app = readFileSync(join(SRC, 'App.svelte'), 'utf8');
    expect(app).toMatch(/\{#key paintedTheme\}\s*\{#if !uiStore\.is3DWorkspace\}\s*<Viewport \/>/);
    expect(app).toMatch(/function paintTheme\([^)]*\): void \{\s*setInkTheme\(/);
    expect(app).toMatch(/paintTheme\(t\);\s*paintedTheme = t;/);
  });
});
