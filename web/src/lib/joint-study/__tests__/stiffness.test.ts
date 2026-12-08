import { describe, expect, it } from 'vitest';
import { rotationAt, sectionBending, stiffnessInput, stiffnessMembers, stiffnessOf } from '../stiffness';
import type { FeCaseResult, FeJointInput, FeSection } from '../../connection/fe/types';

const IPE300: FeSection = { shape: 'i', h: 0.3, b: 0.15, tf: 0.0107, tw: 0.0071 };

describe('the bending of a section, from the walls the engine builds its stub of', () => {
  it('gives an I its mid-line inertia and plastic modulus, near its catalogue values', () => {
    const { h, b, tf, tw } = IPE300 as Extract<FeSection, { shape: 'i' }>;
    const z = 0.5 * (h - tf), web = 2 * z;
    const strong = sectionBending(IPE300, 'y');
    expect(strong.i).toBeCloseTo(2 * (b * tf ** 3 / 12 + b * tf * z * z) + (tw * web ** 3) / 12, 12);
    expect(strong.z).toBeCloseTo(2 * b * tf * z + (tw * web * web) / 4, 12);
    expect(strong.i / 8356e-8).toBeGreaterThan(0.95);
    expect(strong.i / 8356e-8).toBeLessThan(1.02);
    expect(strong.z / 628.4e-6).toBeGreaterThan(0.95);
    expect(strong.z / 628.4e-6).toBeLessThan(1.0);
    const weak = sectionBending(IPE300, 'z');
    expect(weak.i).toBeCloseTo(2 * (tf * b ** 3) / 12 + (web * tw ** 3) / 12, 12);
    expect(weak.z).toBeCloseTo((2 * tf * b * b) / 4 + (web * tw * tw) / 4, 12);
  });

  it('takes a flat bar along z as deep about y and thin about z', () => {
    const flat: FeSection = { shape: 'flat', b: 0.2, t: 0.02 };
    expect(sectionBending(flat, 'y').i).toBeCloseTo((0.02 * 0.2 ** 3) / 12, 14);
    expect(sectionBending(flat, 'y').z).toBeCloseTo((0.02 * 0.2 ** 2) / 4, 14);
    expect(sectionBending(flat, 'z').i).toBeCloseTo((0.2 * 0.02 ** 3) / 12, 14);
  });

  it('bends an unequal angle about its centroid and its axis of equal areas', () => {
    const t = 0.01, up = 0.15 - 0.005, out = 0.1 - 0.005;
    const angle: FeSection = { shape: 'angle', h: 0.15, b: 0.1, t };
    const legA = up * t, footA = out * t;
    const leg = { lo: 0, hi: up, a: legA }, foot = { lo: -t / 2, hi: t / 2, a: footA };
    const total = leg.a + foot.a;
    const c = (leg.a * up / 2 + foot.a * 0) / total;
    const i = (t * ((up - c) ** 3 - (0 - c) ** 3)) / 3 + (out * ((t / 2 - c) ** 3 - (-t / 2 - c) ** 3)) / 3;
    expect(sectionBending(angle, 'y').i).toBeCloseTo(i, 12);
    const p = (total / 2 - footA) / t;
    expect(p).toBeGreaterThan(t / 2);
    const z = footA * p + (t * p * p) / 2 + (t * (up - p) ** 2) / 2;
    expect(sectionBending(angle, 'y').z).toBeCloseTo(z, 9);
  });

  it('gives a square box the same about either axis', () => {
    const box: FeSection = { shape: 'box', h: 0.2, b: 0.2, t: 0.01 };
    expect(sectionBending(box, 'y').i).toBeCloseTo(sectionBending(box, 'z').i, 14);
    expect(sectionBending(box, 'y').z).toBeCloseTo(sectionBending(box, 'z').z, 14);
  });
});

const steel = { id: 's', e: 210e6, nu: 0.3, yieldStress: 355e3, ultimate: 490e3 };
const input = {
  steels: [steel],
  members: [
    { id: 'm1', node: [0, 0, 0], axes: [[0, 0, 1], [1, 0, 0], [0, 1, 0]], section: { shape: 'i', h: 0.3, b: 0.3, tf: 0.019, tw: 0.011 }, steel: 's', offset: -0.3, length: 0.9 },
    { id: 'm2', node: [0, 0, 0], axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], section: IPE300, steel: 's', offset: 0.15, length: 0.6 },
  ],
  cases: [{ id: 'c', forces: [{ member: 'm2', forces: [10, 0, 0, 0, 30, 0] }] }],
  bearing: 'm1',
  options: {},
} as unknown as FeJointInput;

/** A connection that softens to a quarter of its stiffness past 100 kN·m, its end turning with the stub's own bending added. */
function curveOf(k: number, moments: number[], reference: number): FeCaseResult {
  const { i } = sectionBending(IPE300, 'y');
  const stub = 0.15 + 0.6;
  const spring = (m: number) => (m < 100 ? k : k / 4);
  const history = moments.map((m) => ({ loadFactor: m / reference, ends: [[0, 0, 0, 0, 0, 0], [0, 0, 0, 0, -(m / spring(m) + (m * stub) / (210e6 * i)), 0]] }));
  return { analysis: { history } } as unknown as FeCaseResult;
}

describe('the stiffness of a connection', () => {
  it('loads the member with its moment alone, in steps up to 1.2 Mpl, looking for the joint’s limit', () => {
    const made = stiffnessInput(input, { member: 2, axis: 'y', span: 6, braced: false })!;
    const mpl = sectionBending(IPE300, 'y').z * 355e3;
    expect(made.applied).toBeCloseTo(0.12 * mpl, 9);
    expect(made.input.cases).toEqual([{ id: 'stiffness', forces: [{ member: 'm2', forces: [0, 0, 0, 0, 0.12 * mpl, 0] }] }]);
    expect(made.input.limitUpTo).toBe(10);
    expect(made.input.options!.control!.firstStep).toBeLessThanOrEqual(0.25);
    expect(stiffnessInput(input, { member: 2, axis: 'z', span: 6, braced: false })!.input.cases[0]!.forces[0]!.forces[5]).toBeGreaterThan(0);
    expect(stiffnessInput(input, { member: 9, axis: 'y', span: 6, braced: false })).toBeNull();
  });

  it('is found for neither the member the joint stands on nor one whose end is held from turning', () => {
    expect(stiffnessMembers(input)).toEqual([2]);
    expect(stiffnessInput(input, { member: 1, axis: 'y', span: 6, braced: false })).toBeNull();
    const held = { ...input, members: input.members.map((m) => (m.id === 'm2' ? { ...m, rotationsHeld: true } : m)) };
    expect(stiffnessMembers(held)).toEqual([]);
    expect(stiffnessInput(held, { member: 2, axis: 'y', span: 6, braced: false })).toBeNull();
  });

  it('takes the stub’s own bending off the end’s turn, finds Sj,ini and classifies it', () => {
    const reference = 300;
    const k = 20_000;
    const moments = [10, 20, 40, 80, 120, 160, 200];
    const r = stiffnessOf(input, { member: 2, axis: 'y', span: 6, braced: false }, curveOf(k, moments, reference), reference)!;
    expect(r.initial).toBeCloseTo(k, 3);
    expect(r.curve[0]).toEqual({ moment: 0, rotation: 0 });
    expect(r.curve).toHaveLength(moments.length + 1);
    expect(r.peak).toBe(200);
    expect(r.limit).toBeNull();
    const ei = 210e6 * sectionBending(IPE300, 'y').i;
    expect(r.flexural).toBeCloseTo(ei / 6, 6);
    expect(r.ratio).toBeCloseTo(k / (ei / 6), 6);
    expect(r.ec3).toBe(r.ratio >= 25 ? 'rigid' : r.ratio <= 0.5 ? 'pinned' : 'semiRigid');
    expect(r.secant).toBeLessThan(r.initial);
  });

  it('classifies by EN 1993-1-8 5.2.2.5 and AISC 360 B3.4, braced or not', () => {
    const ei = 210e6 * sectionBending(IPE300, 'y').i, span = 6, flexural = ei / span;
    const at = (ratio: number, braced: boolean) => {
      const k = ratio * flexural;
      const curve = { analysis: { history: [5, 10].map((m) => ({ loadFactor: m / 100, ends: [[0, 0, 0, 0, 0, 0], [0, 0, 0, 0, m / k + (m * 0.75) / ei, 0]] })) } } as unknown as FeCaseResult;
      return stiffnessOf(input, { member: 2, axis: 'y', span, braced }, curve, 100)!;
    };
    expect(at(30, false).ec3).toBe('rigid');
    expect(at(10, false).ec3).toBe('semiRigid');
    expect(at(10, true).ec3).toBe('rigid');
    expect(at(0.4, false).ec3).toBe('pinned');
    expect(at(30, false).aisc).toBe('rigid');
    expect(at(10, false).aisc).toBe('semiRigid');
    expect(at(1.5, false).aisc).toBe('pinned');
  });

  it('reads the limit as the multiple of the applied moment the joint reached it at', () => {
    const result = { analysis: { history: [{ loadFactor: 0.5, ends: [[0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0.01, 0]] }] }, limit: { reached: true, factor: 8.5 } } as unknown as FeCaseResult;
    expect(stiffnessOf(input, { member: 2, axis: 'y', span: 6, braced: false }, result, 12)!.limit).toBeCloseTo(8.5 * 12, 9);
    const unreached = { ...result, limit: { reached: false, factor: 10 } } as unknown as FeCaseResult;
    expect(stiffnessOf(input, { member: 2, axis: 'y', span: 6, braced: false }, unreached, 12)!.limit).toBeNull();
  });

  it('interpolates the rotation at a moment between two points of the curve', () => {
    const c = [{ moment: 0, rotation: 0 }, { moment: 10, rotation: 1 }, { moment: 20, rotation: 3 }];
    expect(rotationAt(c, 15)).toBeCloseTo(2, 12);
    expect(rotationAt(c, 25)).toBeNull();
  });
});
