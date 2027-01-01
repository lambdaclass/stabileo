import { beforeAll, describe, expect, it } from 'vitest';
import { response3D } from '../response';
import { initSolver } from '../../engine/wasm-solver';
import type { AnalysisResults3D, ElementForces3D } from '../../engine/types-3d';

beforeAll(async () => { await initSolver(); });

// A crane runway beam as a small crane shed solves it: pinned both ends, two wheels on 0.1 m patches.
const runway = {"elementId":79,"length":5,"nStart":8.022161655574006,"nEnd":-7.9778383444259635,"vyStart":7.651799999999993,"vyEnd":-4.120199999999987,"vzStart":129.99999999999983,"vzEnd":-69.99999999999976,"mxStart":0.020268342119611787,"mxEnd":0.020268342119611787,"myStart":0,"myEnd":0,"mzStart":0,"mzEnd":0,"releaseMyStart":true,"releaseMyEnd":true,"releaseMzStart":true,"releaseMzEnd":true,"releaseTStart":false,"releaseTEnd":false,"qYI":0,"qYJ":0,"distributedLoadsY":[{"qI":-58.860000000000014,"qJ":-58.860000000000014,"a":0.2,"b":0.3},{"qI":-58.86000000000001,"qJ":-58.86000000000001,"a":3.2,"b":3.3}],"pointLoadsY":[],"qZI":0,"qZJ":0,"distributedLoadsZ":[{"qI":-999.9999999999999,"qJ":-999.9999999999999,"a":0.2,"b":0.3},{"qI":-1000,"qJ":-1000,"a":3.2,"b":3.3}],"distributedLoadsX":[{"qI":80,"qJ":80,"a":0.2,"b":0.3},{"qI":80,"qJ":80,"a":3.2,"b":3.3}],"pointLoadsZ":[]} as unknown as ElementForces3D;

// #2250: a band a few rounding steps wide, whose shear peak falls between two adjacent normalized stations.
const sliver = (() => {
  const length = 3, a = 1.75, b = a + 2 * Number.EPSILON, q = 2 ** 52;
  return { ...runway, length, nStart: 0, nEnd: 0, vyStart: 0, vyEnd: 0, vzStart: 0, vzEnd: 0, mxStart: 0, mxEnd: 0,
    distributedLoadsX: [], distributedLoadsY: [], distributedLoadsZ: [{ qI: q, qJ: -q, a, b }] };
})() as unknown as ElementForces3D;

const read = (member: ElementForces3D) =>
  response3D({ displacements: [], reactions: [], elementForces: [member] } as unknown as AnalysisResults3D, { members: [79], nodes: [], supports: [] });

/** The bending moment under the two patches by statics, sampled finely. */
function sampledPeak(): number {
  const patches = [{ a: 0.2, b: 0.3 }, { a: 3.2, b: 3.3 }];
  const moment = (end: number, q: number, x: number) => end * x - patches.reduce((s, p) => s + (x <= p.a ? 0 : q * (Math.min(x, p.b) - p.a) * (x - (p.a + Math.min(x, p.b)) / 2)), 0);
  let peak = 0;
  for (let k = 0; k <= 500_000; k++) { const x = (5 * k) / 500_000; peak = Math.max(peak, Math.hypot(moment(130, 1000, x), moment(7.6518, 58.86, x))); }
  return peak;
}

describe('"What if?" on a member whose resultant peaks where two pieces of its diagram meet', () => {
  it('reads the peak statics gives', () => {
    expect(read(runway).moment).toBeCloseTo(sampledPeak(), 6);
  });
});

describe('"What if?" on a member whose resultant extrema cannot be determined', () => {
  it('reads the resultant as undetermined, which the panel says in words, instead of throwing out of the page', () => {
    const r = read(sliver);
    expect(Number.isNaN(r.shear)).toBe(true);
    expect(Number.isFinite(r.axial)).toBe(true);
  });

  it('reads it as undetermined on a load that is not a number', () => {
    const r = read({ ...runway, distributedLoadsZ: runway.distributedLoadsZ.map((l) => ({ ...l, qJ: NaN })) });
    expect(Number.isNaN(r.moment)).toBe(true);
    expect(Number.isFinite(r.axial)).toBe(true);
  });

  it('reads the runway beam, whose two moments peak at the same point under a wheel', () => {
    // Both shears vanish at x = 3.2 + 30/1000 = 3.23 m, inside the second patch.
    const My = 130 * 3.23 - 100 * (3.23 - 0.25) - (1000 * 0.03 ** 2) / 2;
    const Mz = 7.6518 * 3.23 - 5.886 * (3.23 - 0.25) - (58.86 * 0.03 ** 2) / 2;
    expect(read(runway).moment).toBeCloseTo(Math.hypot(My, Mz), 9);
  });
});
