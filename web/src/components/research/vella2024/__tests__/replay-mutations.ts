import type { SnapRun } from '../observations';

export const mutations: Record<string, (r: SnapRun) => void> = {
  'missing seeded peaks'(r) {
    Object.assign(r.outcome, { thetaBefore: 0, thetaBeforeMuA: 0, amplification: null, amplificationFromMuA: null });
  },
  'inflated fold peak'(r) {
    r.outcome.thetaDuring! *= 2;
    r.outcome.amplification = r.outcome.thetaDuring! / r.outcome.thetaBefore;
  },
  'inflated bifurcation peak'(r) {
    r.outcome.thetaDuringMuA! *= 2;
    r.outcome.amplificationFromMuA = r.outcome.thetaDuringMuA! / r.outcome.thetaBeforeMuA;
  },
  'missing positive midpoint'(r) {
    for (const f of r.frames) {
      f.height = -Math.abs(f.height);
      f.z[r.settings.n / 2] = -Math.abs(f.z[r.settings.n / 2]);
    }
    r.trace.height = r.trace.height.map(h => -Math.abs(h));
  },
  'missing inverted midpoint'(r) {
    r.outcome.tSnap = r.frames[0].t;
    r.outcome.muSnap = r.frames[0].mu;
    for (const f of r.frames) f.height = f.z[r.settings.n / 2] = 1;
    r.trace.height.fill(1);
  },
  'premature crossing'(r) {
    r.outcome.tSnap = r.frames[0].t;
    r.outcome.muSnap = r.frames[0].mu;
  },
  'late end of the first jump'(r) { r.outcome.tEnd = r.frames.at(-1)!.t; },
  'missing interior node'(r) { r.frames[1].x.splice(1, 1); r.frames[1].z.splice(1, 1); },
  'raised left clamp'(r) { r.frames[1].z[0] = 0.01; },
  'raised right clamp'(r) { r.frames[1].z[r.settings.n] = 0.01; },
  'translated clamp pair'(r) { r.frames[1].x = r.frames[1].x.map(x => x + 0.01); },
  'incorrect clamp span'(r) { r.frames[1].x = r.frames[1].x.map(x => x / 2); },
  'conflicting heights'(r) {
    const i = r.trace.t.findIndex(t => t !== r.frames.at(-1)!.t && r.frames.some(f => f.t === t));
    r.trace.height[i] *= 2;
  },
  'conflicting shortening'(r) {
    const i = r.trace.t.findIndex(t => t !== r.frames.at(-1)!.t && r.frames.some(f => f.t === t));
    r.trace.mu[i] += Number.EPSILON;
  },
};
