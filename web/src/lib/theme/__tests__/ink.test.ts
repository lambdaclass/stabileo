import { describe, it, expect, afterEach } from 'vitest';
import { ink, ink3, setInkTheme, themeCanvas } from '../ink';

const lightness = (rgb: string) => {
  const [r, g, b] = rgb.match(/\d+(\.\d+)?/g)!.map(Number);
  return (Math.max(r, g, b) + Math.min(r, g, b)) / 2 / 255;
};

class FakeContext {
  #fill = '';
  #stroke = '';
  get painted(): string { return this.#fill; }
  get fillStyle(): string { return this.#fill; }
  set fillStyle(v: string) { this.#fill = v; }
  get strokeStyle(): string { return this.#stroke; }
  set strokeStyle(v: string) { this.#stroke = v; }
}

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
});
