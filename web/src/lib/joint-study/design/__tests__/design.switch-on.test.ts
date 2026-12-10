/** A starting joint sized by the engine itself: what comes out holds every combination within the target. */
import { describe, expect, it } from 'vitest';
import { buildJoint } from '../../build';
import { templateStudy } from '../../scratch';
import { analyzeJointFe } from '../../../connection/fe/kernel';
import type { JointStudy } from '../../study';
import { designJoint, roundInput } from '../size';
import { DEFAULT_PREFERENCES } from '../preferences';

const names = { column: 'Column', beam: 'Beam', brace: 'Brace', rafter: 'Rafter', girder: 'Girder', chord: 'Chord', diagonal: 'Diagonal', post: 'Post', purlin: 'Purlin' };
const PROPORTIONAL = /^(bolt|bearing|slip|anchor|weldNormal)/;
const builds = (s: JointStudy) => 'input' in buildJoint(s);
const analyse = async (s: JointStudy) => {
  const input = roundInput({ ...s, quality: 'fast' }, DEFAULT_PREFERENCES.target);
  return input ? analyzeJointFe(input).cases : null;
};
const scaled = (s: JointStudy, k: number): JointStudy => ({ ...s, cases: s.cases.map((c) => ({ ...c, forces: Object.fromEntries(Object.entries(c.forces).map(([m, f]) => [m, f.map((v) => v * k)])) as typeof c.forces })) });

describe('a starting joint sized by analysis', () => {
  it('comes out within the target in every combination, in the stock asked for', async () => {
    const study = scaled(templateStudy('beamColumn', 1, 'J', names, 'C1'), 1.4);
    const prefs = { ...DEFAULT_PREFERENCES, diameters: [16, 20, 24], thicknesses: [10, 12, 16, 20, 25] };
    const out = await designJoint(study, prefs, { analyse, builds, maxAnalyses: 8 });
    expect(['ok', 'budget']).toContain(out.verdict);
    const cases = (await analyse(out.study))!;
    if (out.verdict === 'ok') {
      for (const c of cases) {
        expect(c.analysis.loadFactor).toBe(1);
        expect(c.passes).toBe(true);
        for (const k of c.checks.filter((x) => x.decides && PROPORTIONAL.test(x.kind))) expect(k.ratio, `${k.kind} ${k.part}`).toBeLessThanOrEqual(prefs.target + 1e-6);
      }
      expect(out.utilization).toBeGreaterThan(0);
      for (const l of out.low ?? []) expect(['least', 'holds']).toContain(l.why);
    }
    for (const c of out.study.connections) {
      const any = c as unknown as { plateT?: number; join?: { by: string; d?: number } };
      if (typeof any.plateT === 'number') expect(prefs.thicknesses).toContain(any.plateT);
      if (any.join?.by === 'bolts') expect(prefs.diameters).toContain(any.join.d);
    }
    expect(out.rounds.length).toBeGreaterThan(0);
  }, 600_000);
});
