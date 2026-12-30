/**
 * Colours written for the dark ground, carried to the light one. Greys and dark fills swap their
 * lightness, so a white label turns near-black and a navy box turns pale; bright hues darken enough
 * to read on white. In the dark theme every colour passes through untouched.
 */

let light = false;
const CACHE_MAX = 4096;
const cache = new Map<string, string>();
const cacheHex = new Map<number, number>();

export function setInkTheme(isLight: boolean): void {
  if (light === isLight) return;
  light = isLight;
  cache.clear();
  cacheHex.clear();
}

export const inkIsLight = (): boolean => light;

type Rgba = [number, number, number, number];

function parse(c: string): Rgba | null {
  const s = c.trim();
  if (s[0] === '#') {
    let h = s.slice(1);
    if (h.length === 3 || h.length === 4) h = [...h].map((x) => x + x).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    const n = (i: number) => parseInt(h.slice(i, i + 2), 16);
    return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1];
  }
  const m = /^rgba?\(([^)]+)\)$/i.exec(s);
  if (!m) return NAMED[s.toLowerCase()] ?? null;
  const parts = m[1].split(/[\s,/]+/).filter(Boolean);
  if (parts.length < 3 || parts.length > 4) return null;
  const channel = (v: string) => (v.endsWith('%') ? Number(v.slice(0, -1)) * 2.55 : Number(v));
  const alpha = (v: string) => (v.endsWith('%') ? Number(v.slice(0, -1)) / 100 : Number(v));
  const out: Rgba = [channel(parts[0]), channel(parts[1]), channel(parts[2]), parts[3] === undefined ? 1 : alpha(parts[3])];
  if (out.some((v) => Number.isNaN(v))) return null;
  return [...out.slice(0, 3).map((v) => Math.min(255, Math.max(0, v))), Math.min(1, Math.max(0, out[3]))] as Rgba;
}

const NAMED: Record<string, Rgba> = {
  white: [255, 255, 255, 1],
  black: [0, 0, 0, 1],
};

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
}

const MAX_HUE_LUMINANCE = 0.25;

function luminance([r, g, b]: [number, number, number]): number {
  const lin = (v: number) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** Greys and dark fills swap their lightness rather than darken, so they come out pale. */
export function toLight([r, g, b, a]: Rgba): Rgba {
  const [h, s, l] = rgbToHsl(r, g, b);
  let nl = l;
  if (s < 0.22 || l < 0.3) nl = Math.min(0.94, Math.max(0.1, 1.02 - l));
  else {
    nl = Math.min(l, 0.42);
    while (nl > 0.1 && luminance(hslToRgb(h, s, nl)) > MAX_HUE_LUMINANCE) nl -= 0.01;
  }
  const [nr, ng, nb] = hslToRgb(h, s, nl);
  return [Math.round(nr), Math.round(ng), Math.round(nb), a];
}

const fmt = ([r, g, b, a]: Rgba) => (a === 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${a})`);

export function ink(c: string): string {
  if (!light) return c;
  const hit = cache.get(c);
  if (hit) return hit;
  const p = parse(c);
  const out = p ? fmt(toLight(p)) : c;
  if (cache.size >= CACHE_MAX) cache.clear();
  cache.set(c, out);
  return out;
}

export function ink3(hex: number): number {
  if (!light) return hex;
  const hit = cacheHex.get(hex);
  if (hit !== undefined) return hit;
  const [r, g, b] = toLight([(hex >> 16) & 255, (hex >> 8) & 255, hex & 255, 1]);
  const out = (r << 16) | (g << 8) | b;
  cacheHex.set(hex, out);
  return out;
}

const STYLE_PROPS = ['fillStyle', 'strokeStyle', 'shadowColor'] as const;
type StyleProp = (typeof STYLE_PROPS)[number];
type Authored = Map<StyleProp, { given: string; shown: unknown }>;
const themed = new WeakSet<CanvasRenderingContext2D>();

function accessor(obj: object, prop: string): PropertyDescriptor | undefined {
  for (let o = Object.getPrototypeOf(obj); o; o = Object.getPrototypeOf(o)) {
    const d = Object.getOwnPropertyDescriptor(o, prop);
    if (d) return d.get && d.set ? d : undefined;
  }
  return undefined;
}

/**
 * In the light theme, every colour this context is given passes through `ink`, so drawing code keeps
 * writing the dark palette. Gradients and patterns pass untouched. In the dark theme the context is
 * returned as it is; a context taken in dark and kept across a switch to light is never converted.
 */
export function themeCanvas(ctx: CanvasRenderingContext2D): CanvasRenderingContext2D {
  if (!light || themed.has(ctx)) return ctx;
  themed.add(ctx);
  let authored: Authored = new Map();
  const saved: Authored[] = [];
  const forget = () => { authored = new Map(); saved.length = 0; };
  for (const prop of STYLE_PROPS) {
    const d = accessor(ctx, prop);
    if (!d) continue;
    const { get, set } = d as Required<Pick<PropertyDescriptor, 'get' | 'set'>>;
    Object.defineProperty(ctx, prop, {
      configurable: true,
      get() {
        const shown = get.call(this);
        const a = authored.get(prop);
        return a && a.shown === shown ? a.given : shown;
      },
      set(v: unknown) {
        set.call(this, typeof v === 'string' ? ink(v) : v);
        if (typeof v === 'string') authored.set(prop, { given: v, shown: get.call(this) });
        else authored.delete(prop);
      },
    });
  }
  const { save, restore } = ctx;
  ctx.save = function () { saved.push(new Map(authored)); save.call(this); };
  ctx.restore = function () { restore.call(this); const top = saved.pop(); if (top) authored = top; };
  if (typeof ctx.reset === 'function') {
    const { reset } = ctx;
    ctx.reset = function () { reset.call(this); forget(); };
  }
  const canvas = ctx.canvas as object | undefined;
  for (const dim of canvas ? ['width', 'height'] : []) {
    const d = accessor(canvas!, dim);
    if (!d) continue;
    const { get, set } = d as Required<Pick<PropertyDescriptor, 'get' | 'set'>>;
    Object.defineProperty(canvas, dim, {
      configurable: true,
      get() { return get.call(this); },
      set(v: unknown) { set.call(this, v); forget(); },
    });
  }
  const el = canvas as Partial<Pick<Element, 'setAttribute' | 'removeAttribute' | 'hasAttribute'>> | undefined;
  const sizing = (name: unknown) => /^(?:width|height)$/i.test(String(name));
  if (typeof el?.setAttribute === 'function') {
    const { setAttribute } = el;
    el.setAttribute = function (name: string, value: string) { setAttribute.call(this, name, value); if (sizing(name)) forget(); };
  }
  if (typeof el?.removeAttribute === 'function') {
    const { removeAttribute } = el;
    el.removeAttribute = function (name: string) {
      const present = typeof this.hasAttribute !== 'function' || this.hasAttribute(name);
      removeAttribute.call(this, name);
      if (sizing(name) && present) forget();
    };
  }
  return ctx;
}

/** A token for drawing on a themed context: in light it gives `dark`, which the context converts, rather than the light value it would convert again. */
export function canvasToken(el: Element, name: string, dark: string): string {
  if (light) return dark;
  return getComputedStyle(el).getPropertyValue(name).trim() || dark;
}

export function themedContext(canvas: HTMLCanvasElement, plain = false, settings?: CanvasRenderingContext2DSettings): CanvasRenderingContext2D | null {
  const ctx = canvas.getContext('2d', settings);
  return ctx && !plain ? themeCanvas(ctx) : ctx;
}

/** For colours already right for the theme on screen (read from CSS tokens), and for white masks tinted later. */
export const plainContext = (canvas: HTMLCanvasElement, settings?: CanvasRenderingContext2DSettings) => themedContext(canvas, true, settings);
