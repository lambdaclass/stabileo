/**
 * σ in a section of several catalogue profiles, against its fibres worked by hand from the angle's
 * published properties: AISC L4×4×1/2, A 3.75 in² (24.19 cm²), I 5.52 in⁴ (229.8 cm⁴), centroid
 * 1.18 in (2.997 cm) from the heel; legs 10.16 cm.
 */
import { describe, it, expect, beforeAll, vi } from 'vitest';
import { initSolver } from '../wasm-solver';
import { composeBuiltUp } from '../generators/built-up-section';
import { resolveProfile } from '../generators/profile-resolve';
import type { BuiltUpArrangement } from '../../section/profile-spec';
import { sectionStressModel } from '../member-stresses';

const stored = (profileName: string, arrangement: BuiltUpArrangement, gapMm: number) => {
  const { a, iy, iz, b, h } = composeBuiltUp(resolveProfile(profileName)!.profile, arrangement, gapMm / 1000);
  return { a, iy, iz, b, h, composition: { profileName, arrangement, gapMm } };
};
const L = 'L 102x102x12.7';
const A = 2 * 24.19e-4, I = 2 * 229.8e-8, e = 0.02997, leg = 0.1016;
const within = (got: number, want: number, share = 0.015) => expect(Math.abs(got / want - 1), `${got} for ${want}`).toBeLessThan(share);

it('an outline asked for before the engine is up is asked for again', async () => {
  vi.resetModules();
  const { buildSectionOutline } = await import('../generators/section-outline');
  const ask = () => buildSectionOutline({ profileName: L, arrangement: 'doubleBack', gapMm: 10, rotationDeg: 0 });
  expect(ask().unavailable).toBe('noGeometry');
  await (await import('../wasm-solver')).initSolver();
  expect(ask().polygons).toHaveLength(2);
});

describe('two angles back to back', () => {
  beforeAll(async () => { await initSolver(); });

  it.each([0, 6, 10, 50])('%i mm apart: the leg tips and the heel, both senses of My, with and without N', (gap) => {
    const m = sectionStressModel(stored(L, 'doubleBack', gap))!;
    expect(m.basis).toBe('geometry');
    const tip = (10 * (leg - e)) / I / 1000, heel = (10 * e) / I / 1000, axial = 100 / A / 1000;
    within(m(0, 10, 0).max, tip);
    within(m(0, 10, 0).min, -heel);
    within(m(0, -10, 0).max, heel);
    within(m(0, -10, 0).min, -tip);
    within(m(100, 10, 0).max, axial + tip);
    within(m(100, 10, 0).min, axial - heel, 0.03);
    within(m(-100, -10, 0).min, -axial - tip);
    const iz = 2 * (229.8e-8 + 24.19e-4 * (e + gap / 2000) ** 2);
    within(m(0, 0, 10).max, (10 * (leg + gap / 2000)) / iz / 1000);
    within(m(0, 0, 10).min, (-10 * (leg + gap / 2000)) / iz / 1000);
  });

  it('the bounding rectangle is not what it reads', () => {
    const s = stored(L, 'doubleBack', 10);
    const box = (10 * (s.h / 2)) / s.iy / 1000;
    expect(sectionStressModel(s)!(0, 10, 0).max).toBeGreaterThan(1.35 * box);
  });

  it('two channels, symmetric both ways, read as their rectangle did', () => {
    for (const arrangement of ['doubleBack', 'doubleFacing'] as const) {
      const s = stored('UPN 200', arrangement, 10);
      const m = sectionStressModel(s)!;
      const want = (100 / s.a + (10 * (s.h / 2)) / s.iy + (2 * (s.b / 2)) / s.iz) / 1000;
      expect(m.basis).toBe('geometry');
      within(m(100, 10, 2).max, want, 1e-6);
    }
  });

  it('two angles crossed, whose axes are not principal: the outline, past the rectangle', () => {
    const s = stored(L, 'doubleX', 10);
    // One angle right and top, the other left and bottom: heels on opposite corners of the box.
    const d = (leg + 0.01) / 2, outer = d + e, tip = outer - leg;
    const i = 2 * (229.8e-8 + 24.19e-4 * d * d), iyz = 2 * (24.19e-4 * d * d - 135.8e-8);
    const want = (10 * (i * outer - iyz * tip)) / (i * i - iyz * iyz) / 1000; // the top leg's end, at (tip, outer)
    const got = sectionStressModel(s)!(0, 10, 0).max;
    within(got, want);
    expect(got).toBeGreaterThan(1.8 * ((10 * (s.h / 2)) / s.iy / 1000));
  });
});

describe('what has no outline', () => {
  beforeAll(async () => { await initSolver(); });
  const pair = () => stored(L, 'doubleBack', 10);

  it('an assembly the catalogue cannot draw, or whose stored inertia is another\'s, is not read', () => {
    expect(sectionStressModel({ ...pair(), composition: { profileName: 'L nowhere', arrangement: 'doubleBack', gapMm: 10 } })).toBeNull();
    expect(sectionStressModel({ ...pair(), composition: { profileName: 'AISC L4x4x1/2', arrangement: 'doubleBack', gapMm: 10 } })).toBeNull();
    expect(sectionStressModel({ ...pair(), iy: 2 * pair().iy })).toBeNull();
  });

  it('an angle or a zee is not read over its rectangle; a channel and a tee take the whole dimension across their open side', () => {
    const s = { a: 24e-4, iy: 230e-8, iz: 100e-8, b: 0.1, h: 0.2 };
    expect(sectionStressModel({ ...s, shape: 'L' })).toBeNull();
    expect(sectionStressModel({ ...s, shape: 'Z' })).toBeNull();
    const at = (shape: string | undefined, my: number, mz: number) => sectionStressModel({ ...s, shape })!(0, my, mz).max;
    expect(at('U', 0, 1)).toBeCloseTo((1 * 0.1) / 100e-8 / 1000, 9);
    expect(at('U', 1, 0)).toBeCloseTo((1 * 0.1) / 230e-8 / 1000, 9);
    expect(at('T', 1, 0)).toBeCloseTo((1 * 0.2) / 230e-8 / 1000, 9);
    expect(at('T', 0, 1)).toBeCloseTo((1 * 0.05) / 100e-8 / 1000, 9);
    expect(at('I', 1, 1)).toBeCloseTo((0.1 / 230e-8 + 0.05 / 100e-8) / 1000, 9);
  });

  it('an assembly of doubly symmetric profiles without an outline keeps its rectangle, which is centred', () => {
    const s = stored('AISC M12.5x12.4', 'doubleBack', 10);
    expect(sectionStressModel(s)!.basis).toBe('bounds');
  });
});
