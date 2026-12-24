/**
 * The Turkish stack through the load generator: a 4-storey frame, 6 × 5 m in plan, 3 m storeys,
 * in Istanbul-like conditions (SS = 1,0, S1 = 0,3, ZC: SDS = 1,2, SD1 = 0,45, DTS 1, BYS 6, A11).
 * TpA = 0,1·12^0,75 = 0,6447 s > TB = 0,375 s, so Ra = 8 and SaR = 0,45 / 0,6447 / 8.
 */
import { describe, it, expect } from 'vitest';
import { buildLoadPlan, type LoadModelData, type LoadPlanInput } from '../../../engine/loads/load-plan';
import { bindRole, defaultRegulations, unsetBinding, type ProjectRegulations } from '../../roles';
import { FAMILY_STACKS } from '../../families/stacks';
import type { TbdyPlanDetail } from '../tbdy-seismic';
import { expandPlannedCombinations } from '../../../engine/loads/load-plan-delta';
import { storeyWind, C_GENERAL } from '../ts498-wind';

function frame(): LoadModelData {
  const nodes = new Map<number, { id: number; x: number; y: number; z?: number }>();
  const elements = new Map<number, { id: number; nodeI: number; nodeJ: number; sectionId: number; materialId: number }>();
  const corners = [[0, 0], [6, 0], [6, 5], [0, 5]] as const;
  let el = 1;
  for (let k = 0; k <= 4; k++) corners.forEach(([x, y], c) => nodes.set(k * 4 + c + 1, { id: k * 4 + c + 1, x, y, z: 3 * k }));
  for (let k = 1; k <= 4; k++) {
    for (let c = 0; c < 4; c++) {
      elements.set(el, { id: el++, nodeI: (k - 1) * 4 + c + 1, nodeJ: k * 4 + c + 1, sectionId: 1, materialId: 1 });
      elements.set(el, { id: el++, nodeI: k * 4 + c + 1, nodeJ: k * 4 + ((c + 1) % 4) + 1, sectionId: 1, materialId: 1 });
    }
  }
  return { nodes, elements, sections: new Map([[1, { id: 1, a: 0.09 }]]), materials: new Map([[1, { id: 1, rho: 25 }]]), loadCases: [] };
}

function regulations(): ProjectRegulations {
  const reg = defaultRegulations();
  for (const [role, id] of Object.entries(FAMILY_STACKS.turkey) as Array<[keyof ProjectRegulations, string | null]>) {
    reg[role] = id ? { ...bindRole(role, id), configComplete: true, state: 'applied' } : unsetBinding(role);
  }
  return reg;
}

const input = (): LoadPlanInput => ({
  regulations: regulations(), model: frame(), dead: [{ labelKey: 'a', q: 2 }], occupancyKey: 'tr_residential', tributaryWidth: 3,
  reductionElementKind: 'interiorBeam', floorsSupported: 1, applyLiveReduction: false, generateCombinations: true,
  codeInputs: {
    tbdy2018: { ss: 1.0, s1: 0.3, soil: 'ZC', bks: 3, system: 'A11' },
    'ts498-1997-snow': { zone: 'II', altitudeM: 900 },
  },
  wind: {
    enabled: true, basicSpeed: 28, exposure: 'B', enclosure: 'enclosed', siteAltitudeM: 0, kzt: 1, kztSurveyed: false,
    roofSlopeDeg: 0, rigid: true, directions: { x: true, y: true },
  },
  snow: { enabled: true, pg: 0, source: 'site', terrain: 'C', exposure: 'partial', thermal: 'normal', category: 'II', roofKind: 'gable', slippery: false },
  seismic: { enabled: true, coefficient: 0, liveParticipation: null, directions: { x: true, y: true }, vertical: true },
});

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe('the Turkish stack, end to end', () => {
  const plan = buildLoadPlan(input());

  it('is ready, with only Turkish clauses for the seismic action', () => {
    expect(plan.blockedKeys).toEqual([]);
    expect(plan.outcome).toBe('READY');
    expect(plan.refs.some((r) => String(r.regulation).startsWith('inpres'))).toBe(false);
    expect(plan.refs.some((r) => String(r.regulation) === 'tbdy' && r.clause === 'Tablo 4.1')).toBe(true);
  });

  it('four wind cases, each the storeys of Çizelge 5 on the 5 m or 6 m front', () => {
    const w = plan.cases.map((c, i) => ({ c, i })).filter(({ c }) => c.type === 'W');
    expect(w.map(({ c }) => c.nameParams?.dir)).toEqual(['+X', '−X', '+Y', '−Y']);
    const levels = [0, 3, 6, 9, 12].map((z) => ({ elevation: z, nodeIds: [] }));
    const fx = sum(storeyWind(levels, 0, C_GENERAL, 5).map((s) => s.force));
    const fy = sum(storeyWind(levels, 0, C_GENERAL, 6).map((s) => s.force));
    expect(fx).toBeCloseTo(1.2 * (0.5 * 8 + 0.8 * (12 - 8)) * 5, 9);
    expect(sum(plan.nodal.filter((n) => n.caseIndex === w[0]!.i).map((n) => n.fx))).toBeCloseTo(fx, 9);
    expect(sum(plan.nodal.filter((n) => n.caseIndex === w[3]!.i).map((n) => n.fy))).toBeCloseTo(-fy, 9);
  });

  it('snow Pk = 0,95 kN/m² (zone II, 900 m) over the roof beams by width', () => {
    const s = plan.cases.findIndex((c) => c.type === 'S');
    const loads = plan.distributed.filter((d) => d.caseType === 'S' && d.caseIndex === s);
    expect(loads).toHaveLength(4);
    expect(loads.every((d) => d.frame === 'projected' && Math.abs(d.q + 0.95 * 3) < 1e-9)).toBe(true);
  });

  it('says that TS 498:2021 governs under TBDY and that the snow follows the 1997 table', () => {
    expect(plan.assumptions.map((m) => m.key)).toContain('loads.tr.snow.edition2021');
  });

  it('VtE = W·SaR(TpA) on each axis, with 30 % of live load and 30 % of the roof snow in W', () => {
    const tpa = 0.1 * 12 ** 0.75;
    const sar = 0.45 / tpa / 8;
    const lv = plan.levels.filter((l) => l.elevation > 0);
    const W = sum(lv.map((l) => l.selfWeightKN + l.superimposedKN + 0.3 * l.liveTotalKN)) + 0.3 * 0.95 * 3 * 22;
    expect(plan.factors.seismicWeight!.value).toBeCloseTo(W, 6);
    expect(plan.factors.baseShear!.value).toBeCloseTo(W * sar, 6);
    const e = plan.cases.map((c, i) => ({ c, i })).filter(({ c }) => c.type === 'E');
    expect(e).toHaveLength(8);
    const first = plan.nodal.filter((n) => n.caseIndex === e[0]!.i);
    expect(sum(first.map((n) => n.fx))).toBeCloseTo(W * sar, 6);
    expect(sum(first.map((n) => n.fy))).toBeCloseTo(0.3 * W * sar, 6);
    expect(e[0]!.c.nameParams).toEqual({ dir: 'X', ortho: ' + 0.3 Y', ecc: ' (+e)' });
  });

  it('the combinations of TS 500 and TBDY, with the vertical effect 0,3·(2/3)·SDS·G', () => {
    const l = plan.combinations.map((c) => c.label);
    expect(l).toContain('1.4 D + 1.6 L + 1.6 S');
    expect(l).toContain('1.0 D + 1.3 L + 1.3 S + 0.65 W');
    expect(l).toContain('0.9 D + 1.3 W');
    expect(l).toContain('1.24 D + 1.0 L + 0.2 S + 1.0 E');
    expect(l).toContain('0.66 D + 1.0 E');
    expect(plan.combinations.every((c) => c.origin?.code === 'ts500-2000-basis' && c.origin.family === 'turkey')).toBe(true);
    expect(plan.cases.find((c) => c.type === 'E')?.category).toBe('seismic');
  });

  it('blocks by name without the spectral coefficients', () => {
    const i = input();
    const p = buildLoadPlan({ ...i, codeInputs: { ...i.codeInputs, tbdy2018: { soil: 'ZC' } } });
    expect(p.outcome).toBe('BLOCKED');
    expect(p.blockedKeys.map((m) => m.key)).toEqual(['loads.tr.seismic.blocked.spectrum']);
  });
});

describe('TBDY 2018: what the code requires is always applied, and the summary is the main axis\'s', () => {
  function withCoefficient(ct: number | undefined, system: string, systemY = system) {
    const i = input();
    return buildLoadPlan({ ...i, codeInputs: { ...i.codeInputs, tbdy2018: { ...i.codeInputs!.tbdy2018 as object, ct, system, systemY } } });
  }

  it('a saved coefficient cannot override either prescribed frame period', () => {
    const p = withCoefficient(0.2, 'A11', 'A14');
    const reference = withCoefficient(undefined, 'A11', 'A14');
    expect(p.outcome).toBe('READY');
    const axes = (p.seismic as TbdyPlanDetail).tbdy.byAxis;
    expect(axes.x!.tpa).toBeCloseTo(0.1 * 12 ** 0.75, 9);
    expect(axes.y!.tpa).toBeCloseTo(0.07 * 12 ** 0.75, 9);
    expect(p.nodal).toEqual(reference.nodal);
  });

  it.each([undefined, NaN, Infinity, -0.01, 0, 0.07000000001])('refuses wall Ct %s outside Eq. 4.28a', ct => {
    const p = withCoefficient(ct, 'A11', 'A12');
    expect(p.outcome).toBe('BLOCKED');
    expect(p.blockedKeys).toContainEqual({ key: 'loads.tr.seismic.blocked.ct', params: { system: 'A12' } });
    expect(p.cases.filter(c => c.type === 'E')).toEqual([]);
  });

  it.each([0.04, 0.07])('uses the permitted Ct %s only on the wall axis', ct => {
    const p = withCoefficient(ct, 'A11', 'A12');
    expect(p.outcome).toBe('READY');
    const axes = (p.seismic as TbdyPlanDetail).tbdy.byAxis;
    expect(axes.x!.tpa).toBeCloseTo(0.1 * 12 ** 0.75, 9);
    expect(axes.y!.tpa).toBeCloseTo(ct * 12 ** 0.75, 9);
  });

  it('a project saved with the 100/30 combination or the ±5 % eccentricity turned off still gets both (4.4.2.1, 4.5.10.2)', () => {
    const i = input();
    const p = buildLoadPlan({ ...i, codeInputs: { ...i.codeInputs, tbdy2018: { ...i.codeInputs!.tbdy2018 as object, orthogonal: false, eccentricity: false } } });
    expect(p.outcome).toBe('READY');
    const e = p.cases.filter((c) => c.type === 'E');
    expect(e).toHaveLength(8);
    expect(e.every((c) => /0\.3/.test(String(c.nameParams!.ortho)) && /e\)/.test(String(c.nameParams!.ecc)))).toBe(true);
  });
  it('Y alone, with another system along Y: the period and base shear reported are Y\'s, not X\'s', () => {
    const i = input();
    const p = buildLoadPlan({ ...i, codeInputs: { ...i.codeInputs, tbdy2018: { ...i.codeInputs!.tbdy2018 as object, systemY: 'A14', directions: { x: false, y: true } } } });
    expect(p.outcome).toBe('READY');
    const d = p.seismic as unknown as { ta: number; t: number; tbdy: { tpa: number; byAxis: { x: { tpa: number }; y: { tpa: number; t: number; vt: number } } } };
    expect(d.tbdy.byAxis.x.tpa).toBeCloseTo(0.1 * 12 ** 0.75, 9);
    expect(d.tbdy.byAxis.y.tpa).toBeCloseTo(0.07 * 12 ** 0.75, 9);
    expect(d.ta).toBeCloseTo(0.07 * 12 ** 0.75, 9);
    expect(d.tbdy.tpa).toBeCloseTo(0.07 * 12 ** 0.75, 9);
    expect(d.t).toBeCloseTo(d.tbdy.byAxis.y.t, 12);
    expect(p.factors.baseShear!.value).toBeCloseTo(d.tbdy.byAxis.y.vt, 9);
  });
});

describe('TBDY 2018: what the generator assumes is said, and what the code forbids is refused', () => {
  const withTbdy = (extra: object) => { const i = input(); return buildLoadPlan({ ...i, codeInputs: { ...i.codeInputs, tbdy2018: { ...i.codeInputs!.tbdy2018 as object, ...extra } } }); };

  it('keeps Dbi at (2/1,2)² = 2,778 above ηbi = 2 (4.7.4), where it used to fall back to 1, and says so', () => {
    const p = withTbdy({ etaBi: 2.5 });
    expect(p.outcome).toBe('READY');
    const torsion = p.derivation.find((d) => d.key === 'loads.tr.seismic.derivation.torsion')!;
    expect(Number(torsion.params!.dbi)).toBeCloseTo((2 / 1.2) ** 2, 3);
    expect(p.assumptions.some((a) => a.key === 'loads.tr.seismic.assumption.dbiCap')).toBe(true);
    const mild = withTbdy({ etaBi: 1.8 });
    expect(Number(mild.derivation.find((d) => d.key === 'loads.tr.seismic.derivation.torsion')!.params!.dbi)).toBeCloseTo((1.8 / 1.2) ** 2, 3);
  });

  it('refuses systems of different ductility levels in X and Y (4.3.4.2)', () => {
    const p = withTbdy({ systemY: 'A21' });
    expect(p.blockedKeys.map((m) => m.key)).toEqual(['loads.tr.seismic.blocked.ductilityXY']);
  });

  it('assumes ZD when no site class is given, a regular building when regularity is not stated, and the Tablo 4.3 row from the occupancy, and says each', () => {
    const i = input();
    const p = buildLoadPlan({ ...i, codeInputs: { ...i.codeInputs, tbdy2018: { ss: 1.0, s1: 0.3, bks: 3, system: 'A11' } } });
    expect(p.assumptions.map((a) => a.key)).toEqual(expect.arrayContaining(['loads.tr.seismic.assumption.soil', 'loads.tr.seismic.assumption.regular', 'loads.tr.seismic.assumption.massUse']));
    expect(p.derivation.find((d) => d.key === 'loads.tr.seismic.derivation.spectrum')!.params!.soil).toBe('ZD');
    const stated = withTbdy({ regular: true, massUse: 'residential' });
    expect(stated.assumptions.some((a) => a.key.startsWith('loads.tr.seismic.assumption.'))).toBe(false);
  });
});

describe('TBDY 2018 Eq. 4.9 horizontal forces and accidental moments after combination expansion', () => {
  it.each([{ x: true, y: true }, { x: true, y: false }, { x: false, y: true }])('known wrong result: #2670 covers both leading senses for $x, $y with the optional reversal off', directions => {
    const i = input();
    const p = buildLoadPlan({ ...i, codeInputs: { ...i.codeInputs, tbdy2018: { ...i.codeInputs!.tbdy2018 as object, directions, orthogonal: false, eccentricity: false } } });
    expect(p.outcome).toBe('READY');
    const vt = p.factors.baseShear!.value;
    expect(vt).toBeGreaterThan(0);
    const expected = new Set<string>();
    for (const axis of ['x', 'y'] as const) {
      if (!directions[axis]) continue;
      for (const main of [1, -1]) for (const cross of [0.3, -0.3]) for (const ecc of [-1, 1]) {
        expected.add([axis === 'x' ? main : cross, axis === 'y' ? main : cross, ecc].join('/'));
      }
    }
    for (const both of [false, true]) {
      const expanded = expandPlannedCombinations(p, { bothSenses: { E: both } });
      for (const equation of ['TBDY-4.11-Ez', 'TBDY-4.12-Ez']) {
        const actual = new Set<string>();
        const combinations = expanded.filter(c => c.specId === equation);
        for (const c of combinations) {
          const term = c.factors.filter(f => p.cases[f.caseId - 1]!.type === 'E');
          expect(term).toHaveLength(1);
          const { caseId, factor } = term[0]!;
          const nodes = p.nodal.filter(n => n.caseIndex === caseId - 1);
          const fx = factor * sum(nodes.map(n => n.fx)), fy = factor * sum(nodes.map(n => n.fy));
          const mz = factor * sum(nodes.map(n => {
            const pt = i.model.nodes.get(n.nodeId)!;
            return (pt.x - 3) * n.fy - (pt.y - 2.5) * n.fx + (n.mz ?? 0);
          }));
          expect(Math.abs(mz)).toBeCloseTo(0.05 * (5 * Math.abs(fx) + 6 * Math.abs(fy)), 8);
          const ratios = [fx, fy].map(v => {
            const ratio = Math.round(10 * v / vt) / 10;
            expect(v).toBeCloseTo(ratio * vt, 8);
            return ratio;
          });
          actual.add([...ratios, Math.sign(mz)].join('/'));
        }
        expect(actual).toEqual(expected);
        expect(combinations).toHaveLength(expected.size);
      }
    }
  });
});

it('identifies stored Turkish seismic combinations lacking their matching reverse with ordinary and composite cases', async () => {
  const { modelFeatures } = await import('../../../provenance/model-features');
  const origin = { code: 'ts500-2000-basis', rule: 'TBDY-4.12-Ez' };
  for (const wrapped of [false, true]) {
    for (const signs of [[1], [-1], [1, -1]]) {
      const loadCases = [{ id: 1, type: 'D' }, { id: 2, type: 'E' }];
      const records = signs.map((factor, k) => ({ id: 10 + k, type: '', generated: true, includes: [{ caseId: 1, factor: 0.66 }, { caseId: 2, factor }] }));
      const combinations = records.map(c => ({ origin, factors: wrapped ? [{ caseId: c.id, factor: 1 }] : c.includes }));
      const snapshot = { loadCases: wrapped ? [...loadCases, ...records] : loadCases, combinations };
      expect(modelFeatures(snapshot).has('unpairedTurkishEarthquake')).toBe(signs.length === 1);
      expect(modelFeatures({ ...snapshot, combinations: combinations.map(c => ({ ...c, origin: { ...origin, code: 'project' } })) }).has('unpairedTurkishEarthquake')).toBe(false);
    }
  }
});

describe('a planar frame, with no width across the wind', () => {
  it('takes the tributary width, as the ASCE 7 plan does, rather than load nothing', () => {
    const plane = frame();
    for (const id of [...plane.nodes.keys()]) if (plane.nodes.get(id)!.y !== 0) plane.nodes.delete(id);
    for (const [id, e] of [...plane.elements]) if (!plane.nodes.has(e.nodeI) || !plane.nodes.has(e.nodeJ)) plane.elements.delete(id);
    const p = buildLoadPlan({ ...input(), model: plane, tributaryWidth: 4, wind: { ...input().wind!, directions: { x: true, y: false } } });
    const w = p.cases.findIndex((c) => c.type === 'W');
    const levels = [0, 3, 6, 9, 12].map((z) => ({ elevation: z, nodeIds: [] }));
    expect(sum(p.nodal.filter((n) => n.caseIndex === w).map((n) => n.fx))).toBeCloseTo(sum(storeyWind(levels, 0, C_GENERAL, 4).map((s) => s.force)), 9);
  });
});
