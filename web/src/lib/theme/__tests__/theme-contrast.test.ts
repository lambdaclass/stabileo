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

const STATUS_TEXT = ['--st-green-text', '--st-blue-text', '--st-red-text', '--st-amber-text', '--st-ok', '--st-info', '--st-interactive', '--st-danger', '--st-warn'];

describe.each(Object.entries(THEMES))('the %s theme reads on its own grounds', (_, vars) => {
  it.each(STATUS_TEXT)('%s clears 4.5:1 as small text on every ground', (token) => {
    const low = GROUNDS.map((g) => ({ g, r: contrast(resolve(vars, token), resolve(vars, g)) })).filter(({ r }) => r < 4.5);
    expect(low.map(({ g, r }) => `${g} ${r.toFixed(2)}`)).toEqual([]);
  });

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

const WHITE_LABEL = /^(?:white|#fff|#ffffff|var\(--st-text-on-accent(?:\s*,[^)]*)?\))$/i;
const STATE = /:(?:hover|focus-visible|focus|active)\b|:not\([^)]*\)/g;

type Paint = { selector: string; ground: string; label: string };

const declared = (body: string, prop: RegExp) =>
  [...body.matchAll(new RegExp(`(?:^|[\\s;{])${prop.source}\\s*:\\s*([^;}]*)`, 'g'))].map((m) => m[1].replace(/!important/i, '').trim());

const unscoped = (sel: string) => sel.replace(/:global\(((?:[^()]|\([^()]*\))*)\)/g, '$1');
const compounds = (sel: string) => unscoped(sel).replace(STATE, '').trim().split(/\s*[>+~]\s*|\s+/);
const states = (sel: string): string[] => unscoped(sel).match(STATE) ?? [];
const simple = (compound: string) => compound.match(/[.#]?[\w-]+|\[[^\]]*\]|::?[\w-]+/g) ?? [];

function narrows(sel: string, general: string): boolean {
  const [a, b] = [compounds(sel), compounds(general)];
  if (a.length !== b.length || a.slice(0, -1).join(' ') !== b.slice(0, -1).join(' ')) return false;
  const own = new Set(simple(a[a.length - 1]));
  return simple(b[b.length - 1]).every((x) => own.has(x));
}

const specificity = (sel: string) =>
  (unscoped(sel).match(/#[\w-]+|\.[\w-]+|\[[^\]]*\]|:(?!not\b)[\w-]+/g) ?? []).reduce((n, x) => n + (x.startsWith('#') ? 100 : 1), 0);

function splitTop(v: string): string[] {
  const out: string[] = [];
  let depth = 0, cur = '';
  for (const ch of v) {
    if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; continue; }
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    cur += ch;
  }
  return [...out, cur.trim()];
}

function groundsOf(value: string): string[] {
  const v = value.trim();
  const token = /^var\((--st-[\w-]+)(?:\s*,[^()]*(?:\([^()]*\))?[^()]*)?\)$/.exec(v);
  if (token) return [token[1]];
  const gradient = /^(?:repeating-)?linear-gradient\((.*)\)$/s.exec(v);
  if (gradient) {
    const stops = splitTop(gradient[1]).filter((x) => !/^(?:to\s|[-\d.]+(?:deg|turn|rad)\b)/.test(x));
    const colours = new Set(stops.map((x) => groundsOf(x.replace(/\s+[-\d.]+%?(?:\s+[-\d.]+%?)?$/, '')).join()));
    return colours.size === 1 ? [...colours] : [v];
  }
  return [v];
}

function opaque(vars: Record<string, string>, c: string, depth = 0): string | null {
  const v = c.trim().toLowerCase();
  if (depth > 8) return null;
  if (v.startsWith('--st-')) return vars[v] ? opaque(vars, vars[v], depth + 1) : null;
  const token = /^var\((--st-[\w-]+)/.exec(v);
  if (token) return opaque(vars, token[1], depth + 1);
  if (v === 'white') return '#ffffff';
  if (v === 'black') return '#000000';
  if (/^#[0-9a-f]{3}$|^#[0-9a-f]{6}$/.test(v)) return v;
  if (/^#[0-9a-f]{6}ff$/.test(v)) return v.slice(0, 7);
  const fn = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)\s*(?:[,/]\s*([\d.]+%?))?\s*\)$/.exec(v);
  if (fn && (fn[4] === undefined || parseFloat(fn[4]) === (fn[4].endsWith('%') ? 100 : 1))) {
    return `#${fn.slice(1, 4).map((x) => Number(x).toString(16).padStart(2, '0')).join('')}`;
  }
  return null;
}

function whiteLabelGrounds(css: string): Paint[] {
  const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]*)\{([^{}]*)\}/g)].flatMap((m, order) =>
    m[1].split(',').map((x) => x.trim()).filter((x) => x && !x.startsWith('@')).map((selector) => {
      const colours = declared(m[2], /color/);
      return {
        selector,
        order,
        body: m[2],
        label: colours.length ? colours[colours.length - 1] : null,
        grounds: declared(m[2], /background(?:-color)?/).flatMap(groundsOf),
      };
    }),
  );
  const out: Paint[] = [];
  for (const r of rules) {
    for (const v of declared(r.body, /--st-text-on-accent/)) out.push({ selector: r.selector, ground: '--st-text-on-accent', label: v });
  }
  type Rule = (typeof rules)[number];
  const related = (a: string, b: string) => narrows(a, b) || narrows(b, a);
  const beats = (a: Rule, b: Rule) => specificity(a.selector) > specificity(b.selector) || (specificity(a.selector) === specificity(b.selector) && a.order > b.order);
  const white = (r: Rule) => !!r.label && WHITE_LABEL.test(r.label);
  for (const r of rules) {
    if (!r.grounds.length) continue;
    const label = r.label ?? rules.find((f) => f !== r && white(f) && related(r.selector, f.selector) && (!f.grounds.length || beats(r, f)))?.label;
    if (label && WHITE_LABEL.test(label)) for (const ground of r.grounds) out.push({ selector: r.selector, ground, label });
  }
  for (const r of rules) {
    if (r.grounds.length || !r.label || WHITE_LABEL.test(r.label)) continue;
    for (const f of rules) {
      if (f === r || !f.grounds.length || !white(f) || !narrows(f.selector, r.selector) || !beats(r, f)) continue;
      const restored = rules.some((g) => white(g) && narrows(g.selector, f.selector) && states(r.selector).every((x) => states(g.selector).includes(x)) && beats(g, r));
      if (restored) continue;
      for (const ground of f.grounds) out.push({ selector: r.selector, ground, label: r.label });
    }
  }
  for (const r of rules) {
    if (r.grounds.length || !white(r)) continue;
    for (const f of rules) {
      if (!f.grounds.length || !f.label || white(f) || !narrows(r.selector, f.selector) || !beats(r, f)) continue;
      if (rules.some((g) => g !== f && g.grounds.length && narrows(r.selector, g.selector) && beats(g, f))) continue;
      for (const ground of f.grounds) out.push({ selector: r.selector, ground, label: r.label! });
    }
  }
  return out;
}

const grounds = (css: string) => whiteLabelGrounds(css).map((p) => (WHITE_LABEL.test(p.label) ? p.ground : `${p.ground} under ${p.label}`));

function onAccentGrounds(): Array<[string, Paint]> {
  const out: Array<[string, Paint]> = [];
  const sheets = readdirSync(join(SRC, 'styles')).filter((n) => n.endsWith('.css') && n !== 'tokens.css').map((n) => join(SRC, 'styles', n));
  for (const p of [join(SRC, 'App.svelte'), ...svelteFiles(join(SRC, 'components')), ...sheets]) {
    const text = readFileSync(p, 'utf8');
    const css = p.endsWith('.css') ? text : [...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
    for (const g of whiteLabelGrounds(css)) out.push([relative(SRC, p), g]);
  }
  return out;
}

function labelContrast(vars: Record<string, string>, { ground, label }: Paint): number {
  if (ground === '--st-text-on-accent') return 0;
  const g = opaque(vars, ground);
  if (!g) return 0;
  const labels = WHITE_LABEL.test(label) ? ['#ffffff', opaque(vars, '--st-text-on-accent')] : [opaque(vars, label)];
  return Math.min(...labels.map((l) => (l ? contrast(l, g) : 0)));
}

describe('the white-label scan', () => {
  it('finds a white label on the accent, in its own rule or inherited by a state rule', () => {
    expect(grounds('.a { background: var(--st-accent); color: white; }')).toEqual(['--st-accent']);
    expect(grounds('.a { background: var(--st-accent, #4a90d9); color: #fff; }')).toEqual(['--st-accent']);
    expect(grounds('.a { background: var(--st-accent-fill); color: var(--st-text-on-accent); }')).toEqual(['--st-accent-fill']);
    expect(grounds('.a { color: white; background: var(--st-surface); }\n.a:hover:not(:disabled) { background: var(--st-danger); }')).toEqual(['--st-surface', '--st-danger']);
    expect(grounds('.a { background: var(--st-accent-fill); color: var(--st-text-on-accent); color: white; }')).toEqual(['--st-accent-fill']);
  });

  it('reads the fallback and !important forms of a white label', () => {
    expect(grounds('.a { background: var(--st-accent-fill); color: var(--st-text-on-accent, #fff); }')).toEqual(['--st-accent-fill']);
    expect(grounds('.a { background: var(--st-accent-fill) !important; color: #fff !important; }')).toEqual(['--st-accent-fill']);
  });

  it('keeps literal grounds, and grounds it cannot resolve, for the contrast check', () => {
    expect(grounds('.a { background: #ff6b6b; color: white; }')).toEqual(['#ff6b6b']);
    expect(grounds('.a { color: white; }\n.a:hover { background: #ff6b6b; }')).toEqual(['#ff6b6b']);
    expect(grounds('.btn { background: #ff6b6b; color: black; }\n.btn.primary { color: white; }')).toEqual(['#ff6b6b']);
    expect(grounds('.btn { background: #ff6b6b; color: black; }\n.btn.primary { color: white; }\n.btn.primary { background: var(--st-accent-fill); }')).toEqual(['--st-accent-fill']);
    expect(grounds('.a { background: color-mix(in srgb, var(--st-accent) 85%, #000); color: #FFFFFF; }')).toEqual(['color-mix(in srgb, var(--st-accent) 85%, #000)']);
    expect(grounds('.a { background: linear-gradient(135deg, var(--st-accent-fill) 0%, var(--st-accent-fill) 100%); color: white; }')).toEqual(['--st-accent-fill']);
    expect(grounds('.a { background: linear-gradient(135deg, var(--st-accent-fill), var(--st-danger)); color: white; }')).toHaveLength(1);
    expect(grounds('.a { background: transparent; color: white; }')).toEqual(['transparent']);
  });

  it('follows a white label onto a state rule written with a different selector', () => {
    expect(grounds('.btn.primary { background: var(--st-accent-fill); color: white; }\n.btn:hover { background: var(--st-surface-3); }')).toEqual(['--st-accent-fill', '--st-surface-3']);
    expect(grounds('.btn { color: white; background: var(--st-accent-fill); }\n.btn.active { background: var(--st-surface-3); }')).toEqual(['--st-accent-fill', '--st-surface-3']);
  });

  it('reports a state rule that recolours the label over a white-label ground', () => {
    expect(grounds('.b.primary { background: var(--st-accent-fill); color: var(--st-text-on-accent); }\n.b:hover:not(:disabled) { color: var(--st-text); }'))
      .toEqual(['--st-accent-fill', '--st-accent-fill under var(--st-text)']);
    expect(grounds('.b.primary { background: var(--st-accent-fill); color: white; }\n.b { color: var(--st-text); }')).toEqual(['--st-accent-fill']);
    expect(grounds('.b:hover { color: var(--st-text); }\n.b.on { background: var(--st-accent-fill); color: white; }')).toEqual(['--st-accent-fill']);
    expect(grounds('.b.primary { background: var(--st-accent-fill); color: white; }\n.b:hover:not(:disabled) { color: var(--st-text); }\n.b.primary:hover:not(:disabled) { background: var(--st-accent-fill-hover); color: white; }'))
      .toEqual(['--st-accent-fill', '--st-accent-fill-hover']);
  });

  it('reports a cascade override of the label colour', () => {
    expect(grounds('.a { --st-text-on-accent: white; }')).toEqual(['--st-text-on-accent']);
    expect(labelContrast(THEMES.dark, { selector: '.a', ground: '--st-text-on-accent', label: 'white' })).toBe(0);
  });

  it('leaves out labels in another colour and states that set their own', () => {
    expect(grounds('.a { background: var(--st-accent); color: var(--st-text); }')).toEqual([]);
    expect(grounds('.a { color: white; }\n.a:hover { background: var(--st-surface); color: var(--st-text); }')).toEqual([]);
    expect(grounds('.a { background: var(--st-accent); border-color: white; }')).toEqual([]);
  });
});

describe('ground resolution', () => {
  it('resolves opaque tokens and literals and refuses translucent or mixed grounds', () => {
    const vars = THEMES.dark;
    const fails = (ground: string) => labelContrast(vars, { selector: '.a', ground, label: 'white' });
    expect(fails('#ff6b6b')).toBeCloseTo(contrast('#ffffff', '#ff6b6b'), 5);
    expect(fails('#ff6b6b')).toBeLessThan(4.5);
    expect(fails('rgb(176, 23, 74)')).toBeCloseTo(contrast('#ffffff', '#b0174a'), 5);
    expect(fails('--st-accent-fill')).toBeGreaterThan(4.5);
    for (const g of ['color-mix(in srgb, var(--st-accent) 85%, #000)', 'transparent', 'none', 'rgba(0, 0, 0, 0.5)', '--st-hair-strong', 'linear-gradient(red, blue)']) expect(fails(g), g).toBe(0);
  });
});

describe.each(Object.entries(THEMES))('white-on-colour labels in the %s editor theme', (_, vars) => {
  it('a white label clears 4.5:1 on every ground a component paints under it', () => {
    const paints = onAccentGrounds();
    expect(paints.length).toBeGreaterThan(20);
    const low = paints
      .map(([file, p]) => ({ file, p, r: labelContrast(vars, p) }))
      .filter(({ r }) => r < 4.5);
    expect(low.map(({ file, p, r }) => `${file} ${p.selector} ${p.ground} under ${p.label} ${r.toFixed(2)}`)).toEqual([]);
  });

  it('a destructive button paints the danger fill, not the accent', () => {
    const destructive = onAccentGrounds().filter(([, p]) => /danger|delete/.test(p.selector));
    expect(destructive.map(([file, p]) => `${file} ${p.selector}`)).toEqual(expect.arrayContaining([
      'components/floating-tools/SelectedEntityPanel.svelte .ft-load-delete',
      'components/property/NodeDetails.svelte .btn-danger',
      'components/property/ElementDetails.svelte .btn-danger',
    ]));
    expect(destructive.filter(([, p]) => !/^--st-danger-fill(?:-hover)?$/.test(p.ground)).map(([file, p]) => `${file} ${p.selector} ${p.ground}`)).toEqual([]);
  });

  it('--st-text-on-accent clears 4.5:1 on the filled accent and its hover', () => {
    for (const g of ['--st-accent-fill', '--st-accent-fill-hover', '--st-danger-fill', '--st-danger-fill-hover']) {
      expect(contrast(resolve(vars, '--st-text-on-accent'), resolve(vars, g)), g).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('the danger fill', () => {
  const hue = (c: string) => {
    const [r, g, b] = rgb(c).map((v) => v / 255);
    const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
    const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return (h * 60 + 360) % 360;
  };
  it.each(Object.entries(THEMES))('reads apart from the accent fill in the %s theme', (_, vars) => {
    const [danger, accent] = [resolve(vars, '--st-danger-fill'), resolve(vars, '--st-accent-fill')];
    const apart = Math.abs(hue(danger) - hue(accent));
    expect(Math.min(apart, 360 - apart)).toBeGreaterThanOrEqual(20);
    expect(lum(resolve(vars, '--st-danger-fill-hover'))).toBeLessThan(lum(danger));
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
