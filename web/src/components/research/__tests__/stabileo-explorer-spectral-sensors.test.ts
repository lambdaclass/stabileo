import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { publicI18n, setLocale } from '../../../lib/i18n/store.svelte';
import SpectralSensorsExplorer from '../stabileo-papers/SpectralSensorsExplorer.svelte';
import SpectralLoadCapacity from '../stabileo-papers/SpectralLoadCapacity.svelte';
import { MAX_STORIES, MIN_STORIES, baseThreshold, recoverability, roofThreshold, sensorFloors, sensorsCopy } from '../stabileo-papers/spectral-sensors-explorer';
import { PAPER_LOCALES } from '../stabileo-papers/types';

const original = publicI18n.locale;
afterEach(() => setLocale(original));

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const stories = Array.from({ length: MAX_STORIES - MIN_STORIES + 1 }, (_, i) => MIN_STORIES + i);

describe('the contiguous-sensor thresholds of Theorem 3a', () => {
  it('match max(2, ⌊N/2⌋) at the base and ⌊N/2⌋ + 1 at the roof for N = 4..10', () => {
    expect(stories.map(baseThreshold)).toEqual([2, 2, 3, 3, 4, 4, 5]);
    expect(stories.map(roofThreshold)).toEqual([3, 3, 4, 4, 5, 5, 6]);
    for (const n of stories) expect(roofThreshold(n)).toBe(baseThreshold(n) + 1);
  });

  it('flip exactly at the threshold, and every failure lies inside the proved range with a positive-dimensional family', () => {
    for (const n of stories) {
      for (let k = 2; k <= n; k++) {
        const base = recoverability('base', n, k);
        expect(base.recoverable).toBe(k >= baseThreshold(n));
        if (!base.recoverable) {
          expect(n).toBeGreaterThanOrEqual(6);
          expect(k).toBeLessThanOrEqual(Math.floor(n / 2) - 1);
          expect(base.freeDimensions).toBe(n - 2 * k - 1);
          expect(base.freeDimensions).toBeGreaterThanOrEqual(1);
        } else expect(base.freeDimensions).toBe(0);
        const roof = recoverability('roof', n, k);
        expect(roof.recoverable).toBe(k >= roofThreshold(n));
        if (!roof.recoverable) {
          expect(k).toBeLessThanOrEqual(Math.floor(n / 2));
          expect(roof.freeDimensions).toBe(n - 2 * k + 1);
          expect(roof.freeDimensions).toBeGreaterThanOrEqual(1);
        } else expect(roof.freeDimensions).toBe(0);
      }
      expect(recoverability('ends', n, 2)).toEqual({ recoverable: true, threshold: 2, freeDimensions: 0 });
    }
  });

  it('places the sensors on the base, the roof or the two ends', () => {
    expect(sensorFloors('base', 8, 3)).toEqual([1, 2, 3]);
    expect(sensorFloors('roof', 8, 3)).toEqual([6, 7, 8]);
    expect(sensorFloors('ends', 8, 5)).toEqual([1, 8]);
    expect(sensorFloors('roof', 4, 9)).toEqual([1, 2, 3, 4]);
  });
});

describe('the sensors explorer', () => {
  it('renders its controls and the default 8-story base array below threshold in every language', () => {
    for (const locale of PAPER_LOCALES) {
      setLocale(locale);
      const t = sensorsCopy[locale];
      const body = render(SpectralSensorsExplorer).body;
      expect(body).toContain(escape(t.title));
      for (const mode of Object.values(t.modes)) expect(body).toContain(escape(mode));
      expect(body).toContain('aria-pressed="true"');
      expect(body).toContain(escape(t.familyOne.replace('{k}', '3')));
      expect(body).toContain(escape(t.prior.base));
      expect(body).toContain(escape(t.caveat));
      expect(body).toMatch(/<svg[^>]*role="img"/);
      expect(body.match(/<circle class="sensor[ "]/g)).toHaveLength(3);
    }
  });

  it('is rendered by the Paper 15 page', () => {
    setLocale('en');
    const body = render(SpectralLoadCapacity).body;
    expect(body).toContain('sp-explorer-wrap');
    expect(body).toContain(escape(sensorsCopy.en.title));
  });
});
