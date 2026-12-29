import { describe, it, expect } from 'vitest';
import { titleBand } from '../timelapse-compositor';
import { FORMAT_SIZE } from '../../store/build-timelapse.svelte';

describe('the title band the framing keeps clear', () => {
  it('reaches below the subtitle in every video format, and grows with the picture', () => {
    for (const { w, h } of [...Object.values(FORMAT_SIZE), { w: 1600, h: 900 }]) {
      const u = Math.min(w, h) / 1080;
      // The subtitle's baseline is drawn at pad + 82u, its descenders some 8u under it.
      expect(titleBand(w, h)).toBeGreaterThan(56 * u + 90 * u);
      expect(titleBand(w, h) / h).toBeLessThan(0.3);
    }
    expect(titleBand(3840, 2160)).toBeCloseTo(2 * titleBand(1920, 1080));
  });
});
