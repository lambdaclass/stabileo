/**
 * The evidence of joints of the catalogue, with the engine: each balances as a whole and every
 * step meets the tolerance; a mesh study reads every quantity on four meshes and the engine's
 * grid convergence index judges each. The welded beam to column, whose utilization is the peak
 * plastic strain at a weld toe, a singularity, stays a diagnostic however fine the mesh: what the
 * evidence is for. Plates started out of true carry the mode they were given.
 */
import { describe, expect, it } from 'vitest';
import { buildJoint } from '../build';
import { templateStudy, type JointTemplate } from '../scratch';
import { analyzeJointFe, gridConvergenceFe } from '../../connection/fe/kernel';
import { evidenceOf, meshSize, meshStudyInputs, studyQuantities } from '../verification';
import type { JointStudy } from '../study';

const names = { column: 'Column', beam: 'Beam', brace: 'Brace', rafter: 'Rafter', girder: 'Girder', chord: 'Chord', diagonal: 'Diagonal', post: 'Post', purlin: 'Purlin' };
const verdicts = ['verified', 'uncorroborated', 'coarse', 'bounded', 'rejected', 'insensitive'];

function built(template: JointTemplate, patch: Partial<JointStudy> = {}) {
  const study = { ...templateStudy(template, 1, 'J', names, 'C1'), quality: 'fast' as const, findLimit: false, ...patch };
  const b = buildJoint(study);
  if (!('input' in b)) throw new Error(b.blockedKey);
  return b.input;
}

describe('the grid convergence index through the kernel', () => {
  it('gives back the engine’s study of Celik’s worked example', () => {
    const h = (n: number) => Math.sqrt(1 / n);
    const s = gridConvergenceFe({ grids: [{ size: h(18000), value: 6.063 }, { size: h(8000), value: 5.972 }, { size: h(4500), value: 5.863 }] });
    expect(s.regime).toBe('converging');
    expect(s.order!).toBeCloseTo(1.53, 2);
    expect(s.gciFine!).toBeCloseTo(0.022, 3);
    expect(s.verdict).toBe('uncorroborated');
  });
});

describe('a joint’s evidence and mesh study', () => {
  it('balance as a whole, meet the tolerance, and study every quantity on the mesh in use and three finer ones', () => {
    const input = built('beamColumnWelded', { quality: 'normal' });
    const base = analyzeJointFe(input).cases[0]!;
    const e = evidenceOf(base, input.options!.control!.tolerance, false, null);
    expect(e.balance!.passes).toBe(true);
    expect(e.balance!.force).toBeLessThan(1e-6);
    expect(e.residual!.largest).toBeLessThanOrEqual(input.options!.control!.tolerance);
    expect(e.concerns).toEqual(['meshNotStudied']);
    const finer = meshStudyInputs(input, base.id).map((j) => analyzeJointFe(j).cases[0]!);
    const results = [base, ...finer];
    const sizes = results.map(meshSize);
    expect(sizes.every((s, k) => k === 0 || s < sizes[k - 1]! / 1.3), `each mesh at least 1.3 times finer than the last: ${sizes}`).toBe(true);
    const quantities = studyQuantities(results);
    for (const q of quantities) {
      expect(q.grids[0]!.size).toBeCloseTo(sizes[0]!, 12);
      if (q.study) expect(verdicts).toContain(q.study.verdict);
    }
    expect(quantities.map((q) => q.key)).toEqual(expect.arrayContaining(['utilization', 'turn', 'welds']));
    const turn = quantities.find((q) => q.key === 'turn')!;
    expect(turn.study!.spread!).toBeLessThan(0.05);
    const plates = quantities.find((q) => q.key === 'plates')!;
    expect(['verified', 'insensitive', 'bounded']).not.toContain(plates.study!.verdict);
    const utilization = quantities.find((q) => q.key === 'utilization')!;
    expect(utilization.grids.map((g) => g.value)).toEqual(plates.grids.map((g) => g.value));
    const judged = evidenceOf(base, input.options!.control!.tolerance, false, utilization);
    expect(judged.state).toBe('diagnostic');
    expect(judged.concerns).toEqual(['mesh']);
  }, 600_000);

  it('start the plates out of true by the mode asked, by EN 1993-1-5 when no amplitude is given', () => {
    const input = built('beamColumnWelded', { analyses: { geometric: true, imperfection: { mode: 0, amplitude: null, reversed: false } } });
    expect(input.options!.geometric).toBe(true);
    expect(input.options!.imperfection).toEqual({ mode: 0, reversed: false });
    const r = analyzeJointFe(input).cases[0]!;
    const im = r.analysis.imperfection!;
    expect(im.mode).toBe(0);
    expect(im.amplitude).toBeGreaterThan(0);
    expect(im.factor).toBeGreaterThan(1);
    const plate = input.plates?.find((p) => p.id === im.plate);
    expect(plate || im.plate.includes('/')).toBeTruthy();
    expect(r.analysis.balance!.passes).toBe(true);
    const given = built('beamColumnWelded', { analyses: { geometric: true, imperfection: { mode: 0, amplitude: 1.5, reversed: true } } });
    expect(given.options!.imperfection).toEqual({ mode: 0, amplitude: 0.0015, reversed: true });
    expect(analyzeJointFe(given).cases[0]!.analysis.imperfection!.amplitude).toBeCloseTo(0.0015, 12);
  }, 600_000);
});
