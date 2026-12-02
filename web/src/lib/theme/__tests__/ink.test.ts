import { describe, it, expect, afterEach, vi } from 'vitest';
import { canvasToken, ink, ink3, setInkTheme, themeCanvas, themedContext } from '../ink';

const lightness = (rgb: string) => {
  const [r, g, b] = rgb.match(/\d+(\.\d+)?/g)!.map(Number);
  return (Math.max(r, g, b) + Math.min(r, g, b)) / 2 / 255;
};

class FakeContext {
  #fill = '';
  #stroke = '';
  #stack: Array<[string, string]> = [];
  get painted(): string { return this.#fill; }
  get fillStyle(): string { return this.#fill; }
  set fillStyle(v: string) { this.#fill = v; }
  get strokeStyle(): string { return this.#stroke; }
  set strokeStyle(v: string) { this.#stroke = v; }
  save(): void { this.#stack.push([this.#fill, this.#stroke]); }
  restore(): void { const top = this.#stack.pop(); if (top) [this.#fill, this.#stroke] = top; }
  wipe(): void { this.#stack = []; this.#fill = '#000000'; this.#stroke = '#000000'; }
}

const lum = ([r, g, b]: number[]) => {
  const lin = (v: number) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};
const LIGHT_SCENE_GROUND = [0xee, 0xf2, 0xf5];
const onLightGround = (rgb: number[]) => (lum(LIGHT_SCENE_GROUND) + 0.05) / (lum(rgb) + 0.05);
const hexRgb = (n: number) => [(n >> 16) & 255, (n >> 8) & 255, n & 255];

describe('colours drawn for the dark ground, on the light one', () => {
  afterEach(() => setInkTheme(false));

  it('leaves every colour alone in the dark theme', () => {
    expect(ink('#fff')).toBe('#fff');
    expect(ink3(0x0c1620)).toBe(0x0c1620);
  });

  it('turns white text dark and a dark box pale', () => {
    setInkTheme(true);
    expect(lightness(ink('#fff'))).toBeLessThan(0.15);
    expect(lightness(ink('#ccc'))).toBeLessThan(0.3);
    expect(lightness(ink('rgba(10, 10, 30, 0.85)'))).toBeGreaterThan(0.85);
    expect(ink('rgba(10, 10, 30, 0.85)')).toMatch(/, 0\.85\)$/);
  });

  it('keeps a hue but darkens it enough to read on white', () => {
    setInkTheme(true);
    const red = ink('#e5482a');
    const [r, g, b] = red.match(/\d+/g)!.map(Number);
    expect(r).toBeGreaterThan(g + 80);
    expect(r).toBeGreaterThan(b + 80);
    expect(lightness(red)).toBeLessThanOrEqual(0.43);
  });

  it('darkens a bright hue until it clears 3:1 on the light scene ground', () => {
    setInkTheme(true);
    for (const hex of [0x90ee90, 0x32cd32, 0x20b2aa, 0x48d1cc, 0x66cdaa, 0xffa500, 0xff8c00, 0x7fd4cc, 0x22d3a5, 0xd9a441, 0xf4a261, 0xe9c46a]) {
      expect(onLightGround(hexRgb(ink3(hex))), hex.toString(16)).toBeGreaterThanOrEqual(3);
    }
    expect(onLightGround(ink('#90EE90').match(/\d+/g)!.map(Number))).toBeGreaterThanOrEqual(3);
  });

  it('reads percentage channels and percentage or slash alpha', () => {
    setInkTheme(true);
    expect(lightness(ink('rgb(100% 100% 100%)'))).toBeLessThan(0.15);
    expect(ink('rgb(100% 100% 100%)')).toBe(ink('#ffffff'));
    expect(ink('rgb(255 255 255 / 50%)')).toBe(ink('rgba(255, 255, 255, 0.5)'));
    expect(ink('rgba(255, 255, 255, 50%)')).toBe(ink('rgba(255, 255, 255, 0.5)'));
    expect(ink('rgb(255 255 255 / 0.5)')).toMatch(/, 0\.5\)$/);
  });

  it('does the same for Three.js colour numbers', () => {
    setInkTheme(true);
    const bg = ink3(0x0c1620);
    expect(((bg >> 16) & 255) / 255).toBeGreaterThan(0.85);
  });

  it('a themed context converts what it is given, and passes gradients through', () => {
    setInkTheme(true);
    const ctx = themeCanvas(new FakeContext() as unknown as CanvasRenderingContext2D);
    ctx.fillStyle = '#ffffff';
    expect(lightness((ctx as unknown as FakeContext).painted)).toBeLessThan(0.15);
    expect(ctx.fillStyle, 'it reads back what it was given, so saving and setting it again converts nothing twice').toBe('#ffffff');
    const kept = ctx.fillStyle;
    ctx.fillStyle = '#000000';
    ctx.fillStyle = kept;
    expect(lightness((ctx as unknown as FakeContext).painted)).toBeLessThan(0.15);
    const gradient = {} as CanvasGradient;
    ctx.strokeStyle = gradient;
    expect(ctx.strokeStyle).toBe(gradient);
    setInkTheme(false);
    ctx.fillStyle = '#ffffff';
    expect(ctx.fillStyle).toBe('#ffffff');
  });

  it('reads back the colour that save and restore put back, when two colours convert to the same one', () => {
    setInkTheme(true);
    const ctx = themeCanvas(new FakeContext() as unknown as CanvasRenderingContext2D);
    ctx.fillStyle = '#000';
    ctx.save();
    ctx.fillStyle = '#101010';
    expect((ctx as unknown as FakeContext).painted).toBe(ink('#000'));
    expect(ctx.fillStyle).toBe('#101010');
    ctx.restore();
    expect(ctx.fillStyle).toBe('#000');
    ctx.save();
    ctx.fillStyle = {} as CanvasGradient;
    ctx.restore();
    expect(ctx.fillStyle).toBe('#000');
  });

  it('a token drawn on a themed context is converted once', () => {
    const tokens: Record<string, string> = { '--st-warn': '#855c05' };
    vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: (n: string) => tokens[n] ?? '' }));
    try {
      const el = {} as Element;
      tokens['--st-warn'] = '#d9a441';
      expect(canvasToken(el, '--st-warn', '#d9a441')).toBe('#d9a441');
      tokens['--st-warn'] = '#855c05';
      setInkTheme(true);
      const ctx = themeCanvas(new FakeContext() as unknown as CanvasRenderingContext2D);
      ctx.fillStyle = canvasToken(el, '--st-warn', '#d9a441');
      expect((ctx as unknown as FakeContext).painted).toBe(ink('#d9a441'));
      expect((ctx as unknown as FakeContext).painted).not.toBe(ink('#855c05'));
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('leaves a context alone in the dark theme, and wraps it once the theme is light', () => {
    const raw = new FakeContext() as unknown as CanvasRenderingContext2D;
    expect(themeCanvas(raw)).toBe(raw);
    expect(Object.getOwnPropertyDescriptor(raw, 'fillStyle')).toBeUndefined();
    raw.fillStyle = '#ffffff';
    expect((raw as unknown as FakeContext).painted).toBe('#ffffff');
    setInkTheme(true);
    themeCanvas(raw).fillStyle = '#ffffff';
    expect(lightness((raw as unknown as FakeContext).painted)).toBeLessThan(0.15);
  });

  it('a canvas whose context is taken again on each draw follows every theme switch', () => {
    const raw = new FakeContext();
    const canvas = { getContext: () => raw } as unknown as HTMLCanvasElement;
    themedContext(canvas)!.fillStyle = '#ffffff';
    expect(raw.painted).toBe('#ffffff');
    setInkTheme(true);
    themedContext(canvas)!.fillStyle = '#ffffff';
    expect(raw.painted).toBe(ink('#ffffff'));
    setInkTheme(false);
    themedContext(canvas)!.fillStyle = '#ffffff';
    expect(raw.painted).toBe('#ffffff');
    setInkTheme(true);
    themedContext(canvas)!.fillStyle = '#ffffff';
    expect(raw.painted).toBe(ink('#ffffff'));
  });

  it('sampled colours, saturated and not dark, come out at 3:1 or more on the light scene ground, after rounding', () => {
    setInkTheme(true);
    const low: string[] = [];
    for (let r = 0; r < 256; r += 5) for (let g = 0; g < 256; g += 5) for (let b = 0; b < 256; b += 5) {
      const max = Math.max(r, g, b) / 255, min = Math.min(r, g, b) / 255, l = (max + min) / 2;
      const s = max === min ? 0 : (max - min) / (l > 0.5 ? 2 - max - min : max + min);
      if (s < 0.22 || l < 0.3) continue;
      const hex = (r << 16) | (g << 8) | b;
      const ratio = onLightGround(hexRgb(ink3(hex)));
      if (ratio < 3) low.push(`${hex.toString(16).padStart(6, '0')} ${ratio.toFixed(3)}`);
    }
    expect(low).toEqual([]);
  });

  class FakeCanvas {
    #w = 300;
    #h = 150;
    readonly #attrs: Set<string>;
    constructor(readonly ctx: FakeContext, attrs: string[]) { this.#attrs = new Set(attrs); }
    get width(): number { return this.#w; }
    set width(v: number) { this.#w = v; this.ctx.wipe(); }
    get height(): number { return this.#h; }
    set height(v: number) { this.#h = v; this.ctx.wipe(); }
    hasAttribute(name: string): boolean { return this.#attrs.has(name); }
    setAttribute(name: string, value: string): void {
      this.#attrs.add(name);
      if (name === 'width') this.#w = Number(value);
      if (name === 'height') this.#h = Number(value);
      if (name === 'width' || name === 'height') this.ctx.wipe();
    }
    removeAttribute(name: string): void {
      if (!this.#attrs.delete(name)) return;
      if (name === 'width') this.#w = 300;
      if (name === 'height') this.#h = 150;
      if (name === 'width' || name === 'height') this.ctx.wipe();
    }
  }
  class ResettingContext extends FakeContext {
    canvas: FakeCanvas;
    constructor(attrs: string[] = ['width', 'height']) { super(); this.canvas = new FakeCanvas(this, attrs); }
  }

  it.each([
    ['a new width', (c: FakeCanvas) => { c.width = 200; }],
    ['the same width again', (c: FakeCanvas) => { c.width = c.width; }],
    ['a new height', (c: FakeCanvas) => { c.height = 90; }],
    ['setAttribute width', (c: FakeCanvas) => { c.setAttribute('width', '200'); }],
    ['setAttribute height', (c: FakeCanvas) => { c.setAttribute('height', '90'); }],
    ['removeAttribute width', (c: FakeCanvas) => { c.removeAttribute('width'); }],
  ])('a canvas resize through %s, which resets the context, also forgets the saved colours', (_, resize) => {
    setInkTheme(true);
    const raw = new ResettingContext();
    const ctx = themeCanvas(raw as unknown as CanvasRenderingContext2D);
    ctx.fillStyle = '#ffffff';
    ctx.save();
    resize(raw.canvas);
    ctx.fillStyle = '#123456';
    ctx.restore();
    expect(raw.painted).toBe(ink('#123456'));
    expect(ctx.fillStyle).toBe('#123456');
  });

  it('an attribute that does not size the canvas keeps the saved colours', () => {
    setInkTheme(true);
    const raw = new ResettingContext();
    const ctx = themeCanvas(raw as unknown as CanvasRenderingContext2D);
    ctx.fillStyle = '#ffffff';
    ctx.save();
    raw.canvas.setAttribute('class', 'x');
    ctx.fillStyle = '#123456';
    ctx.restore();
    expect(raw.painted).toBe(ink('#ffffff'));
    expect(ctx.fillStyle).toBe('#ffffff');
  });

  it.each(['width', 'height'])('removing an absent %s attribute leaves the canvas and the saved colours alone', (dim) => {
    setInkTheme(true);
    const raw = new ResettingContext([]);
    const ctx = themeCanvas(raw as unknown as CanvasRenderingContext2D);
    ctx.fillStyle = '#ffffff';
    ctx.save();
    raw.canvas.removeAttribute(dim);
    ctx.fillStyle = '#123456';
    ctx.restore();
    expect(raw.painted).toBe(ink('#ffffff'));
    expect(ctx.fillStyle).toBe('#ffffff');
  });
});

