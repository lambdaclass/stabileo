/**
 * A purlin pair at a ridge taken apart into its two profiles: each set off the member's axis to
 * its own side and leaning as the pair is detailed, the two together taking the member's forces.
 */
import { describe, expect, it } from 'vitest';
import { partForces, partsOf } from '../parts';
import { placedMember } from '../scratch';
import { forcesIn } from '../../connection/fe/walls';
import { sameRun } from '../../connection/fe/layout-kit';
import type { Forces6 } from '../study';

const PAIR = { profileName: 'UPN 120', arrangement: 'ridgeBack', gapMm: 200, tiltDeg: 11.31 };
const purlin = placedMember(7, 'Purlin', 'beam', 'UPN 120', { azimuth: 90, elevation: 0, roll: 0 });
const dot = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;

describe('the parts of a purlin pair', () => {
  it('are two profiles on either side of the axis, each leaning by the tilt the other way', () => {
    const parts = partsOf(purlin, PAIR)!;
    expect(parts.map((p) => p.id)).toEqual([7001, 7002]);
    const [a, b] = parts as [typeof parts[0], typeof parts[0]];
    for (const k of [0, 1, 2]) expect(a.eccentric![k]! + b.eccentric![k]!).toBeCloseTo(0, 9);
    expect(Math.abs(dot(a.eccentric!, purlin.axes[1]))).toBeGreaterThan(0.1);
    const lean = (p: typeof a) => (Math.acos(Math.min(1, Math.abs(dot(p.axes[2], purlin.axes[2])))) * 180) / Math.PI;
    expect(lean(a)).toBeCloseTo(11.31, 1);
    expect(lean(b)).toBeCloseTo(11.31, 1);
    expect(a.part).toEqual({ element: 7, share: 0.5, axes: purlin.axes });
  });

  it('take between them the forces of the member', () => {
    const forces: Forces6 = [12, -3, 4, 0.5, 6, -2];
    const sum = [0, 0, 0, 0, 0, 0];
    for (const p of partsOf(purlin, PAIR)!) forcesIn(partForces(p, forces), p.axes, purlin.axes).forEach((v, k) => { sum[k]! += v; });
    sum.forEach((v, k) => expect(v).toBeCloseTo(forces[k]!, 9));
  });

  it('is none for a section a joint keeps whole', () => {
    expect(partsOf(purlin, { profileName: 'UPN 120', arrangement: 'doubleBack', gapMm: 10 })).toBeNull();
    expect(partsOf(purlin, undefined)).toBeNull();
  });

  it('go on through the joint each in line with its own other length only', () => {
    const { placed: _, ...rest } = purlin;
    const [a1, a2] = partsOf(purlin, PAIR)!, [b1, b2] = partsOf({ ...rest, id: 8, end: 'end' }, PAIR)!;
    expect(sameRun(a1!, b1!)).toBe(true);
    expect(sameRun(a2!, b2!)).toBe(true);
    expect(sameRun(a1!, b2!)).toBe(false);
  });
});
