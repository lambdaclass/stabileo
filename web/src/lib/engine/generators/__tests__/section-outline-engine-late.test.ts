import { describe, it, expect, vi, beforeEach } from 'vitest';

const engine = vi.hoisted(() => ({ up: false }));

vi.mock('../../wasm-solver', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../wasm-solver')>();
  return { ...real, hasCanonicalGeometryExport: () => engine.up && real.hasCanonicalGeometryExport() };
});

import { buildSectionOutline, _clearOutlineCache } from '../section-outline';
import { createSectionShapes } from '../../../three/section-profiles';
import type { Section } from '../../../store/model.svelte';

const ridge = {
  id: 5, name: '2x UPN 120 \\/ 11.3° (h=200mm)', profileFamily: 'UPN',
  composition: { profileName: 'UPN 120', arrangement: 'ridgeBack', gapMm: 200, tiltDeg: 11.31 },
  a: 0.0033975, iy: 7.0397e-6, iz: 5.6352e-5, j: 8.3e-8, b: 0.35493, h: 0.12846,
} as unknown as Section;

describe('a built-up section drawn before the engine is up', () => {
  beforeEach(() => { engine.up = false; _clearOutlineCache(); });

  it('is drawn as its parts once the engine is up, not left as the stand-in', () => {
    expect(createSectionShapes(ridge)).toHaveLength(0);
    engine.up = true;
    expect(createSectionShapes(ridge)).toHaveLength(2);
  });

  it('still remembers an outline the engine has given', () => {
    engine.up = true;
    const first = buildSectionOutline({ profileName: 'UPN 120', arrangement: 'ridgeBack', gapMm: 200, tiltDeg: 11.31, rotationDeg: 0 });
    expect(first.polygons.length).toBeGreaterThan(0);
    expect(buildSectionOutline({ profileName: 'UPN 120', arrangement: 'ridgeBack', gapMm: 200, tiltDeg: 11.31, rotationDeg: 0 })).toBe(first);
  });
});
