import { describe, expect, it } from 'vitest';
import { defaults } from '../define';
import { fiberSection, layers, rcPushover } from '../rc-pushover';

const cases = [{}, { b: 0.25, h: 0.3, barDia: 32 }, { fc: 20, barDia: 32 }, { steel: 1 }];

describe('RC pushover net concrete area', () => {
  it.skip.each(cases)('known wrong result: #1575: axial force uses displaced concrete at %j', extra => {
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
