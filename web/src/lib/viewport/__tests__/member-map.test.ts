import { describe, expect, it } from 'vitest';
import type { ElementForces, FullEnvelope } from '../../engine/types';
import type { Material, Section } from '../../store/model.svelte';
import { memberMapKind, memberMapText, planarMemberMap, type PlanarModel } from '../member-map';

/** A 6 m simple span under 10 kN/m: no moment at its ends, 45 kN·m at the middle, 30 kN at the ends. */
const span = {
  elementId: 1, length: 6, mStart: 0, mEnd: 0, vStart: 30, vEnd: -30, nStart: 0, nEnd: 0, qI: -10, qJ: -10,
  pointLoads: [], distributedLoads: [{ qI: -10, qJ: -10, a: 0, b: 6 }], hingeStart: false, hingeEnd: false,
} as unknown as ElementForces;

const section = { id: 1, name: 'R', a: 0.02, iz: 0.0002, iy: 0.0002, h: 0.4, b: 0.05 } as Section;
const model = (fy?: number): PlanarModel => ({
  elements: new Map([[1, { sectionId: 1, materialId: 1 }]]),
  sections: new Map([[1, section]]),
  materials: new Map([[1, { id: 1, name: 'S', e: 200000, nu: 0.3, rho: 78.5, fy } as Material]]),
});

describe('the value behind a plane member colour', () => {
  it('is the largest along the member, not at its ends', () => {
    expect(planarMemberMap('moment', [span], model()).values.get(1)).toBeCloseTo(45, 6);
    expect(planarMemberMap('shear', [span], model()).max).toBeCloseTo(30, 6);
  });

  it('takes a stress where the moment peaks', () => {
    const { values } = planarMemberMap('sigmaMax', [span], model());
    expect(values.get(1)).toBeCloseTo(45, 6);
    const ratio = planarMemberMap('stressRatio', [span], model(30));
    expect(ratio.values.get(1)!).toBeGreaterThanOrEqual(1.5);
    expect(ratio.max).toBe(1);
    expect(planarMemberMap('stressRatio', [span], model()).values.size).toBe(0);
  });

  it('keeps magnitudes when the forces are negative', () => {
    const up = { ...span, vStart: -30, vEnd: 30, nStart: -100, nEnd: -100, qI: 10, qJ: 10, distributedLoads: [{ qI: 10, qJ: 10, a: 0, b: 6 }] } as unknown as ElementForces;
    expect(planarMemberMap('moment', [up], model()).values.get(1)).toBeCloseTo(45, 6);
    expect(planarMemberMap('axial', [up], model()).values.get(1)).toBeCloseTo(100, 6);
    expect(planarMemberMap('sigmaMax', [up], model()).values.get(1)).toBeCloseTo(50, 6);
  });

  it('reads an envelope from its curves and gives it no stress', () => {
    const envelope = { moment: { elements: [{ elementId: 1, tPositions: [0, 0.5, 1], posValues: [0, 12, 0], negValues: [0, -45, 0] }], globalMax: 45 } } as unknown as FullEnvelope;
    expect(planarMemberMap('moment', [span], model(), envelope).values.get(1)).toBe(45);
    expect(planarMemberMap('vonMises', [span], model(), envelope).values.size).toBe(0);
  });

  it('names the plane quantity of a kind chosen in 3D', () => {
    expect(memberMapKind('momentZ', false)).toBe('moment');
    expect(memberMapKind('shearZ', false)).toBe('shear');
    expect(memberMapKind('momentZ', true)).toBe('momentZ');
    expect(memberMapKind('stress', true)).toBe('vonMises');
    expect(memberMapText('stressRatio', 0.834)).toBe('83 %');
  });
});
