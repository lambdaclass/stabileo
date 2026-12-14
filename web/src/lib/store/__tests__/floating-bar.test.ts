import { describe, it, expect } from 'vitest';
import { placeBar } from '../floating-bar.svelte';

describe('where the floating options bar sits on the model', () => {
  it('starts centred, 10 px from the top', () => {
    expect(placeBar(null, 400, 50, 1000, 700)).toEqual({ left: 300, top: 10 });
  });

  it('keeps its place as a share of the width when the model is resized', () => {
    const p = { cx: 0.25, top: 120 };
    expect(placeBar(p, 200, 50, 1200, 700).left).toBe(200);
    expect(placeBar(p, 200, 50, 800, 700).left).toBe(100);
  });

  it('stays whole on the model, 8 px in from every edge', () => {
    expect(placeBar({ cx: 1, top: 2000 }, 300, 60, 900, 500)).toEqual({ left: 592, top: 432 });
    expect(placeBar({ cx: 0, top: -50 }, 300, 60, 900, 500)).toEqual({ left: 8, top: 8 });
  });

  it('wider than the model, it holds the left margin', () => {
    expect(placeBar(null, 1000, 60, 600, 500).left).toBe(8);
  });
});
