import { beforeAll, describe, expect, it } from 'vitest';
import { response3D } from '../response';
import { initSolver } from '../../engine/wasm-solver';
import type { AnalysisResults3D, ElementForces3D } from '../../engine/types-3d';

beforeAll(async () => { await initSolver(); });

// A crane runway beam as a small crane shed solves it: pinned both ends, two wheels on 0.1 m patches.
const runway = {"elementId":79,"length":5,"nStart":8.022161655574006,"nEnd":-7.9778383444259635,"vyStart":7.651799999999993,"vyEnd":-4.120199999999987,"vzStart":129.99999999999983,"vzEnd":-69.99999999999976,"mxStart":0.020268342119611787,"mxEnd":0.020268342119611787,"myStart":0,"myEnd":0,"mzStart":0,"mzEnd":0,"releaseMyStart":true,"releaseMyEnd":true,"releaseMzStart":true,"releaseMzEnd":true,"releaseTStart":false,"releaseTEnd":false,"qYI":0,"qYJ":0,"distributedLoadsY":[{"qI":-58.860000000000014,"qJ":-58.860000000000014,"a":0.2,"b":0.3},{"qI":-58.86000000000001,"qJ":-58.86000000000001,"a":3.2,"b":3.3}],"pointLoadsY":[],"qZI":0,"qZJ":0,"distributedLoadsZ":[{"qI":-999.9999999999999,"qJ":-999.9999999999999,"a":0.2,"b":0.3},{"qI":-1000,"qJ":-1000,"a":3.2,"b":3.3}],"distributedLoadsX":[{"qI":80,"qJ":80,"a":0.2,"b":0.3},{"qI":80,"qJ":80,"a":3.2,"b":3.3}],"pointLoadsZ":[]} as unknown as ElementForces3D;

describe('"What if?" on a member whose resultant extrema cannot be determined', () => {
  it('reads the resultant as undetermined, which the panel says in words, instead of throwing out of the page', () => {
    const result = { displacements: [], reactions: [], elementForces: [runway] } as unknown as AnalysisResults3D;
    const r = response3D(result, { members: [79], nodes: [], supports: [] });
    expect(Number.isNaN(r.moment)).toBe(true);
    expect(Number.isFinite(r.axial)).toBe(true);
  });
});
