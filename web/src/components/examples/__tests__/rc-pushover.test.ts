import { describe, expect, it } from 'vitest';
import { defaults } from '../define';
import { ES_MPA } from '../../../lib/engine/codes/argentina/cirsoc201-basis';
import * as engine from '../../../lib/engine/wasm-solver';
import { concreteLayers, concreteModulus, crackedStiffness, fiberSection, layers, rcPushover, sectionCrushingLimit } from '../rc-pushover';

const cases = [{}, { b: 0.25, h: 0.3, barDia: 32 }, { fc: 20, barDia: 32 }, { steel: 1 }];

describe('RC pushover net concrete area', () => {
  it.each(cases)('nominal axial capacity uses displaced concrete at %j', extra => {
    const v = { ...defaults(rcPushover.params), ...extra };
    const section = fiberSection(v);
    const steelArea = 2 * layers(v).area;
    const fy = [420, 500][v.steel];
    const axial = section.fibers.reduce((sum, fiber) => sum + fiber.area * (fiber.materialIdx === 0 ? 0.85 * v.fc : fy), 0) * 1000;
    const expected = (0.85 * v.fc * (v.b * v.h - steelArea) + fy * steelArea) * 1000;
    expect(axial).toBeCloseTo(expected, 8);
    expect(section.fibers.filter(f => f.materialIdx === 0).reduce((sum, f) => sum + f.area, 0)).toBeCloseTo(v.b * v.h - steelArea, 14);
    expect(section.fibers.every(f => f.area > 0)).toBe(true);
  });
});


describe('RC pushover section references', () => {
  it.each(cases)('removes the same bar area in coarse and reference integrations at %j', extra => {
    const v = { ...defaults(rcPushover.params), ...extra };
    const expected = v.b * v.h - 2 * layers(v).area;
    for (const count of [40, 400]) {
      const concrete = concreteLayers(v, count);
      expect(concrete.reduce((sum, f) => sum + f.area, 0)).toBeCloseTo(expected, 14);
      expect(concrete.every(f => f.area > 0)).toBe(true);
      expect(concrete.reduce((sum, f) => sum + f.area * f.y, 0)).toBeCloseTo(0, 14);
    }
  });

  it.each(cases)('subtracts displaced concrete in the cracked compression zone at %j', extra => {
    const v = { ...defaults(rcPushover.params), ...extra };
    const { area, depth, cover } = layers(v);
    const n = ES_MPA / concreteModulus(v.fc);
    const cracked = crackedStiffness(v);
    const x = cracked.depth;
    const compressionRatio = x > cover ? n - 1 : n;
    expect(cracked.topRatio).toBe(compressionRatio);
    expect(v.b * x ** 2 / 2 + compressionRatio * area * (x - cover) - n * area * (depth - x)).toBeCloseTo(0, 14);
    expect(cracked.inertia).toBeCloseTo(v.b * x ** 3 / 3 + compressionRatio * area * (x - cover) ** 2 + n * area * (depth - x) ** 2, 14);
  });

  it('labels the returned equilibrium separately from the section crushing reference', () => {
    const v = { ...defaults(rcPushover.params), fc: 20, barDia: 32, target: 1.6 };
    const model = rcPushover.build(v);
    const out = rcPushover.analyses(model, v, engine);
    expect(out.status).toBe('ok');
    if (out.status !== 'ok') throw new Error(JSON.stringify(out));
    expect(out.readouts.some(r => r.key === 'peakShear')).toBe(false);
    const carried = out.readouts.find(r => r.key === 'lastConvergedShear')!;
    expect(carried).toBeDefined();
    expect(carried.reference?.source).toBe('max M(φ) / L, εtop ≤ εcu');
    expect(carried.reference?.value).toBe(sectionCrushingLimit(v) / v.height);
    expect(out.stopped).toBeDefined();
    expect(carried.value).toBe(out.stopped!.loadFactor * model.lateral);
    expect(out.certificate.status).toBe('unavailable');
  });
});
