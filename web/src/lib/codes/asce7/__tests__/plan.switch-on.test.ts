import { describe, it, expect } from 'vitest';
import { buildLoadPlan, type LoadModelData, type LoadPlanInput } from '../../../engine/loads/load-plan';
import { bindRole, defaultRegulations, unsetBinding, type ProjectRegulations } from '../../roles';
import { FAMILY_STACKS } from '../../families/stacks';
import { modelFeatures } from '../../../provenance/model-features';
import { ADAPTER } from '../inputs';
import { designPressure, kz, MIN_ROOF_KNM2, MIN_WALL_KNM2, wallCp } from '../wind';
import { windHeightField } from '../../../engine/loads/wind-pressure-field';
import { otherRefusals } from '../../__tests__/family-plan-helpers';
import { MPH, PSF } from '../refs';
import { PERIOD_PARAMETERS, responseCoefficient } from '../seismic';
import { RHO_HIGH_SDC } from '../seismic-plan';

function frame(storeys = 3, bay = 6, h = 3.5): LoadModelData {
  const nodes = new Map<number, { id: number; x: number; y: number; z?: number }>();
  const elements = new Map<number, { id: number; nodeI: number; nodeJ: number; sectionId: number; materialId: number }>();
  let nid = 1, eid = 1;
  const grid: number[][] = [];
  for (let s = 0; s <= storeys; s++) {
    const lvl: number[] = [];
    for (const [x, y] of [[0, 0], [bay, 0], [bay, bay], [0, bay]]) { nodes.set(nid, { id: nid, x: x!, y: y!, z: s * h }); lvl.push(nid++); }
    grid.push(lvl);
  }
  for (let s = 0; s < storeys; s++) {
    for (let i = 0; i < 4; i++) elements.set(eid, { id: eid++, nodeI: grid[s]![i]!, nodeJ: grid[s + 1]![i]!, sectionId: 1, materialId: 1 });
    for (let i = 0; i < 4; i++) elements.set(eid, { id: eid++, nodeI: grid[s + 1]![i]!, nodeJ: grid[s + 1]![(i + 1) % 4]!, sectionId: 1, materialId: 1 });
  }
  return { nodes, elements, sections: new Map([[1, { id: 1, a: 0.09 }]]), materials: new Map([[1, { id: 1, rho: 25 }]]), loadCases: [] };
}

function usRegulations(): ProjectRegulations {
  const reg = defaultRegulations();
  for (const [role, id] of Object.entries(FAMILY_STACKS.us) as Array<[keyof ProjectRegulations, string | null]>) {
    reg[role] = id ? { ...bindRole(role, id), configComplete: true, state: 'applied', appliedAtRevision: 0 } : unsetBinding(role);
  }
  return reg;
}

const V = 115 * MPH;
function input(over: Partial<LoadPlanInput> = {}): LoadPlanInput {
  return {
    regulations: usRegulations(), model: frame(), dead: [{ labelKey: 'a', q: 2 }], occupancyKey: 'offices', tributaryWidth: 3,
    reductionElementKind: 'interiorBeam', floorsSupported: 1, applyLiveReduction: false, generateCombinations: true,
    wind: { enabled: true, basicSpeed: 0, exposure: 'B', enclosure: 'enclosed', siteAltitudeM: 0, kzt: 1, kztSurveyed: false, roofSlopeDeg: 0, rigid: true, directions: { x: true, y: true } },
    snow: { enabled: true, pg: 0, source: '', terrain: 'C', exposure: 'partial', thermal: 'normal', category: 'II', roofKind: 'mono', slippery: false } as LoadPlanInput['snow'],
    seismic: { enabled: true, coefficient: 0, liveParticipation: null, directions: { x: true, y: true }, vertical: true },
    codeInputs: {
      [ADAPTER.wind]: { V, exposure: 'C' },
      [ADAPTER.snow]: { pg: 30 * PSF },
      [ADAPTER.seismic]: { sds: 1.0, sd1: 0.6, s1: 0.5, tl: 8, systemKey: 'steelSMF', periodKey: 'steelMRF' },
    },
    ...over,
  };
}

describe('Table 12.2-1 governs generated seismic cases', () => {
  const spectra = {
    B: { sds: 0.2, sd1: 0.1, s1: 0.1 }, C: { sds: 0.4, sd1: 0.15, s1: 0.1 },
    D: { sds: 1, sd1: 0.6, s1: 0.5 }, E: { sds: 1, sd1: 0.6, s1: 0.8 },
    F: { sds: 1, sd1: 0.6, s1: 0.8, riskCategory: 'IV' },
  };
  const plan = (systemKey: string, category: keyof typeof spectra, feet: number) => buildLoadPlan(input({
    model: frame(2, 6, feet * 0.3048 / 2), occupancyKey: 'residentialPrivate', wind: undefined, snow: undefined,
    codeInputs: { [ADAPTER.seismic]: { ...spectra[category], systemKey, r: 3, cd: 3, omega0: 3, tl: 8 } },
  }));
  const check = (systemKey: string, category: keyof typeof spectra, feet: number, allowed: boolean) => {
    const p = plan(systemKey, category, feet);
    if (allowed) {
      expect(p.blockedKeys).toEqual([]);
      expect(p.factors.baseShear?.value).toBeGreaterThan(0);
      expect(p.nodal.some(n => n.caseType === 'E' && n.fx !== 0)).toBe(true);
    } else {
      expect(p.outcome).toBe('BLOCKED');
      expect(p.blockedKeys.map(m => m.key)).toContain('loads.asce7.seismic.blocked.systemEligibility');
      expect(p.factors.baseShear).toBeUndefined();
      expect(p.cases.filter(c => c.type === 'E')).toEqual([]);
      expect(p.nodal.filter(n => n.caseType === 'E')).toEqual([]);
    }
  };

  it('rechecks archived categories and heights with the same row limits as generation', () => {
    for (const [systemKey, sdc, height, affected] of [
      ['steelNotDetailed', 'C', 10, false], ['steelNotDetailed', 'D', 10, true],
      ['steelSCBF', 'F', 30.48, false], ['steelSCBF', 'F', 30.49, true],
      ['steelSMF', 'F', 60, false], ['custom', 'D', 10, true],
    ] as const) {
      const levels = [{ elevation: 8 }, { elevation: height + 8 }];
      const derivation = [{ key: 'loads.asce7.seismic.derivation.category', params: { sdc } }];
      const snapshot = { designData: { loadBasis: { levels, derivation } },
        regulations: { roles: { seismic: { adapterId: 'asce7-22-seismic', settings: { codeInput: { systemKey } } } } } };
      expect(modelFeatures(snapshot).has('unverifiedUsSeismicSystem'), [systemKey, sdc, height].join(' ')).toBe(affected);
    }
  });

  it.each(['steelNotDetailed', 'steelOMF', 'concreteIMF', 'ordinaryRCWallBearing', 'ordinaryRCWallFrame'])('checks both sides of the C/D boundary for %s', system => {
    check(system, 'C', 30, true);
    check(system, 'D', 30, false);
  });
  it('checks the B/C boundary for ordinary concrete moment frames and unverified custom coefficients', () => {
    check('concreteOMF', 'B', 30, true);
    check('concreteOMF', 'C', 30, false);
    check('custom', 'D', 30, false);
  });
  it.each(['steelIMF', 'steelOCBF'])('checks the tabulated 35 ft limit for %s', system => {
    check(system, 'D', 34.999, true);
    check(system, 'D', 35, true);
    check(system, 'D', 35.001, false);
    check(system, 'E', 30, system === 'steelOCBF');
    check(system, 'F', 30, false);
  });
  it.each(['steelEBF', 'steelSCBF', 'steelBRBF', 'specialRCWallBearing', 'specialRCWallFrame'])('uses each category’s height limit for %s', system => {
    for (const category of ['D', 'E', 'F'] as const) {
      const limit = category === 'F' ? 100 : 160;
      check(system, category, limit - 0.001, true);
      check(system, category, limit, true);
      check(system, category, limit + 0.001, false);
    }
  });
  it.each(['steelSMF', 'concreteSMF', 'dualSMFSCBF', 'dualSMFSpecialRCWall'])('retains the unlimited Table 12.2-1 row for %s', system => {
    check(system, 'F', 161, true);
  });
});

describe('a plan generated with the ASCE/SEI 7-22 stack', () => {
  const plan = buildLoadPlan(input());

  it.each(['F', 'H', 'T'] as const)('blocks automatic ultimate design with applied %s', symbol => {
    const model = frame();
    const special = {
      F: { fluid: { levelZ: 3, gamma: 10, inside: { x: 2, y: 1 } } },
      H: { soil: { gradeZ: 3, gamma: 18, k: 0.5, surcharge: 0, side: { x: 2, y: 1 } } },
      T: { thermal: { dtUniform: 10, dtGradient: 0 } },
    }[symbol];
    const source = input({ occupancyKey: 'residentialPrivate',
      model: { ...model, quads: new Map([[501, { id: 501, nodes: [1, 2, 6, 5], thickness: 0.2, materialId: 1 }]]) },
      ...special,
    });
    for (const combinationSet of ['both', 'ultimate'] as const) {
      const plan = buildLoadPlan({ ...source, combinationSet });
      expect(plan.blockedKeys).toContainEqual({ key: 'loads.asce7.combo.notCombined', params: { symbols: symbol } });
      expect(plan.outcome).toBe('BLOCKED');
      expect(plan.combinations).toEqual([]);
    }
    const project = { id: 'user', terms: [{ symbol, factor: 1 }], label: symbol, refs: [], notes: [] };
    const manual = buildLoadPlan({ ...source, projectCombinations: [project] });
    expect(manual.cases.some(c => c.type === symbol)).toBe(true);
    expect(manual.combinations.map(c => c.label)).toContain(symbol);
  });

  it('refuses offices by name under §4.4: their 2,000 lb concentrated load is not placed', () => {
    expect(plan.outcome).toBe('BLOCKED');
    expect(plan.blockedKeys.map((m) => m.key)).toEqual(['loads.asce7.blocked.concentratedLive']);
    expect(plan.blockedKeys[0]!.params?.force).toBeCloseTo(2000 * 4.448222e-3, 2);
    expect(plan.refs.map((r) => r.clause)).toContain('4.4');
  });

  it('is ready for an occupancy with no concentrated load and no roof, and refuses a roof (Table 4.3-1, 300 lb)', () => {
    const p = buildLoadPlan(input({ occupancyKey: 'residentialPrivate' }));
    expect(p.blockedKeys).toEqual([]);
    expect(p.outcome).toBe('READY');
    const roofed = buildLoadPlan(input({ occupancyKey: 'residentialPrivate', roof: { use: 'occupancy', occupancyKey: 'roofOrdinary', dead: 1, slopeDeg: 0 } }));
    expect(roofed.blockedKeys.map((m) => m.key)).toEqual(['loads.asce7.blocked.concentratedRoof']);
  });

  it('has the actions of every role', () => {
    const count = (t: string) => plan.cases.filter((c) => c.type === t).length;
    expect(count('D')).toBe(1);
    expect(count('L')).toBe(1);
    expect(count('S')).toBe(1);
    expect(count('W')).toBe(32);
    expect(plan.cases.filter((c) => c.nameKey === 'autoLoad.windMinimumCase')).toHaveLength(4);
    expect(count('E')).toBe(4);
    expect(plan.generatedBy).toBe('asce7-22-basis');
  });

  it('the live load is Table 4.3-1 offices, 50 psf', () => {
    expect(plan.factors.occupancy.value).toBeCloseTo(50 * PSF, 9);
    const live = plan.distributed.filter((d) => d.caseType === 'L');
    expect(Math.max(...live.map((d) => Math.abs(d.q)))).toBeGreaterThan(0);
  });

  it('qh = 0,613 Kz V² at the roof, and the windward + leeward pressure carried up the columns over the whole height', () => {
    expect(plan.factors.windQh!.value).toBeCloseTo(0.613 * kz(10.5, 'C') * V * V, 6);
    const first = plan.cases.findIndex((c) => c.type === 'W' && c.nameKey.startsWith('autoLoad.windCase1'));
    expect(plan.nodal.filter((n) => n.caseType === 'W' && n.caseIndex === first)).toEqual([]);
    const lateral = plan.distributed.filter((d) => d.caseType === 'W' && d.caseIndex === first)
      .reduce((s, d) => s + ((d.qX ?? 0) + (d.qXJ ?? d.qX ?? 0)) / 2 * ((d.b ?? 0) - (d.a ?? 0)), 0);
    const qh = plan.factors.windQh!.value, cp = wallCp(1);
    const net = (z: number) => (designPressure(0.613 * kz(z, 'C') * V * V, qh, cp.windward, 0) - designPressure(qh, qh, cp.leeward, 0)) / 1000;
    const n = 2000, dz = 10.5 / n;
    let integral = 0;
    for (let k = 0; k < n; k++) integral += net((k + 0.5) * dz) * dz;
    expect(Math.abs(lateral)).toBeCloseTo(integral * 6, 1);
  });

  it('V = Cs·W with W of §12.7.2 (no live load for offices), distributed by §12.8.3 with ρ = 1.3 in Seismic Design Category D', () => {
    const W = plan.factors.seismicWeight!.value;
    const elevated = plan.levels.filter((l) => l.elevation > 0);
    expect(W).toBeCloseTo(elevated.reduce((s, l) => s + l.selfWeightKN + l.superimposedKN, 0), 6);
    const ta = PERIOD_PARAMETERS.steelMRF!.ct * 10.5 ** 0.8;
    const cs = responseCoefficient({ sds: 1, sd1: 0.6, s1: 0.5, r: 8, ie: 1, t: ta, tl: 8 }).cs;
    expect(plan.factors.baseShear!.value).toBeCloseTo(cs * W, 6);
    const ex = plan.cases.findIndex((c) => c.type === 'E');
    const fx = plan.nodal.filter((n) => n.caseType === 'E' && n.caseIndex === ex).reduce((s, n) => s + n.fx, 0);
    expect(fx).toBeCloseTo(RHO_HIGH_SDC * cs * W, 6);
  });

  it('combines by §2.3.1 and §2.3.6 with Ev = 0,2·S_DS·D, each combination saying it is ASCE 7-22', () => {
    const labels = plan.combinations.map((c) => c.label);
    for (const want of ['1.4 D', '1.2 D + 1.6 L + 0.3 S', '1.2 D + 1.0 S + 0.5 L', '1.2 D + 1.0 W + 0.5 L + 0.3 S', '0.9 D + 1.0 W', '1.4 D + 1.0 E + 0.5 L + 0.15 S', '0.7 D + 1.0 E']) {
      expect(labels).toContain(want);
    }
    expect(plan.combinations.every((c) => c.origin?.code === 'asce7-22-basis' && c.origin.family === 'aci-aisc')).toBe(true);
  });

  it('pm of §7.3.3 governs the flat roof: 30 psf for Risk Category II', () => {
    const s = plan.cases.find((c) => c.type === 'S')!;
    expect(Number(s.nameParams!.ps)).toBeCloseTo(30 * PSF, 3);
  });

  it.each(['width', 'panels'] as const)('ASCE 7-22 snow mass and derivation at the threshold in %s mode', mode => {
    const planFor = (pf: number) => buildLoadPlan(input({ gravity: { mode }, tributaryWidth: 1.5,
      occupancyKey: 'residentialPrivate', codeInputs: { ...input().codeInputs, [ADAPTER.snow]: { pg: pf / 0.7, ce: 1, ct: 1 } },
    }));
    const dry = planFor(0).factors.seismicWeight!.value;
    for (const psf of [40, 45 - 0.0001, 45, 45 + 0.0001, 50]) {
      const pf = psf * PSF;
      const p = planFor(pf);
      const share = psf > 45 ? 0.15 : 0;
      expect(p.factors.seismicWeight!.value - dry, String(psf)).toBeCloseTo(share * pf * 36, 8);
      expect(p.derivation).toContainEqual(expect.objectContaining({
        key: 'loads.asce7.seismic.derivation.weight22', params: expect.objectContaining({ snow: share, threshold: 45 }),
      }));
    }
  });

  it.each(['width', 'panels'] as const)('counts flat-roof snow mass on a zero-Cs roof in %s mode', mode => {
    const run = (pg: number, cs: number) => buildLoadPlan(input({ occupancyKey: 'residentialPrivate',
      tributaryWidth: 1.5, gravity: { mode },
      codeInputs: { ...input().codeInputs, [ADAPTER.snow]: { pg, ce: 1, ct: 1, roofSlopeDeg: 60, cs } },
    }));
    const pg = 70 * PSF;
    const steep = run(pg, 0), retained = run(pg, 1), dry = run(0, 0);
    expect(steep.outcome).toBe('READY');
    expect(steep.distributed.filter(load => load.caseType === 'S').every(load => load.q === 0 && (load.qJ ?? 0) === 0)).toBe(true);
    expect(steep.nodal.filter(load => load.caseType === 'S').every(load => load.fz === 0)).toBe(true);
    expect(steep.factors.seismicWeight!.value - dry.factors.seismicWeight!.value).toBeCloseTo(0.15 * 0.7 * pg * 36, 8);
    expect(steep.factors.baseShear!.value).toBeCloseTo(retained.factors.baseShear!.value, 8);
    expect(steep.factors.baseShear!.value).toBeGreaterThan(dry.factors.baseShear!.value);
    expect(run(29 * PSF / 0.7, 0).factors.seismicWeight!.value).toBe(dry.factors.seismicWeight!.value);
  });

  it('§12.7.2(4) takes pf whatever the slope: a slippery roof\'s smaller ps does not lower the weight', () => {
    const W = (slippery: boolean) => {
      const p = buildLoadPlan(input({ occupancyKey: 'residentialPrivate', codeInputs: { ...input().codeInputs, [ADAPTER.snow]: { pg: 70 * PSF, ce: 1, ct: 1, slippery, cs: slippery ? 0.5 : 1 } } }));
      return p.factors.seismicWeight!.value;
    };
    expect(W(true)).toBeCloseTo(W(false), 6);
  });

  it('blocks by name when a required value is missing', () => {
    const p = buildLoadPlan(input({ codeInputs: { [ADAPTER.wind]: { exposure: 'C' }, [ADAPTER.snow]: { pg: 1 }, [ADAPTER.seismic]: { sds: 1, sd1: 0.6, tl: 8 } } }));
    expect(p.outcome).toBe('BLOCKED');
    expect(p.blockedKeys.map((m) => m.key)).toContain('loads.asce7.wind.blocked.noSpeed');
    expect(p.blockedKeys.map((m) => m.key)).toContain('loads.asce7.seismic.blocked.noS1');
  });

  it('refuses the seismic plan without S1, which sets categories E and F and Eq. 12.8-6', () => {
    const p = buildLoadPlan(input({ codeInputs: { ...input().codeInputs, [ADAPTER.seismic]: { sds: 1.0, sd1: 0.6, tl: 8 } } }));
    expect(p.outcome).toBe('BLOCKED');
    expect(otherRefusals(p)).toEqual(['loads.asce7.seismic.blocked.noS1']);
    expect(otherRefusals(buildLoadPlan(input({ codeInputs: { ...input().codeInputs, [ADAPTER.seismic]: { sds: 1.0, sd1: 0.6, s1: 0, tl: 8 } } })))).toEqual([]);
  });

  it('the 30 % companion carries its own accidental torsion, 5 % of the plan across it', () => {
    const model = frame(3, 6, 3.5);
    for (const n of model.nodes.values()) if (n.x > 0) n.x = 12;
    const p = buildLoadPlan(input({ model, codeInputs: { ...input().codeInputs, [ADAPTER.seismic]: { sds: 1.0, sd1: 0.6, s1: 0.5, tl: 8, orthogonal: true } } }));
    const e = p.cases.map((c, i) => [c, i] as const).filter(([c]) => c.type === 'E' && c.nameKey === 'loads.asce7.case.seismicOrthEcc');
    const of = (i: number) => p.nodal.filter((n) => n.caseType === 'E' && n.caseIndex === i);
    const torque = (i: number) => of(i).reduce((s, n) => {
      const at = model.nodes.get(n.nodeId)!;
      return s + (at.x - 6) * n.fy - (at.y - 3) * n.fx + (n.mz ?? 0);
    }, 0);
    const sum = (i: number, k: 'fx' | 'fy' | 'mz') => (k === 'mz' ? torque(i) : of(i).reduce((s, n) => s + n[k], 0));
    const byDir = (d: string) => e.find(([c]) => c.nameParams!.dir === d && c.nameParams!.sign === '+')![1];
    const x = byDir('X'), y = byDir('Y');
    expect(sum(x, 'mz')).toBeCloseTo(0.05 * sum(x, 'fx') * (6 + 0.3 * 12), 6);
    expect(sum(y, 'mz')).toBeCloseTo(0.05 * sum(y, 'fy') * (12 + 0.3 * 6), 6);
  });

  it('100 % + 30 % cases of §12.5.3 when asked', () => {
    const p = buildLoadPlan(input({ codeInputs: { ...input().codeInputs, [ADAPTER.seismic]: { sds: 1.0, sd1: 0.6, s1: 0.5, tl: 8, orthogonal: true, rho: 1.3 } } }));
    const e = p.cases.map((c, i) => [c, i] as const).filter(([c]) => c.type === 'E');
    expect(e).toHaveLength(8);
    const [, i0] = e[0]!;
    const sum = (k: 'fx' | 'fy') => p.nodal.filter((n) => n.caseType === 'E' && n.caseIndex === i0).reduce((s, n) => s + n[k], 0);
    expect(sum('fy') / sum('fx')).toBeCloseTo(0.3, 9);
    expect(sum('fx')).toBeCloseTo(1.3 * p.factors.baseShear!.value, 6);
  });
});

describe('§12.3.4.2 redundancy factor', () => {
  const firstE = (seismic: Record<string, unknown>) => {
    const p = buildLoadPlan(input({ codeInputs: { ...input().codeInputs, [ADAPTER.seismic]: { sds: 1.0, sd1: 0.6, s1: 0.5, tl: 8, ...seismic } } }));
    const i = p.cases.findIndex((c) => c.type === 'E');
    const fx = p.nodal.filter((n) => n.caseType === 'E' && n.caseIndex === i).reduce((t, n) => t + n.fx, 0);
    return { ratio: fx / p.factors.baseShear!.value, assumed: p.assumptions.some((m) => m.key === 'loads.asce7.seismic.assumption.rho') };
  };

  it('takes 1.3 in Seismic Design Category D when ρ is not typed, and says so', () => {
    const r = firstE({});
    expect(r.ratio).toBeCloseTo(1.3, 9);
    expect(r.assumed).toBe(true);
  });

  it('keeps a typed ρ = 1.0 without the note', () => {
    const r = firstE({ rho: 1 });
    expect(r.ratio).toBeCloseTo(1.0, 9);
    expect(r.assumed).toBe(false);
  });

  it('keeps 1.0 in Seismic Design Category B', () => {
    const r = firstE({ sds: 0.25, sd1: 0.1, s1: 0.05 });
    expect(r.ratio).toBeCloseTo(1.0, 9);
    expect(r.assumed).toBe(false);
  });
});

describe('§27.1.5 minimum wind load', () => {
  const gable = () => {
    const m = frame();
    const eave = 3 * 3.5;
    m.nodes.set(100, { id: 100, x: 3, y: 0, z: eave + 1.5 });
    m.nodes.set(101, { id: 101, x: 3, y: 6, z: eave + 1.5 });
    for (const [id, i, j] of [[200, 13, 100], [201, 100, 14], [202, 16, 101], [203, 101, 15]] as const) m.elements.set(id, { id, nodeI: i, nodeJ: j, sectionId: 1, materialId: 1 });
    return m;
  };
  const minimumCase = (model: LoadModelData) => {
    const p = buildLoadPlan(input({ occupancyKey: 'residentialPrivate', model }));
    const i = p.cases.findIndex((c) => c.nameKey === 'autoLoad.windMinimumCase' && c.nameParams?.dir === '+X');
    return p.distributed.filter((d) => d.caseIndex === i);
  };

  it('adds 8 psf on the roof projected above the eave to the 16 psf on the walls, and leaves the walls as they were', () => {
    const flat = minimumCase(frame()), roofed = minimumCase(gable());
    expect(flat.some((d) => d.elementId >= 200)).toBe(false);
    expect(roofed.filter((d) => d.elementId >= 200).length).toBeGreaterThan(0);
    const walls = (xs: typeof flat) => xs.filter((d) => d.elementId < 200).map((d) => [d.elementId, d.a, d.b, d.qX, d.qY]);
    expect(walls(roofed)).toEqual(walls(flat));
  });

  it('the roof band weighs 8 psf over its projected area', () => {
    const eave = 3 * 3.5;
    const total = (f: ReturnType<typeof windHeightField>) => [...f.loads.values(), ...f.baseLoads.values()].reduce((a, b) => a + b, 0);
    const withRoof = windHeightField({ model: gable() as never, axis: 'x', from: 0, to: eave + 1.5, boundaries: [eave], pressure: (z) => (z <= eave + 1e-9 ? MIN_WALL_KNM2 : MIN_ROOF_KNM2), width: 6 });
    const wallsOnly = windHeightField({ model: frame() as never, axis: 'x', from: 0, to: eave, pressure: () => MIN_WALL_KNM2, width: 6 });
    expect(MIN_ROOF_KNM2).toBeCloseTo(8 * PSF, 9);
    expect(total(withRoof) - total(wallsOnly)).toBeCloseTo(MIN_ROOF_KNM2 * 6 * 1.5, 6);
  });
});

describe('ASCE mean roof height', () => {
  it('withholds wind pressures when no roof surface establishes an eave and a peak', () => {
    const model = frame(1);
    for (const id of [5, 6, 7, 8]) model.elements.delete(id);
    const plan = buildLoadPlan(input({ model, seismic: undefined, snow: undefined }));
    expect(plan.blockedKeys.map(m => m.key)).toContain('wind.pressure.roofUnresolved');
    expect(plan.factors.windQh).toBeUndefined();
    expect(plan.cases.filter(c => c.type === 'W')).toEqual([]);
  });
  it.each([[0, 3], [12, 3], [-12, 3], [0, 0]])('known wrong result: #2670 mean roof height and loaded height at datum %s with rise %s', (datum, rise) => {
    const model = frame(1, 12, 6);
    for (const node of model.nodes.values()) node.z = (node.z ?? 0) + datum;
    for (const [id, y] of [[9, 0], [10, 12]] as const) model.nodes.set(id, { id, x: 6, y, z: datum + 6 + rise });
    model.elements.delete(5);
    model.elements.delete(7);
    for (const [id, ni, nj] of [[9, 5, 9], [10, 9, 6], [11, 7, 10], [12, 10, 8], [13, 9, 10]] as const)
      model.elements.set(id, { id, nodeI: ni, nodeJ: nj, materialId: 1, sectionId: 1 });
    const plan = buildLoadPlan(input({ model, seismic: undefined, snow: undefined }));
    const qh = 0.613 * kz(6 + rise / 2, 'C') * V ** 2;
    expect(plan.factors.windQh?.value).toBeCloseTo(qh, 6);
    expect(plan.derivation.filter(m => m.key === 'loadPlan.derivation.windLevel').map(m => m.params?.z1)).toContain(6 + rise);
  });
});
