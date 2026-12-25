import { describe, expect, it } from 'vitest';
import { COMMON_CONCRETE_SECTIONS, commonLabel, concreteSectionNamed } from '../common-concrete-sections';
import { computeSectionProperties, generateSectionName } from '../section-shapes';

describe('ready-made concrete sections', () => {
  it('each has its properties and is found by the name the app gives it', () => {
    for (const s of COMMON_CONCRETE_SECTIONS) {
      expect(computeSectionProperties(s.shapeType, s.params)!.a).toBeGreaterThan(0);
      expect(concreteSectionNamed(generateSectionName(s.shapeType, s.params))).toEqual(s);
    }
    expect(new Set(COMMON_CONCRETE_SECTIONS.map(commonLabel)).size).toBe(COMMON_CONCRETE_SECTIONS.length);
  });

  it.each([
    ['H.A. Cuad 30 cm', 'concrete-square', { a: 0.3 }], ['Hormigón armado 30x50', 'concrete-rect', { b: 0.3, h: 0.5 }], ['columna de hormigón 35 × 35 cm', 'concrete-square', { a: 0.35 }],
    ['Concrete 300x600 mm', 'concrete-rect', { b: 0.3, h: 0.6 }], ['RC circular 45 cm', 'concrete-circular', { d: 0.45 }], ['Stahlbeton 25x40', 'concrete-rect', { b: 0.25, h: 0.4 }],
    ['concreto 22,5 x 45 cm', 'concrete-rect', { b: 0.225, h: 0.45 }], ['béton 0.3x0.5 m', 'concrete-rect', { b: 0.3, h: 0.5 }],
  ])('reads %s', (name, shapeType, params) => { expect(concreteSectionNamed(name)).toEqual({ shapeType, params }); });

  it.each(['IPE 300', 'HA 25', 'HEB 200', 'L 60x60x6', '30x50', 'Hormigón H-30', 'RHS 200x100x6', 'Concrete C25/30', 'Hormigón'])('does not take %s for one', (name) => { expect(concreteSectionNamed(name)).toBeNull(); });
});
