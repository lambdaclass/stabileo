import { checkDeclaredSteelMember } from './helpers/declared-demands';
import { manualSteelDemand } from './helpers/manual-interactions';
/**
 * A steel member of variable section checked station by station: a welded I from 600 to 300 mm
 * with 100 kN·m at the deep end and 60 kN·m at the shallow one. Each station is rated against the
 * section there; the shallow end governs, and its ratio is the one a prismatic 300 mm member
 * gives under 60 kN·m with the same lengths and Cb = 1.
 */
import { beforeAll, describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import '../../store/index';
import { checkVariableSteelMember, steelGoverningRatio, type SteelMemberDemand } from '../verification-service';
import { toSectionFields } from '../../section/section-choice';
import { computeSectionProperties } from '../../data/section-shapes';
import { profileByName, profileToSectionFull } from '../../data/steel-profiles';
import { initSolver } from '../wasm-solver';

const I = (h: number) => {
  const params = { h, b: 0.2, tw: 0.008, tf: 0.012 };
  return modelStore.addSection(toSectionFields({ kind: 'built', name: `I${h}`, shapeType: 'I-custom', params, props: computeSectionProperties('I-custom', params)!, rotationDeg: 0 }, 0) as never);
};
let sections = new Map<number, unknown>(), deepId = 0, shallowId = 0;
beforeEach(() => { modelStore.clear(); deepId = I(0.6); shallowId = I(0.3); sections = new Map(modelStore.sections); });
const material = { fy: 240, fu: 370, e: 200000 } as never;
const st = (t: number, my: number) => ({ t, x: 6 * t, n: 0, vy: 0, vz: 20, my, mz: 0, torsion: 0 });
const stations = { elementId: 1, length: 6, stationTs: [0, 1], comboResults: [{ comboId: 1, comboName: 'U', stations: [st(0, -100), st(1, -60)] }] };

describe('a steel member of variable section', () => {
  it('rates each station against the section there, and names the governing one', () => {
    const v = checkVariableSteelMember(1, { sectionId: deepId, variableSection: { sectionJ: shallowId } }, sections as never, material, stations, { L: 6, Lb: 6 })!;
    expect(v).not.toBeNull();
    const demand = (M: number): SteelMemberDemand => ({ Nc: 0, Nt: 0, MuStrong: M, MuWeak: 0, Vu: 20, VuStrong: 20, VuWeak: 0, diagram: [] });
    const shallow = checkDeclaredSteelMember(1, manualSteelDemand(demand(60)), sections.get(shallowId)! as never, material, { L: 6, Lb: 6 })!;
    const deep = checkDeclaredSteelMember(1, manualSteelDemand(demand(100)), sections.get(deepId)! as never, material, { L: 6, Lb: 6 })!;
    const worst = Math.max(steelGoverningRatio(shallow), steelGoverningRatio(deep));
    expect(steelGoverningRatio(v)).toBeCloseTo(worst, 9);
    expect(v.steps[0]).toContain('sección variable');
  });
});

describe('a steel member between two catalogue profiles', () => {
  beforeAll(async () => { await initSolver(); });
  const profile = (name: string) => { const p = profileByName(name)!; return modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p), fabrication: 'rolled' } as never); };
  const span = (peak: number) => {
    const ts = [0, 0.25, 0.5, 0.75, 1];
    return { elementId: 1, length: 6, stationTs: ts, comboResults: [{ comboId: 1, comboName: 'U', stations: ts.map((t) => ({ t, x: 6 * t, n: 0, vy: 0, vz: (4 * peak * (1 - 2 * t)) / 6, my: 4 * peak * t * (1 - t), mz: 0, torsion: 0 })) }] };
  };
  const check = (i: number, j: number, peak: number) => checkVariableSteelMember(1, { sectionId: i, variableSection: { sectionJ: j } }, modelStore.sections as never, material, span(peak), { L: 6, Lb: 6 })!;
  const uniform = (id: number, peak: number) => checkVariableSteelMember(1, { sectionId: id }, modelStore.sections as never, material, span(peak), { L: 6, Lb: 6 })!;

  it.each([['IPE 300', 'IPE 400'], ['HEB 200', 'HEB 300'], ['UPN 200', 'UPN 300']])('%s to %s reads the span between its ends', (from, to) => {
    const i = profile(from), j = profile(to), v = check(i, j, 60);
    expect(v.flexureZ.Mu).toBeGreaterThanOrEqual(45);
    expect(v.steps[0]).toMatch(/t = 0\.(25|50)/);
    expect(v.flexureZ.ratio).toBeLessThan(uniform(i, 60).flexureZ.ratio);
    expect(v.flexureZ.ratio).toBeGreaterThan(uniform(j, 60).flexureZ.ratio);
    expect(check(i, j, 2000).overallStatus).toBe('fail');
  });

  it('a profile to a copy of itself is the uniform member', () => {
    const i = profile('IPE 300'), copy = profile('IPE 300');
    for (const peak of [30, 60, 200]) {
      const v = check(i, copy, peak), whole = uniform(i, peak);
      expect(v.overallStatus).toBe(whole.overallStatus);
      expect(Math.abs(steelGoverningRatio(v) / steelGoverningRatio(whole) - 1)).toBeLessThan(0.01);
    }
  });

  it('each check is read where it is worst, a slender end or the span', () => {
    const i = profile('IPE 300'), j = profile('IPE 400'), loads = span(40);
    const pressed = { ...loads, comboResults: loads.comboResults.map((c) => ({ ...c, stations: c.stations.map((x) => ({ ...x, n: -120 })) })) };
    const v = checkVariableSteelMember(1, { sectionId: i, variableSection: { sectionJ: j } }, modelStore.sections as never, material, pressed, { L: 6, Lb: 6 })!;
    expect(v.slenderness!.ratio).toBeGreaterThan(v.interaction!.ratio);
    expect(v.flexureZ.Mu).toBeGreaterThan(39);
    const at = (k: 'flexure' | 'compression') => (v.governingCombos![k] as { t?: number }).t;
    expect(at('flexure')).toBeGreaterThan(0);
    expect(at('compression')).toBe(0);
  });

  it('a station with no profile to read holds the member', () => {
    const i = profile('IPE 300'), j = profile('IPE 400');
    modelStore.updateSection(j, { shape: undefined } as never);
    const v = check(i, j, 30);
    expect(v.overallStatus).toBe('held');
    expect(v.notEvaluated).toContainEqual(expect.objectContaining({ key: 'c301.refuse.unreadStation' }));
  });
});
