/**
 * The load plan with the Eurocode and the UK stacks bound: the cases and combinations it writes for
 * a three-storey 6 × 6 m frame, 3 m storeys, flat roof.
 */
import { describe, expect, it } from 'vitest';
import { buildLoadPlan, type LoadModelData, type LoadPlanInput } from '../../../engine/loads/load-plan';
import { bindRole, defaultRegulations, unsetBinding, type ProjectRegulations, type RegulationRole } from '../../roles';
import { FAMILY_STACKS } from '../../families/stacks';
import { designSpectrum, SPECTRUM } from '../seismic';
import { modelFeatures } from '../../../provenance/model-features';

function frame(storeys = 3, bay = 6, h = 3): LoadModelData {
  const nodes = new Map<number, { id: number; x: number; y: number; z?: number }>();
  const elements = new Map<number, { id: number; nodeI: number; nodeJ: number; sectionId: number; materialId: number }>();
  let nid = 1, eid = 1;
  const grid: number[][] = [];
  for (let s = 0; s <= storeys; s++) {
    const lvl: number[] = [];
    for (const [x, y] of [[0, 0], [bay, 0], [bay, bay], [0, bay]]) { nodes.set(nid, { id: nid, x: x!, y: y!, z: s * h }); lvl.push(nid); nid++; }
    grid.push(lvl);
  }
  for (let s = 0; s < storeys; s++) {
    for (let i = 0; i < 4; i++) elements.set(eid, { id: eid++, nodeI: grid[s]![i]!, nodeJ: grid[s + 1]![i]!, sectionId: 1, materialId: 1 });
    for (let i = 0; i < 4; i++) elements.set(eid, { id: eid++, nodeI: grid[s + 1]![i]!, nodeJ: grid[s + 1]![(i + 1) % 4]!, sectionId: 1, materialId: 1 });
  }
  return { nodes, elements, sections: new Map([[1, { id: 1, a: 0.09 }]]), materials: new Map([[1, { id: 1, rho: 25 }]]), loadCases: [] };
}

function stack(family: 'eurocode' | 'uk'): ProjectRegulations {
  const reg = defaultRegulations();
  for (const [role, id] of Object.entries(FAMILY_STACKS[family]) as Array<[RegulationRole, string | null]>) {
    reg[role] = id ? { ...bindRole(role, id), configComplete: true, state: 'applied' } : unsetBinding(role);
  }
  return reg;
}

const cirsocWind = { basicSpeed: 45, exposure: 'B', enclosure: 'enclosed', siteAltitudeM: 0, kzt: 1, kztSurveyed: false, roofSlopeDeg: 0, rigid: true, directions: { x: true, y: true } } as const;

function input(family: 'eurocode' | 'uk', over: Partial<LoadPlanInput> = {}): LoadPlanInput {
  return {
    regulations: stack(family), model: frame(), dead: [{ labelKey: 'a', q: 2 }],
    occupancyKey: family === 'uk' ? 'uk-B1' : 'ec-B', tributaryWidth: 3,
    reductionElementKind: 'interiorBeam', floorsSupported: 1, applyLiveReduction: false, generateCombinations: true, ...over,
    codeInputs: { ...(family === 'eurocode' ? { en1990: { annex: 'PL' } } : {}), ...over.codeInputs },
  };
}

it.each(['eurocode', 'uk'] as const)('emits favorable-action omissions in the %s service plan', family => {
  const adapter = family === 'uk' ? 'en1991-1-3-uk' : 'en1991-1-3';
  for (const combinationSet of ['both', 'service'] as const) {
    const plan = buildLoadPlan(input(family, {
      combinationSet,
      snow: { enabled: true, pg: 0, source: '', terrain: 'B', exposure: 'partial', thermal: 'normal', category: 'II', roofKind: 'gable', slippery: false },
      codeInputs: { [adapter]: { sk: 1, zone: 3, altitude: 1001 } },
    }));
    expect(plan.blockedKeys).toEqual([]);
    expect(plan.cases.some(c => c.type === 'S')).toBe(true);
    const service = plan.combinations.filter(c => c.purpose === 'service');
    expect(service.map(c => c.label)).toContain('1.0 D');
    expect(service.map(c => c.label)).toContain('1.0 D + 0.3 L');
  }
});

describe('EN 1991-1-4 façade strips', () => {
  const geometries = [
    { storeys: 1, bay: 4, spacing: 4, forces: [4.783882104962, 4.783882104962] },
    { storeys: 3, bay: 6, spacing: 3, forces: [6.517641991821, 13.035283983641, 13.701263955325, 7.183621963505] },
    { storeys: 3, bay: 6, spacing: 4, forces: [9.527754097332, 19.055508194664, 22.223635477040, 11.111817738520] },
    { storeys: 6, bay: 6, spacing: 3, forces: [8.356313354580, 16.712626709159, 17.097562194015, 18.692526425185, 19.971598262538, 20.754075954341, 10.377037977170] },
  ];

  it('keeps the upper half-band on the selected nodes when the foundation is outside the region', () => {
    const model = frame(1, 4, 4);
    const region = [5, 6, 7, 8];
    const p = buildLoadPlan(input('eurocode', { model, wind: { ...cirsocWind, enabled: true, region },
      codeInputs: { 'en1991-1-4': { vb0: 26, terrain: 'III' } },
    }));
    const index = p.cases.findIndex(c => c.type === 'W' && c.nameParams?.dir === '+X');
    const loads = p.nodal.filter(n => n.caseType === 'W' && n.caseIndex === index);
    expect(loads.map(n => n.nodeId).sort()).toEqual(region);
    expect(loads.reduce((sum, n) => sum + n.fx, 0)).toBeCloseTo(4.783882104962, 9);
  });

  for (const family of ['eurocode', 'uk'] as const) {
    it.each(geometries)(`${family} gives each level its signed strip forces for $storeys storeys at $spacing m`, ({ storeys, bay, spacing, forces }) => {
      const model = frame(storeys, bay, spacing);
      const p = buildLoadPlan(input(family, { model, wind: { ...cirsocWind, enabled: true },
        codeInputs: family === 'uk' ? { 'en1991-1-4-uk': { vbMap: 26, altitude: 0, terrain: 'III' } } : { 'en1991-1-4': { vb0: 26, terrain: 'III' } },
      }));
      expect(p.outcome).toBe('READY');
      expect(p.cases.filter(c => c.type === 'W')).toHaveLength(4);
      for (const axis of ['X', 'Y'] as const) for (const sign of [1, -1]) {
        const dir = (sign > 0 ? '+' : '−') + axis;
        const index = p.cases.findIndex(c => c.type === 'W' && c.nameParams?.dir === dir);
        expect(index).toBeGreaterThanOrEqual(0);
        const loads = p.nodal.filter(n => n.caseIndex === index && n.caseType === 'W');
        const factor = sign * (family === 'uk' ? 1.226 / 1.25 : 1);
        for (const [level, force] of forces.entries()) {
          const nodes = loads.filter(n => model.nodes.get(n.nodeId)?.z === level * spacing);
          const applied = nodes.reduce((sum, n) => sum + (axis === 'X' ? n.fx : n.fy), 0);
          expect.soft(applied).toBeCloseTo(factor * force, 9);
        }
      }
    });
  }
});

describe('EN 1998 empirical period height range', () => {
  const plan = (height: number, t1?: number, model = frame(2, 6, height / 2)) => buildLoadPlan(input('eurocode', {
    model,
    seismic: { enabled: true, coefficient: 0, liveParticipation: null, directions: { x: true, y: false } },
    codeInputs: { 'en1998-1': { agR: 0.1, groundType: 'C', q: 3, periodSystem: 'other', t1 } },
  }));

  it.each([40.001, 50])('withholds seismic cases and forces above the empirical height range at %s m', height => {
    const p = plan(height);
    expect(p.outcome).toBe('BLOCKED');
    expect(p.blockedKeys.map(m => m.key)).toContain('loads.ec.seismic.periodHeight');
    expect(p.factors.baseShear).toBeUndefined();
    expect(p.cases.filter(c => c.type === 'E')).toEqual([]);
    expect(p.nodal.filter(n => n.caseType === 'E')).toEqual([]);
  });

  it('uses the building height including a top level without participating mass', () => {
    const model = frame(2, 6, 10);
    model.nodes.set(13, { id: 13, x: 0, y: 0, z: 50 });
    model.materials.set(2, { id: 2, rho: 0 });
    model.elements.set(17, { id: 17, nodeI: 9, nodeJ: 13, materialId: 2, sectionId: 1 });
    const p = plan(50, undefined, model);
    const independent = plan(50, 0.9, model);
    expect(independent.blockedKeys).toEqual([]);
    expect(independent.levels.at(-1)).toMatchObject({ elevation: 50, weightKN: 0 });
    expect(p.blockedKeys.map(m => m.key)).toContain('loads.ec.seismic.periodHeight');
    expect(p.nodal.filter(n => n.caseType === 'E')).toEqual([]);
  });

  it.each([[50, 1, true], [40, 1, false], [30, 0, true]] as const)('identifies affected saved empirical periods at %s m', (elevation, weightKN, affected) => {
    const levels = [{ elevation: 0, weightKN: 1 }, { elevation, weightKN }];
    for (const key of ['loads.ec.seismic.period', 'loads.ec.seismic.periodTyped']) {
      const features = modelFeatures({ designData: { loadBasis: { levels, derivation: [{ key }] } } });
      expect(features.has('ecEmpiricalPeriodHeight')).toBe(affected && key === 'loads.ec.seismic.period');
    }
  });

  it.each([[39.999, undefined], [40, undefined], [50, 0.9]] as const)('retains in-range periods and independently supplied periods at %s m', (height, t1) => {
    const p = plan(height, t1);
    expect(p.outcome).toBe('READY');
    expect(p.factors.baseShear?.value).toBeGreaterThan(0);
    expect(p.nodal.some(n => n.caseType === 'E' && n.fx !== 0)).toBe(true);
  });
});

describe('Eurocode stack end to end', () => {
  const p = buildLoadPlan(input('eurocode', {
    combinationSet: 'both',
    codeInputs: {
      'en1991-1-4': { vb0: 26, terrain: 'III', directions: { x: true, y: false } },
      'en1991-1-3': { sk: 1.0 },
      'en1998-1': { agR: 0.25, groundType: 'C', q: 3.9, periodSystem: 'concreteMrf', directions: { x: true, y: true } },
    },
    wind: { ...cirsocWind, enabled: true },
    snow: { enabled: true, pg: 0, source: '', terrain: 'B', exposure: 'partial', thermal: 'normal', category: 'II', roofKind: 'gable', slippery: false },
    seismic: { enabled: true, coefficient: 0, liveParticipation: null, directions: { x: true, y: true } },
  }));

  it('is ready, from EN 1990', () => {
    expect(p.blockedKeys).toEqual([]);
    expect(p.outcome).toBe('READY');
    expect(p.generatedBy).toBe('en1990');
  });

  it('writes the cases: G, Q, wind ±X, snow, and eight seismic cases (±e, ±0,30 of the other direction)', () => {
    expect(p.cases.filter((c) => c.type === 'W').map((c) => c.nameParams?.dir)).toEqual(['+X', '−X']);
    expect(p.cases.filter((c) => c.type === 'S').map((c) => c.nameKey)).toEqual(['loads.ec.snowCase.i']);
    expect(p.cases.filter((c) => c.type === 'E')).toHaveLength(8);
    expect(p.cases.find((c) => c.type === 'D')?.category).toBe('permanent');
    expect(p.cases.find((c) => c.type === 'W')?.category).toBe('wind');
  });

  it('snow on the flat roof is μ1·sk = 0,8 kN/m² over the 3 m width', () => {
    const s = p.distributed.filter((d) => d.caseType === 'S');
    expect(s.length).toBe(4);
    for (const d of s) { expect(d.q).toBeCloseTo(-2.4, 9); expect(d.frame).toBe('projected'); }
  });

  it('the seismic base shear is Sd(T1)·W·λ over the masses with ψE = φ·ψ2', () => {
    const W = p.factors.seismicWeight!.value;
    const T1 = 0.075 * 9 ** 0.75;
    const Fb = designSpectrum(T1, 0.25, SPECTRUM[1].C, 3.9) * W * 0.85;
    expect(p.factors.baseShear!.value).toBeCloseTo(Fb, 6);
    const top = p.levels[p.levels.length - 1]!, mid = p.levels[1]!;
    expect(top.liveParticipatingKN).toBeCloseTo(0.3 * top.liveTotalKN, 9);
    expect(mid.liveParticipatingKN).toBeCloseTo(0.8 * 0.3 * mid.liveTotalKN, 9);
    const ex = p.cases.findIndex((c) => c.type === 'E');
    const fx = p.nodal.filter((n) => n.caseType === 'E' && n.caseIndex === ex).reduce((s, n) => s + n.fx, 0);
    const fy = p.nodal.filter((n) => n.caseType === 'E' && n.caseIndex === ex).reduce((s, n) => s + n.fy, 0);
    expect(fx).toBeCloseTo(Fb, 6);
    expect(Math.abs(fy)).toBeCloseTo(0.3 * Fb, 6);
    expect(p.assumptions.some((a) => a.key === 'loadPlan.assumption.liveParticipation')).toBe(false);
  });

  it('the wind on each level is the net D − E pressure times the front, cs·cd = 1', () => {
    const w = p.cases.findIndex((c) => c.type === 'W');
    const total = p.nodal.filter((n) => n.caseType === 'W' && n.caseIndex === w).reduce((s, n) => s + n.fx, 0);
    expect(total).toBeCloseTo(6.517641991821 + 13.035283983641 + 13.701263955325 + 7.183621963505, 9);
    expect(p.factors.windQh!.value).toBeCloseTo(693.4102614727715, 9);
  });

  it('writes 6.10a, 6.10b, 6.12b and the service sets, each saying it is EN 1990', () => {
    const ids = p.combinations.map((c) => c.id);
    expect(ids.some((i) => i.startsWith('6.10a'))).toBe(true);
    expect(ids.some((i) => i.startsWith('6.10b-W'))).toBe(true);
    expect(ids.some((i) => i.startsWith('6.12b'))).toBe(true);
    expect(ids.some((i) => i.startsWith('6.16b'))).toBe(true);
    expect(p.combinations.find((c) => c.label === '1.0 D + 1.0 E + 0.3 L')).toBeDefined();
    for (const c of p.combinations) expect(c.origin).toMatchObject({ code: 'en1990', family: 'eurocode', rule: c.id });
    const lead = p.combinations.find((c) => c.id.startsWith('6.10b-L') && c.terms.length === 4);
    expect(lead?.terms).toEqual([{ symbol: 'D', factor: 1.1475 }, { symbol: 'L', factor: 1.5 }, { symbol: 'S', factor: 0.75 }, { symbol: 'W', factor: 0.9 }]);
  });

  it('blocks by name when a required value is missing', () => {
    const b = buildLoadPlan(input('eurocode', { wind: { ...cirsocWind, enabled: true }, codeInputs: { 'en1991-1-4': { terrain: 'II' } } }));
    expect(b.outcome).toBe('BLOCKED');
    expect(b.blockedKeys.map((m) => m.key)).toContain('loads.ec.blocked.windSpeed');
  });
});

describe('UK stack end to end', () => {
  it.each([['windswept', 0.8], ['normal', 1], ['sheltered', 1.2]] as const)('applies the national snow coefficients on a %s roof', (exposure, enCe) => {
    for (const family of ['uk', 'eurocode'] as const) {
      const uk = family === 'uk';
      const adapter = uk ? 'en1991-1-3-uk' : 'en1991-1-3';
      const p = buildLoadPlan(input(family, {
        codeInputs: { [adapter]: { zone: 3, altitude: 205, sk: 0.7, exposure, ct: 0.75 } },
        snow: { enabled: true, pg: 0, source: '', terrain: 'B', exposure: 'partial', thermal: 'normal', category: 'II', roofKind: 'gable', slippery: false },
      }));
      expect(p.outcome).toBe('READY');
      const loads = p.distributed.filter(d => d.caseType === 'S');
      expect(loads).toHaveLength(4);
      for (const load of loads) expect(load.q).toBeCloseTo(-3 * 0.8 * 0.7 * (uk ? 1 : enCe * 0.75), 9);
      if (uk) expect(p.refs.map(r => r.clause)).toEqual(expect.arrayContaining(['NA.2.15', 'NA.2.16']));
    }
  });

  it('UK combinations and the snow from zone and altitude', () => {
    const p = buildLoadPlan(input('uk', {
      codeInputs: { 'en1991-1-3-uk': { zone: 3, altitude: 205 } },
      snow: { enabled: true, pg: 0, source: '', terrain: 'B', exposure: 'partial', thermal: 'normal', category: 'II', roofKind: 'gable', slippery: false },
    }));
    expect(p.outcome).toBe('READY');
    const s = p.distributed.filter((d) => d.caseType === 'S');
    expect(s[0]!.q).toBeCloseTo(-0.8 * 0.7 * 3, 9);
    const lead = p.combinations.find((c) => c.id.startsWith('6.10b-L') && c.terms.length === 3);
    expect(lead?.terms).toEqual([{ symbol: 'D', factor: 1.24875 }, { symbol: 'L', factor: 1.5 }, { symbol: 'S', factor: 0.75 }]);
    expect(p.combinations.every((c) => c.origin?.code === 'en1990-uk')).toBe(true);
  });

  it('the UK wind takes vb,map·calt', () => {
    const p = buildLoadPlan(input('uk', {
      codeInputs: { 'en1991-1-4-uk': { vbMap: 22, altitude: 150, terrain: 'II' } },
      wind: { ...cirsocWind, enabled: true },
    }));
    expect(p.outcome).toBe('READY');
    expect(p.derivation.some((d) => d.key === 'loads.ec.wind.ukBasic' && d.params?.vb0 === 25.3)).toBe(true);
    expect(p.cases.filter((c) => c.type === 'W')).toHaveLength(4);
  });
});

describe('EN 1991-1-3 sk', () => {
  const snow = { enabled: true, pg: 0, source: '', terrain: 'B', exposure: 'partial', thermal: 'normal', category: 'II', roofKind: 'gable', slippery: false } as LoadPlanInput['snow'];
  it('sk = 0 is a site without snow: no snow action, and the plan is not blocked', () => {
    const p = buildLoadPlan(input('eurocode', { codeInputs: { 'en1991-1-3': { sk: 0 } }, snow }));
    expect(p.blockedKeys).toEqual([]);
    expect(p.outcome).toBe('READY');
    expect(p.cases.some((c) => c.type === 'S')).toBe(false);
    expect(p.derivation.map((m) => m.key)).toContain('loads.ec.snow.skZero');
  });
  it('sk left empty still blocks', () => {
    const p = buildLoadPlan(input('eurocode', { codeInputs: { 'en1991-1-3': {} }, snow }));
    expect(p.blockedKeys.map((m) => m.key)).toEqual(['loads.ec.blocked.sk']);
  });
});

describe('EN 1991-1-1 §3.3.2(2)P: ψ or αn, not both', () => {
  const run = (applyLiveReduction: boolean, elementKind: LoadPlanInput['reductionElementKind'] = 'interiorColumn') => buildLoadPlan(input('eurocode', {
    model: frame(5), occupancyKey: 'ec-B', applyLiveReduction, reductionElementKind: elementKind, floorsSupported: 4, combinationSet: 'both',
    codeInputs: { 'en1991-1-4': { vb0: 26, terrain: 'III', directions: { x: true, y: false } } },
    wind: { ...cirsocWind, enabled: true },
  }));
  const lOf = (p: ReturnType<typeof buildLoadPlan>, want: (c: (typeof p.combinations)[number]) => boolean) =>
    p.combinations.filter(want).map((c) => c.terms.find((t) => t.symbol === 'L')?.factor);
  it('every wind-leading reduction scenario has a live-load companion', () => {
    for (const p of [run(true), run(true, 'interiorBeam'), run(false)]) {
      expect(lOf(p, c => c.id.startsWith('6.10b-W')).some(f => f !== undefined)).toBe(true);
    }
  });
  it('a column under four floors: αn = 0,85 leads, and L accompanies at 1,5·0,7·Lo = 1,05·Lo, not 0,595·1,5·Lo', () => {
    const alpha = (2 + 2 * 0.7) / 4;
    const p = run(true);
    expect(p.outcome).toBe('READY');
    const leadW = lOf(p, (c) => c.id.startsWith('6.10b-W'));
    expect(leadW.length).toBeGreaterThan(0);
    for (const f of leadW.filter((x) => x !== undefined)) expect(f! * alpha).toBeCloseTo(1.5 * 0.7, 5);
    for (const f of lOf(p, (c) => c.id.startsWith('6.10b-L'))) expect(f).toBeCloseTo(1.5, 9);
    expect(p.derivation.map((m) => m.key)).toContain('loads.ec.reduction.alphaNWithPsi');
  });
  it('a beam keeps ψ as is, and so does an unreduced column', () => {
    for (const p of [run(true, 'interiorBeam'), run(false)]) {
      expect(p.derivation.map((m) => m.key)).not.toContain('loads.ec.reduction.alphaNWithPsi');
      for (const f of lOf(p, (c) => c.id.startsWith('6.10b-W')).filter((x) => x !== undefined)) expect(f).toBeCloseTo(1.05, 9);
    }
  });
});
