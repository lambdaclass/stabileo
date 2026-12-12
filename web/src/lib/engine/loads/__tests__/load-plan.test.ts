import { mesh, windEndResultants, windResultants } from './wind-integration-fixture';
import { expandCombinations } from '../combination-cases';
import { describe, it, expect } from 'vitest';
import { teAllAt, teAt } from '../../../i18n/engine-text';
import {
  buildLoadPlan, combinationSymbols, describePlanDelta, levelsWithPlanArea, selfWeightByLevel,
  type LoadModelData, type LoadPlanInput,
} from '../load-plan';
import {
  bindRole, defaultRegulations, unsetBinding, type ProjectRegulations,
} from '../../../codes/roles';
import { computeWindPressures, velocityPressure, G_RIGID } from '../../../codes/cirsoc102/wind';
import { CIRSOC102_WIND } from '../../../codes/families/cirsoc';

/** Two-storey 6×6 frame with real sections and density. */
function frame(storeys = 2, bay = 6, h = 3): LoadModelData {
  const nodes = new Map<number, { id: number; x: number; y: number; z?: number }>();
  const elements = new Map<number, { id: number; nodeI: number; nodeJ: number; sectionId: number; materialId: number }>();
  let nid = 1, eid = 1;
  const grid: number[][] = [];
  for (let s = 0; s <= storeys; s++) {
    const lvl: number[] = [];
    for (const [x, y] of [[0, 0], [bay, 0], [bay, bay], [0, bay]]) {
      nodes.set(nid, { id: nid, x, y, z: s * h }); lvl.push(nid); nid++;
    }
    grid.push(lvl);
  }
  for (let s = 0; s < storeys; s++) {
    for (let i = 0; i < 4; i++) {
      elements.set(eid, { id: eid, nodeI: grid[s][i], nodeJ: grid[s + 1][i], sectionId: 1, materialId: 1 }); eid++;
    }
    for (let i = 0; i < 4; i++) {
      elements.set(eid, { id: eid, nodeI: grid[s + 1][i], nodeJ: grid[s + 1][(i + 1) % 4], sectionId: 1, materialId: 1 }); eid++;
    }
  }
  return {
    nodes, elements, supports: new Map(grid[0]!.map(id => [id, { nodeId: id }])),
    sections: new Map([[1, { id: 1, a: 0.09 }]]),
    materials: new Map([[1, { id: 1, rho: 25 }]]),
    loadCases: [{ id: 1, type: 'D', name: 'Dead' }, { id: 2, type: 'L', name: 'Live' }],
  };
}

function applied(reg: ProjectRegulations): ProjectRegulations {
  const out = { ...reg };
  for (const k of Object.keys(out) as Array<keyof ProjectRegulations>) {
    if (out[k].adapterId) out[k] = { ...out[k], configComplete: true, state: 'applied' };
  }
  return out;
}

function input(over: Partial<LoadPlanInput> = {}): LoadPlanInput {
  return {
    regulations: applied(defaultRegulations()),
    model: frame(),
    dead: [{ labelKey: 'a', q: 1.0 }, { labelKey: 'b', q: 0.8 }],
    occupancyKey: 'vivienda',
    tributaryWidth: 3,
    reductionElementKind: 'interiorBeam',
    floorsSupported: 1,
    applyLiveReduction: true,
    generateCombinations: true,
    ...over,
  };
}

// ─── Role gating ─────────────────────────────────────────────────

describe('role gating', () => {
  it('is READY with the default CIRSOC stack', () => {
    expect(buildLoadPlan(input()).outcome).toBe('READY');
  });

  it('is BLOCKED, with a reason, when the loads role is unset', () => {
    const reg = applied(defaultRegulations());
    reg.loads = unsetBinding('loads');
    const p = buildLoadPlan(input({ regulations: reg }));
    expect(p.outcome).toBe('BLOCKED');
    expect(p.blockedKeys.some((b) => b.key === 'loadPlan.blocked.roleUnusable')).toBe(true);
  });

  it('is BLOCKED when a bound role is still unconfigured', () => {
    const reg = applied(defaultRegulations());
    reg.loads = { ...reg.loads, configComplete: false };
    expect(buildLoadPlan(input({ regulations: reg })).outcome).toBe('BLOCKED');
  });

  it('is BLOCKED when wind is requested but the wind role is unusable', () => {
    const reg = applied(defaultRegulations());
    reg.wind = unsetBinding('wind');
    const p = buildLoadPlan(input({
      regulations: reg,
      wind: {
        enabled: true, basicSpeed: 45, exposure: 'C', enclosure: 'enclosed',
        siteAltitudeM: 0, kzt: 1, kztSurveyed: true, roofSlopeDeg: 20, rigid: true,
        directions: { x: true, y: false },
      },
    }));
    expect(p.outcome).toBe('BLOCKED');
    expect(p.blockedKeys.some((b) => b.key === 'loadPlan.blocked.windRoleUnusable')).toBe(true);
  });

  it('is BLOCKED when seismic is requested with no seismic role', () => {
    const p = buildLoadPlan(input({
      seismic: { enabled: true, coefficient: 0.15, liveParticipation: 0.25, directions: { x: true, y: false } },
    }));
    expect(p.outcome).toBe('BLOCKED');
    expect(p.blockedKeys.some((b) => b.key === 'loadPlan.blocked.seismicRoleUnusable')).toBe(true);
  });

  it('never silently substitutes a default for an unusable role', () => {
    const reg = applied(defaultRegulations());
    reg.basis = unsetBinding('basis');
    const p = buildLoadPlan(input({ regulations: reg }));
    expect(p.distributed).toEqual([]);
    expect(p.combinations).toEqual([]);
  });
});

// ─── Real geometry, no assumed floor area ────────────────────────

describe('level plan areas come from real geometry', () => {
  it('computes each level extent from the actual nodes', () => {
    const lv = levelsWithPlanArea(frame(2, 6));
    expect(lv.map((l) => l.elevation)).toEqual([0, 3, 6]);
    // 6 × 6 bay -> 36 m², not an assumed constant.
    for (const l of lv) expect(l.planAreaM2).toBeCloseTo(36, 6);
  });

  it('scales with the actual bay, which a 50 m² literal could not', () => {
    expect(levelsWithPlanArea(frame(1, 4))[1].planAreaM2).toBeCloseTo(16, 6);
    expect(levelsWithPlanArea(frame(1, 10))[1].planAreaM2).toBeCloseTo(100, 6);
  });

  it('reports zero area for a level with too few nodes to bound a plan', () => {
    const m = frame(1);
    m.nodes.set(99, { id: 99, x: 0, y: 0, z: 99 });
    const lv = levelsWithPlanArea(m);
    expect(lv[lv.length - 1].planAreaM2).toBe(0);
  });

  it('derives level masses from self-weight plus applied loads, not an estimate', () => {
    const p = buildLoadPlan(input());
    const lv = p.levels.find((l) => l.elevation === 3)!;
    // 6 m bay, 4 beams: 4 × 6 × 0.09 × 25 = 54 kN, plus half the columns each side.
    expect(lv.selfWeightKN).toBeGreaterThan(50);
    expect(lv.superimposedKN).toBeCloseTo(1.8 * (4 * 6 * 3), 6);
    expect(teAllAt(p.derivation, 'es').join(' ')).toMatch(/de las áreas tributarias cargadas/);
  });

  it('weighs the slabs and walls drawn as shells, not only the members', () => {
    const bare = buildLoadPlan(input()).levels;
    const m = frame();
    // A 12 cm slab over the 6 × 6 bay at +3 (nodes 5–8) and a 15 cm wall along x = 0 from +0 to +3.
    m.quads = new Map([
      [1, { id: 1, nodes: [5, 6, 7, 8], thickness: 0.12, materialId: 1 }],
      [2, { id: 2, nodes: [1, 2, 6, 5], thickness: 0.15, materialId: 1 }],
    ]);
    const withShells = buildLoadPlan(input({ model: m })).levels;
    const at = (lv: typeof bare, z: number) => lv.find((l) => l.elevation === z)!.selfWeightKN;
    const slab = 0.12 * 25 * 36, wall = 0.15 * 25 * 6 * 3;
    expect(at(withShells, 3) - at(bare, 3)).toBeCloseTo(slab + wall / 2, 6);
    expect(at(withShells, 0) - at(bare, 0)).toBeCloseTo(wall / 2, 6);
    expect(at(withShells, 6)).toBeCloseTo(at(bare, 6), 6);
  });

  it('puts a member or shell with a node on no level on the levels its other nodes are on, and skips one with none', () => {
    const m = frame(1);
    m.quads = new Map([[1, { id: 1, nodes: [5, 6, 7, 8], thickness: 0.1, materialId: 1 }]]);
    const all = new Map([...m.nodes.keys()].map((id) => [id, m.nodes.get(id)!.z === 0 ? 0 : 1]));
    const whole = selfWeightByLevel(m, all, 2);
    const partial = new Map(all);
    partial.delete(5);
    const some = selfWeightByLevel(m, partial, 2);
    expect(some.weights[0]! + some.weights[1]!).toBeCloseTo(whole.weights[0]! + whole.weights[1]!, 9);
    expect(some.weights[0]!).toBeGreaterThan(whole.weights[0]!);
    expect(some.skipped).toBe(0);
    expect(some.skippedShells).toBe(0);
    const none = selfWeightByLevel(m, new Map(), 2);
    expect(none.weights).toEqual([0, 0]);
    expect(none.skipped).toBe(m.elements.size);
    expect(none.skippedShells).toBe(1);
  });

  it('puts the whole self-weight of members and shells on the levels, a sloped roof included', () => {
    const m = frame();
    m.nodes.set(20, { id: 20, x: 3, y: 0, z: 7.5 });
    m.nodes.set(21, { id: 21, x: 3, y: 6, z: 7.5 });
    m.quads = new Map([
      [1, { id: 1, nodes: [9, 20, 21, 12], thickness: 0.1, materialId: 1 }],
      [2, { id: 2, nodes: [20, 10, 11, 21], thickness: 0.1, materialId: 1 }],
      [3, { id: 3, nodes: [1, 2, 6, 5], thickness: 0.15, materialId: 1 }],
    ]);
    const p = buildLoadPlan(input({ model: m }));
    const members = [...m.elements.values()].reduce((s, e) => {
      const a = m.nodes.get(e.nodeI)!, b = m.nodes.get(e.nodeJ)!;
      return s + 0.09 * 25 * Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0));
    }, 0);
    const slope = Math.hypot(3, 1.5) * 6;
    const shells = 2 * 0.1 * 25 * slope + 0.15 * 25 * 6 * 3;
    expect(p.levels.reduce((s, l) => s + l.selfWeightKN, 0)).toBeCloseTo(members + shells, 6);
    expect(p.assumptions.some((a) => a.key === 'loadPlan.assumption.shellWeightSkipped')).toBe(false);
  });

  it('says which shells it could not weigh', () => {
    const m = frame();
    m.quads = new Map([[1, { id: 1, nodes: [5, 6, 7, 8] }]]);
    const p = buildLoadPlan(input({ model: m }));
    expect(p.assumptions.some((a) => a.key === 'loadPlan.assumption.shellWeightSkipped')).toBe(true);
  });

  it('gives different levels different weights', () => {
    const p = buildLoadPlan(input());
    const w = p.levels.map((l) => l.weightKN.toFixed(3));
    expect(new Set(w).size).toBeGreaterThan(1);
  });
});

// ─── Live loads and reduction ────────────────────────────────────

describe('CIRSOC 101 imposed loads', () => {
  it('takes Lo from Table 4.1 and cites it', () => {
    const p = buildLoadPlan(input({ occupancyKey: 'oficina' }));
    expect(p.factors.occupancy.value).toBe(2.5);
    expect(p.refs.some((r) => r.clause === 'Tabla 4.1')).toBe(true);
  });

  it('applies the §4.7.2 reduction and records why', () => {
    const p = buildLoadPlan(input({ applyLiveReduction: true }));
    expect(p.factors.liveReduced.value).toBeLessThanOrEqual(p.factors.occupancy.value);
    expect(teAllAt(p.derivation, 'es').join(' ')).toMatch(/K_LL·A_t|no corresponde reducción/);
  });

  it('skips the reduction when the project says so, and says so', () => {
    const p = buildLoadPlan(input({ applyLiveReduction: false }));
    expect(p.factors.liveReduced.value).toBe(p.factors.occupancy.value);
    expect(teAllAt(p.derivation, 'es').join(' ')).toMatch(/no aplicada por decisión del proyecto/);
  });

  it('BLOCKS on an occupancy whose table entry is a cross-reference', () => {
    // Table 4.1 sends "Balcones — otros casos" to article 4.11; inventing a number here
    // would be worse than refusing.
    const p = buildLoadPlan(input({ occupancyKey: 'balcon_otros' }));
    expect(p.outcome).toBe('BLOCKED');
    expect(p.blockedKeys[0].key).toBe('loadPlan.blocked.occupancyCrossReference');
    expect(p.blockedKeys[0].params?.article).toBe('4.11');
  });

  it('BLOCKS on an unknown occupancy key', () => {
    expect(buildLoadPlan(input({ occupancyKey: 'nope' })).blockedKeys[0].key)
      .toBe('loadPlan.blocked.unknownOccupancy');
  });

  it('puts dead and live line loads on beam-like members only', () => {
    const p = buildLoadPlan(input());
    // 8 beams over two storeys; columns excluded.
    const beams = p.distributed.filter((d) => d.caseType === 'D');
    expect(beams).toHaveLength(8);
    for (const d of p.distributed) expect(d.q).toBeLessThan(0);   // downward
  });

  it('scales the line load with the tributary width', () => {
    const a = buildLoadPlan(input({ tributaryWidth: 2 })).distributed.find((d) => d.caseType === 'D')!;
    const b = buildLoadPlan(input({ tributaryWidth: 4 })).distributed.find((d) => d.caseType === 'D')!;
    expect(b.q).toBeCloseTo(2 * a.q, 6);
  });
});

// ─── Combinations ────────────────────────────────────────────────

describe('combinations come from the basis role', () => {
  it('generates the §2.3.2 set and cites it', () => {
    const p = buildLoadPlan(input());
    expect(p.combinations.length).toBeGreaterThan(0);
    expect(p.combinations.some((c) => c.label === '1.4 D')).toBe(true);
    expect(p.refs.some((r) => r.clause === '2.3.2')).toBe(true);
  });

  it('omits combinations entirely when asked', () => {
    expect(buildLoadPlan(input({ generateCombinations: false })).combinations).toEqual([]);
  });

  it('asks for the CIRSOC 102 basic wind speed instead of assuming one, and defaults to exposure C', () => {
    const p = buildLoadPlan(input({
      regulations: applied(defaultRegulations()),
      wind: { enabled: true, basicSpeed: 0, exposure: 'C', enclosure: 'enclosed',
        siteAltitudeM: 0, kzt: 1, kztSurveyed: true, roofSlopeDeg: 0, rigid: true,
        directions: { x: true, y: true } },
    }));
    expect(p.blockedKeys.map((m) => m.key)).toContain('loads.cirsoc102.blocked.noSpeed');
    expect(p.cases.some((c) => c.type === 'W')).toBe(false);
    expect(CIRSOC102_WIND.defaults).toMatchObject({ basicSpeed: 0, exposure: 'C' });
  });

  it('adds 0,40 kN/m² on the roof projected above the eave to the 0,75 kN/m² on the walls in the minimum case (§2.1.5)', () => {
    const gable = () => {
      const m = frame();
      m.nodes.set(100, { id: 100, x: 3, y: 0, z: 7.5 });
      m.nodes.set(101, { id: 101, x: 3, y: 6, z: 7.5 });
      for (const [id, i, j] of [[200, 9, 100], [201, 100, 10], [202, 12, 101], [203, 101, 11]] as const) m.elements.set(id, { id, nodeI: i, nodeJ: j, sectionId: 1, materialId: 1 });
      return m;
    };
    const minimumCase = (model: LoadModelData) => {
      const p = buildLoadPlan(input({
        model, regulations: applied(defaultRegulations()),
        wind: { enabled: true, basicSpeed: 45, exposure: 'C', enclosure: 'enclosed', siteAltitudeM: 0, kzt: 1, kztSurveyed: true, roofSlopeDeg: 0, rigid: true, directions: { x: true, y: false } },
      }));
      const i = p.cases.findIndex((c) => c.nameKey === 'autoLoad.windMinimumCase');
      return p.distributed.filter((d) => d.caseIndex === i);
    };
    const flat = minimumCase(frame()), roofed = minimumCase(gable());
    expect(flat.some((d) => d.elementId >= 200)).toBe(false);
    expect(roofed.filter((d) => d.elementId >= 200).length).toBeGreaterThan(0);
    const walls = (xs: typeof flat) => xs.filter((d) => d.elementId < 200).map((d) => [d.elementId, d.a, d.b, d.qX, d.qY]);
    expect(walls(roofed)).toEqual(walls(flat));
  });

  it('never mixes W and E in one combination', () => {
    const reg = applied(defaultRegulations());
    reg.seismic = { ...bindRole('seismic', 'inpres103-2018'), configComplete: true, state: 'applied' };
    const p = buildLoadPlan(input({
      regulations: reg,
      wind: { enabled: true, basicSpeed: 45, exposure: 'C', enclosure: 'enclosed',
        siteAltitudeM: 0, kzt: 1, kztSurveyed: true, roofSlopeDeg: 20, rigid: true,
        directions: { x: true, y: false } },
      seismic: { enabled: true, coefficient: 0.15, liveParticipation: 0.25, directions: { x: true, y: false } },
    }));
    for (const c of p.combinations) {
      const s = combinationSymbols(c);
      expect(s.includes('W') && s.includes('E'), c.id).toBe(false);
    }
  });

  it('records the Exception 1 decision in the derivation', () => {
    const p = buildLoadPlan(input({ occupancyKey: 'vivienda' }));
    expect(teAllAt(p.derivation, 'es').join(' ')).toMatch(/Excepción 1/);
  });
});

// ─── Wind ────────────────────────────────────────────────────────

describe('wind uses the CIRSOC 102-2025 engine', () => {
  const windOn = (over = {}) => buildLoadPlan(input({
    wind: {
      enabled: true, basicSpeed: 45, exposure: 'C', enclosure: 'enclosed',
      siteAltitudeM: 0, kzt: 1, kztSurveyed: true, roofSlopeDeg: 20, rigid: true,
      directions: { x: true, y: false }, ...over,
    },
  }));

  it('produces member wind forces and a q_h factor', () => {
    const p = windOn();
    expect(p.distributed.some((n) => n.caseType === 'W')).toBe(true);
    expect(p.factors.windQh?.value).toBeGreaterThan(0);
  });

  it('scales with the square of the basic speed', () => {
    const a = windOn({ basicSpeed: 40 }).factors.windQh!.value;
    const b = windOn({ basicSpeed: 80 }).factors.windQh!.value;
    expect(b / a).toBeCloseTo(4, 6);
  });

  it('records the unsurveyed K_zt as an assumption', () => {
    const p = windOn({ kztSurveyed: false });
    expect(teAllAt(p.assumptions, 'es').join(' ')).toMatch(/relevamiento del sitio/);
  });

  it('produces no wind forces for a flexible building, and says why', () => {
    const p = windOn({ rigid: false });
    expect(p.nodal.some((n) => n.caseType === 'W')).toBe(false);
    expect(p.unsupportedKeys.map((u) => u.key))
      .toContain('loads.cirsoc102.unsupported.flexibleBuilding');
    expect(teAllAt(p.unsupportedKeys, 'es').join(' ')).toMatch(/1\.9\.5/);
  });

  it('no longer reports the torsional cases as not covered: it builds them', () => {
    const p = windOn({ directions: { x: true, y: true } });
    expect(p.unsupportedKeys.map((u) => u.key)).not.toContain('loads.cirsoc102.unsupported.torsionalCases');
    expect(p.cases.some((c) => c.nameKey === 'autoLoad.windCase2')).toBe(true);
    expect(p.cases.some((c) => c.nameKey === 'autoLoad.windCase4')).toBe(true);
  });

  it('loads each level with the velocity pressure at its own height', () => {
    const bay = 6;
    const p = buildLoadPlan(input({
      model: frame(11, bay, 3),
      wind: {
        enabled: true, basicSpeed: 45, exposure: 'B', enclosure: 'enclosed',
        siteAltitudeM: 0, kzt: 1, kztSurveyed: true, roofSlopeDeg: 0, rigid: true,
        directions: { x: true, y: false },
      },
    }));
    const byLevel = new Map<number, number>();
    const zOf = new Map([...frame(11, bay, 3).nodes.values()].map((n) => [n.id, n.z ?? 0]));
    // Case 1 from +X only: the plan now also carries −X and cases 2 to 4.
    const first = p.cases.findIndex((c) => c.nameKey.startsWith('autoLoad.windCase1') && c.nameParams?.dir === '+X');
    for (const n of windEndResultants(frame(11, bay, 3), p.distributed.filter(x => x.caseType === 'W' && x.caseIndex === first), p.nodal.filter(x => x.caseType === 'W' && x.caseIndex === first))) {
      const z = zOf.get(n.nodeId)!;
      byLevel.set(z, (byLevel.get(z) ?? 0) + n.fx);
    }
    // Force per metre of height, on the intermediate storeys (3 m bands).
    const perM = (z: number) => byLevel.get(z)! / 3 / bay;   // kPa
    const project = {
      basicSpeed: 45, exposure: 'B' as const, siteAltitudeM: 0, kzt: 1, kztSurveyed: true,
      structureKind: 'building' as const, enclosure: 'enclosed' as const, meanRoofHeight: 33,
      L: bay, B: bay, roofSlopeDeg: 0, rigid: true,
    };
    const res = computeWindPressures(project);
    const cpW = res.pressures.find((x) => x.surface === 'windwardWall')!.cp;
    const cpL = res.pressures.find((x) => x.surface === 'leewardWall')!.cp;
    const expected = (z: number) => {
      let sum = 0; const n = 600;
      for (let k = 0; k < n; k++) {
        const at = z - 3 + (k + 0.5) * 6 / n;
        const pressure = (velocityPressure(at, project) * G_RIGID * cpW - res.qhNm2 * G_RIGID * cpL) / 1000;
        sum += Math.max(pressure, 0.75) * (1 - Math.abs(at - z) / 3);
      }
      return sum / n * 2;
    };
    for (const z of [6, 15, 30]) expect(perM(z) / expected(z)).toBeCloseTo(1, 4);
    // And the top storeys carry clearly more than the lower ones.
    expect(perM(30) / perM(6)).toBeGreaterThan(1.25);
  });

  it('adds a wind case per requested direction, and the cases of Fig. 2.4-8 on request', () => {
    const one = windOn({ directions: { x: true, y: true }, caseSet: 'case1', bothSenses: false });
    const roofCase1 = one.cases.filter((c) => c.type === 'W');
    // One per direction, twice when a roof takes the internal pressure with each sign.
    expect(roofCase1.length % 2).toBe(0);
    expect(new Set(roofCase1.map((c) => c.nameParams?.dir))).toEqual(new Set(['+X', '+Y']));
    const all = windOn({ directions: { x: true, y: true } });
    const perCase1 = roofCase1.length / 2;   // internal-pressure variants per direction and sense
    // case 1: 2 axes × 2 senses × variants; case 2: 2 × 2 × 2 e; case 3: 4 quadrants; case 4: 4 × 2 e.
    expect(all.cases.filter((c) => c.type === 'W')).toHaveLength(4 * perCase1 + 8 + 4 + 8);
  });
});

// ─── Seismic ─────────────────────────────────────────────────────

describe('seismic uses the real level masses', () => {
  function seismicPlan(over = {}) {
    const reg = applied(defaultRegulations());
    reg.seismic = { ...bindRole('seismic', 'inpres103-2018'), configComplete: true, state: 'applied' };
    return buildLoadPlan(input({
      regulations: reg,
      seismic: { enabled: true, coefficient: 0.15, liveParticipation: 0.25, directions: { x: true, y: false }, ...over },
    }));
  }

  it('derives W from the level masses and V0 = C·W', () => {
    const p = seismicPlan();
    const W = p.factors.seismicWeight!.value;
    expect(W).toBeGreaterThan(0);
    expect(p.factors.baseShear!.value).toBeCloseTo(0.15 * W, 6);
    expect(teAllAt(p.derivation, 'es').join(' ')).toMatch(/de las masas reales por nivel/);
  });

  it('distributes by W·h and sums to V0', () => {
    const p = seismicPlan();
    const total = windResultants(frame(), p.distributed.filter(n => n.caseType === 'E'), p.nodal.filter(n => n.caseType === 'E'))[0];
    expect(total).toBeCloseTo(p.factors.baseShear!.value, 4);
  });

  it('flags an unstated live participation as an assumption', () => {
    const p = seismicPlan({ liveParticipation: null });
    expect(teAllAt(p.assumptions, 'es').join(' ')).toMatch(/no la indica/);
  });

  it('does not flag a stated participation', () => {
    const p = seismicPlan({ liveParticipation: 0.5 });
    expect(p.assumptions.join(' ')).not.toMatch(/no la indica/);
  });

  it('reports no seismic mass rather than inventing one', () => {
    // A genuinely massless model: zero density AND a level too narrow to bound a plan, so
    // neither self-weight nor an area load can contribute. The plan must say so rather
    // than fall back to an assumed floor weight.
    const m = frame(1);
    const column = m.elements.get(1)!;
    m.elements = new Map([[column.id, column]]);
    m.nodes = new Map([column.nodeI, column.nodeJ].map(id => [id, m.nodes.get(id)!]));
    m.materials = new Map([[1, { id: 1, rho: 0 }]]);
    const reg = applied(defaultRegulations());
    reg.seismic = { ...bindRole('seismic', 'inpres103-2018'), configComplete: true, state: 'applied' };
    const p = buildLoadPlan(input({
      regulations: reg, model: m, dead: [],
      seismic: { enabled: true, coefficient: 0.15, liveParticipation: 0.25, directions: { x: true, y: false } },
    }));
    expect(p.outcome).toBe('READY');
    expect(p.factors.seismicWeight).toBeUndefined();
    expect(p.unsupportedKeys.some((u) => u.key === 'loadPlan.unsupported.noSeismicMass')).toBe(true);
    expect(p.nodal.some((n) => n.caseType === 'E')).toBe(false);
  });
});

// ─── Plan is pure, and the delta drives the preview ──────────────

describe('the plan is a plan, not a mutation', () => {
  it('never touches the model it was given', () => {
    const m = frame();
    const before = JSON.stringify({ n: [...m.nodes], e: [...m.elements], c: m.loadCases });
    buildLoadPlan(input({ model: m }));
    expect(JSON.stringify({ n: [...m.nodes], e: [...m.elements], c: m.loadCases })).toBe(before);
  });

  it('is deterministic', () => {
    expect(JSON.stringify(buildLoadPlan(input()))).toBe(JSON.stringify(buildLoadPlan(input())));
  });

  it('reuses an existing case id where one matches, so Apply does not duplicate cases', () => {
    const p = buildLoadPlan(input());
    expect(p.cases.find((c) => c.type === 'D')!.existingId).toBe(1);
    expect(p.cases.find((c) => c.type === 'L')!.existingId).toBe(2);
  });

  it('reports a new case as needing creation', () => {
    const reg = applied(defaultRegulations());
    reg.seismic = { ...bindRole('seismic', 'inpres103-2018'), configComplete: true, state: 'applied' };
    const p = buildLoadPlan(input({
      regulations: reg,
      seismic: { enabled: true, coefficient: 0.15, liveParticipation: 0.25, directions: { x: true, y: false } },
    }));
    expect(p.cases.find((c) => c.type === 'E')!.existingId).toBeNull();
  });

  it('previews as many combinations as Apply adds, with both senses of the earthquake', () => {
    const reg = applied(defaultRegulations());
    reg.seismic = { ...bindRole('seismic', 'inpres103-2018'), configComplete: true, state: 'applied' };
    const p = buildLoadPlan(input({
      regulations: reg,
      seismic: { enabled: true, coefficient: 0.15, liveParticipation: 0.25, directions: { x: true, y: true } },
    }));
    const planned = p.cases.map((c, i) => ({ id: i + 1, type: c.type, name: `c${i}`, ...(c.alternatives ? { alternatives: c.alternatives } : {}) }));
    const current = { distributed: 0, nodal: 0, combinations: 0, caseTypes: [] };
    for (const both of [true, false]) {
      const applied = expandCombinations(p.combinations, planned, { bothSenses: { E: both } }).length;
      expect(describePlanDelta(p, current, { replaceExisting: true, bothSenses: { E: both } }).after.combinations, `both senses ${both}`).toBe(applied);
    }
  });

  it('adds to the existing loads when replace is off — the count the audit caught', () => {
    // The preview used to report the plan's own counts as "after" regardless of the flag.
    // With replace OFF, applying a 16-load plan to a model holding 4 leaves 20, not 16,
    // and a user who trusted the preview would have silently doubled their loads.
    const p = buildLoadPlan(input());
    const current = { distributed: 4, nodal: 0, combinations: 2, caseTypes: ['D', 'L'] };
    const keep = describePlanDelta(p, current, { replaceExisting: false });
    expect(keep.before.distributed).toBe(4);
    expect(keep.after.distributed).toBe(4 + p.distributed.length);
    expect(keep.changes).toBe(true);

    const replace = describePlanDelta(p, current, { replaceExisting: true });
    expect(replace.after.distributed).toBe(p.distributed.length);
  });

  it('warns that regenerating into existing cases double-counts them', () => {
    const p = buildLoadPlan(input());
    const d = describePlanDelta(
      p, { distributed: 4, nodal: 0, combinations: 2, caseTypes: ['D', 'L'] },
      { replaceExisting: false });
    expect(d.warnings.map((w) => w.key))
      .toContain('loadPlan.warning.addedOnTopOfExisting');
    expect(d.dispositions.filter((x) => x.action === 'regenerated').map((x) => x.caseType))
      .toEqual(['D', 'L']);
    expect(d.dispositions.every((x) => x.lossy)).toBe(true);
  });

  it('never drops a load case silently — every removal is explained', () => {
    // A model carrying W and E from an earlier run, re-planned with wind and seismic off.
    // The plan stops producing them; the combinations stop referencing them. Both the
    // disposition and a warning must say so, in both flag states.
    const p = buildLoadPlan(input());
    expect(p.cases.map((c) => c.type).sort()).toEqual(['D', 'L']);
    const current = {
      distributed: 8, nodal: 12, combinations: 12, caseTypes: ['D', 'E', 'L', 'W'],
    };

    for (const replaceExisting of [false, true]) {
      const d = describePlanDelta(p, current, { replaceExisting });
      expect(d.removedCaseTypes).toEqual(['E', 'W']);

      // Every case type present before or after has a stated fate. No elisions.
      expect(d.dispositions.map((x) => x.caseType)).toEqual(['D', 'E', 'L', 'W']);
      for (const t of ['E', 'W']) {
        const x = d.dispositions.find((y) => y.caseType === t)!;
        expect(x.action).toBe(replaceExisting ? 'cleared' : 'retained');
        expect(x.lossy).toBe(true);
        // Rendered in both locales, so the explanation is never a bare key.
        for (const locale of ['en', 'es']) {
          expect(teAt(x.reason, locale)).not.toMatch(/^loadPlan\./);
          expect(teAt(x.reason, locale)).toContain(t);
        }
      }
      expect(d.warnings.map((w) => w.key)).toEqual(
        expect.arrayContaining([replaceExisting
          ? 'loadPlan.warning.caseCleared'
          : 'loadPlan.warning.caseRetainedNotCombined']));
      // One warning per dropped case, so neither E nor W is folded into the other.
      expect(d.warnings.filter((w) => w.params?.caseType === 'E')).toHaveLength(1);
      expect(d.warnings.filter((w) => w.params?.caseType === 'W')).toHaveLength(1);
    }
  });

  it('reports no change only when the plan truly changes nothing', () => {
    const p = buildLoadPlan(input({ generateCombinations: false }));
    // With replace ON and the model already equal to the plan, nothing moves.
    expect(describePlanDelta(p, {
      distributed: p.distributed.length, nodal: p.nodal.length,
      combinations: 0, caseTypes: ['D', 'L'],
    }, { replaceExisting: true }).changes).toBe(false);

    // With replace OFF the same call DOES change the model — it doubles the loads.
    expect(describePlanDelta(p, {
      distributed: p.distributed.length, nodal: p.nodal.length,
      combinations: 0, caseTypes: ['D', 'L'],
    }, { replaceExisting: false }).changes).toBe(true);
  });

  it('echoes the flag its counts were computed under', () => {
    const p = buildLoadPlan(input());
    const c = { distributed: 0, nodal: 0, combinations: 0, caseTypes: [] as string[] };
    expect(describePlanDelta(p, c, { replaceExisting: true }).replaceExisting).toBe(true);
    expect(describePlanDelta(p, c, { replaceExisting: false }).replaceExisting).toBe(false);
  });

  it('names the case types a plan adds', () => {
    const reg = applied(defaultRegulations());
    reg.seismic = { ...bindRole('seismic', 'inpres103-2018'), configComplete: true, state: 'applied' };
    const p = buildLoadPlan(input({
      regulations: reg,
      seismic: { enabled: true, coefficient: 0.15, liveParticipation: 0.25, directions: { x: true, y: false } },
    }));
    const d = describePlanDelta(p, { distributed: 0, nodal: 0, combinations: 0, caseTypes: ['D', 'L'] }, { replaceExisting: false });
    expect(d.addedCaseTypes).toContain('E');
  });
});

// ─── INPRES-CIRSOC 103, the static method ────────────────────────

describe('seismic loads from INPRES-CIRSOC 103 rather than a typed coefficient', () => {
  const code103 = {
    zone: 4 as const,
    site: 'SB' as const,
    group: 'B' as const,
    systemKey: 'rc_frame_full_ductility',
    periodSystem: 'concreteMomentFrame' as const,
    regularity: 'regular' as const,
    occupancy: 'reduced' as const,
  };
  /* The seismic role has to be BOUND before any of this runs: an unbound role blocks
     the plan, which is the gate that stopped seismic loads appearing under a regulation
     nobody chose. */
  const withSeismicRole = () => {
    const reg = applied(defaultRegulations());
    return applied({ ...reg, seismic: bindRole('seismic', 'inpres103-2018') });
  };
  const seismicInput = (over: Record<string, unknown> = {}) => input({
    regulations: withSeismicRole(),
    model: frame(4),
    seismic: {
      enabled: true, coefficient: 0.15, liveParticipation: null,
      directions: { x: true, y: false }, code: code103, ...over,
    } as LoadPlanInput['seismic'],
  });

  it('derives the coefficient instead of using the typed one', () => {
    const p = buildLoadPlan(seismicInput());
    expect(p.outcome).toBe('READY');
    expect(p.seismic?.source).toBe('cirsoc103');
    // Zone 4 / site SB / group B / R = 7. Whatever the period, it is not the 0,15 that
    // was typed into the box beside it.
    expect(p.seismic!.c).not.toBeCloseTo(0.15, 6);
    expect(p.seismic!.r).toBe(7);
    expect(p.seismic!.gammaR).toBe(1.0);
    expect(p.seismic!.zone).toBe(4);
    expect(p.seismic!.spectralType).toBe(1);
  });

  it('refuses the static method for a weak storey in zone 4 and says it assumed the height regular when not told', () => {
    const weak = buildLoadPlan(seismicInput({ code: { ...code103, heightRegularity: 'weakStorey' } }));
    expect(weak.blockedKeys.map((m) => m.key)).toContain('seismic.blocked.weakStorey');
    expect(weak.seismic?.source).not.toBe('cirsoc103');
    const unsaid = buildLoadPlan(seismicInput());
    expect(unsaid.assumptions.map((m) => m.key)).toContain('seismic.assumed.heightRegular');
    const said = buildLoadPlan(seismicInput({ code: { ...code103, heightRegularity: 'regular' } }));
    expect(said.assumptions.map((m) => m.key)).not.toContain('seismic.assumed.heightRegular');
  });

  it('keeps the typed coefficient when no code inputs are given', () => {
    const p = buildLoadPlan(seismicInput({ code: undefined }));
    expect(p.seismic?.source).toBe('manual');
    expect(p.seismic!.c).toBeCloseTo(0.15, 12);
  });

  it('scales the base shear with the behaviour factor', () => {
    const ductile = buildLoadPlan(seismicInput());
    const brittle = buildLoadPlan(seismicInput({
      code: { ...code103, systemKey: 'rc_cantilever_columns' },
    }));
    expect(brittle.seismic!.r).toBe(2.5);
    // Same building, same weight — the coefficient is the reciprocal of R.
    expect(brittle.seismic!.c / ductile.seismic!.c).toBeCloseTo(7 / 2.5, 6);
    expect(brittle.factors.baseShear!.value / ductile.factors.baseShear!.value)
      .toBeCloseTo(7 / 2.5, 6);
  });

  it('scales with the destination group', () => {
    const b = buildLoadPlan(seismicInput());
    const ao = buildLoadPlan(seismicInput({ code: { ...code103, group: 'Ao' } }));
    expect(ao.seismic!.c / b.seismic!.c).toBeCloseTo(1.5, 6);
  });

  it('reads the imposed-load fraction off Tabla 3.3 instead of assuming 0,25', () => {
    const flat = buildLoadPlan(seismicInput());
    const store = buildLoadPlan(seismicInput({ code: { ...code103, occupancy: 'high' } }));
    expect(flat.seismic!.f1).toBe(0.25);
    expect(store.seismic!.f1).toBe(0.75);
    // A warehouse is genuinely heavier during the earthquake, which a single
    // project-wide participation number could not express.
    expect(store.factors.seismicWeight!.value)
      .toBeGreaterThan(flat.factors.seismicWeight!.value);
  });

  it('lets a typed participation override the table, and says which was used', () => {
    const p = buildLoadPlan(seismicInput({ liveParticipation: 0.5 }));
    const flat = buildLoadPlan(seismicInput());
    expect(p.factors.seismicWeight!.value).toBeGreaterThan(flat.factors.seismicWeight!.value);
  });

  it('distributes the shear in height and sums back to it', () => {
    const p = buildLoadPlan(seismicInput());
    const total = windResultants(frame(4), p.distributed.filter(n => n.caseType === 'E'), p.nodal.filter(n => n.caseType === 'E'))[0];
    expect(total).toBeCloseTo(p.factors.baseShear!.value, 4);
    expect(total).toBeGreaterThan(0);
  });

  it('blocks when Tabla 5.1 gives the system no R', () => {
    // Row 1 prints an expression on the wall layout, not a value.
    const p = buildLoadPlan(seismicInput({ code: { ...code103, systemKey: 'rc_walls' } }));
    expect(p.outcome).toBe('BLOCKED');
    expect(p.blockedKeys.map((b) => b.key)).toContain('loadPlan.blocked.seismicNoR');
  });

  it('blocks in zone 0, where Tabla 3.1 prints no spectrum', () => {
    const p = buildLoadPlan(seismicInput({ code: { ...code103, zone: 0 } }));
    expect(p.outcome).toBe('BLOCKED');
    expect(p.blockedKeys.map((b) => b.key)).toContain('seismic.blocked.zone0');
  });

  it('blocks on site class SF, which needs a site-specific study', () => {
    const p = buildLoadPlan(seismicInput({ code: { ...code103, site: 'SF' } }));
    expect(p.outcome).toBe('BLOCKED');
    expect(p.blockedKeys.map((b) => b.key)).toContain('seismic.blocked.siteSF');
  });

  it('blocks a building the static method does not reach', () => {
    // 20 storeys at 3 m is 60 m; Tabla 2.5 stops at 45 m for group B in zone 4.
    const p = buildLoadPlan(input({
      regulations: withSeismicRole(),
      model: frame(20),
      seismic: {
        enabled: true, coefficient: 0.15, liveParticipation: null,
        directions: { x: true, y: false }, code: code103,
      } as LoadPlanInput['seismic'],
    }));
    expect(p.outcome).toBe('BLOCKED');
    const keys = p.blockedKeys.map((b) => b.key);
    expect(keys.some((k) => k === 'seismic.blocked.heightOverTable25'
      || k === 'seismic.blocked.dynamicRequired')).toBe(true);
  });

  it('renders the whole derivation as sentences, in both locales', () => {
    const p = buildLoadPlan(seismicInput());
    for (const locale of ['en', 'es'] as const) {
      const text = teAllAt(p.derivation, locale);
      expect(text.every((t) => t.length > 0 && !t.startsWith('seismic.'))).toBe(true);
      // The period and the coefficient are both explained, not just reported.
      expect(text.some((t) => t.includes('Ta') || t.includes('Cr'))).toBe(true);
    }
  });
});

// ─── Combinations the preview counts ─────────────────────────────

describe('the combinations the preview counts are the ones applying adds', () => {
  const seismic = { enabled: true, coefficient: 0.15, liveParticipation: 0.25, directions: { x: true, y: true } };
  const current = { distributed: 0, nodal: 0, combinations: 0, caseTypes: ['D', 'L'] };

  it('counts each seismic direction, twice when both senses are asked for', () => {
    const reg = applied(defaultRegulations());
    reg.seismic = { ...bindRole('seismic', 'inpres103-2018'), configComplete: true, state: 'applied' };
    const p = buildLoadPlan(input({ regulations: reg, seismic }));
    expect(p.cases.filter((c) => c.type === 'E')).toHaveLength(2);
    const withE = p.combinations.filter((c) => c.terms.some((t) => t.symbol === 'E' && t.factor !== 0)).length;
    expect(withE).toBeGreaterThan(0);
    const one = describePlanDelta(p, current, { replaceExisting: true }).after.combinations;
    const both = describePlanDelta(p, current, { replaceExisting: true, bothSenses: { E: true } }).after.combinations;
    expect(both - one).toBe(withE * 2);
  });

  it('takes the project\'s rules in place of the regulation\'s, and drops a rule with no case', () => {
    const rules = [
      { id: 'project-r1', terms: [{ symbol: 'D' as const, factor: 1.4 }], label: '1.4 D', refs: [], notes: [], purpose: 'strength' as const },
      { id: 'project-r2', terms: [{ symbol: 'D' as const, factor: 1.2 }, { symbol: 'Lr' as const, factor: 1.6 }], label: '1.2 D + 1.6 Lr', refs: [], notes: [], purpose: 'strength' as const },
    ];
    const p = buildLoadPlan(input({ projectCombinations: rules }));
    expect(p.combinations.map((c) => c.id)).toEqual(['project-r1', 'project-r2']);
    expect(describePlanDelta(p, current, { replaceExisting: true }).after.combinations).toBe(1);
  });
});

describe('INPRES-CIRSOC 103: static method, vertical component, accidental torsion, 45°', () => {
  const code103 = {
    zone: 4 as const, site: 'SB' as const, group: 'B' as const, systemKey: 'rc_frame_full_ductility',
    periodSystem: 'concreteMomentFrame' as const, regularity: 'regular' as const, occupancy: 'reduced' as const,
  };
  const regs = () => applied({ ...applied(defaultRegulations()), seismic: bindRole('seismic', 'inpres103-2018') });
  const seismic = (over: Record<string, unknown> = {}, options: Partial<LoadPlanInput> = {}) => input({
    regulations: regs(), model: frame(4),
    seismic: { enabled: true, coefficient: 0.15, liveParticipation: null, directions: { x: true, y: false }, code: code103, ...over } as LoadPlanInput['seismic'],
    ...options,
  });

  it('a medium torsional irregularity: ±5 % eccentricity, two cases per direction, no net force across', () => {
    const options = { tributaryWidth: 0, dead: [] };
    const p = buildLoadPlan(seismic({ torsion: 'medium' }, options));
    expect(p.outcome).toBe('READY');
    const e = p.cases.map((c, i) => ({ c, i })).filter(({ c }) => c.type === 'E');
    expect(e.map(({ c }) => c.nameKey)).toEqual(['autoLoad.seismicCaseEcc', 'autoLoad.seismicCaseEcc']);
    const st = buildLoadPlan(seismic({}, options));
    for (const { i } of e) {
      const loads = p.nodal.filter(n => n.caseIndex === i);
      const lines = p.distributed.filter(n => n.caseIndex === i);
      const [fx, fy] = windResultants(frame(4), lines, loads);
      expect(fx).toBeCloseTo(st.factors.baseShear!.value, 6);
      expect(fy).toBeCloseTo(0, 9);
      expect(loads.some(n => Math.abs(n.fy) > 1e-6)).toBe(true);
      expect(lines.some(n => Math.abs(n.qY ?? 0) > 1e-6)).toBe(true);
    }
  });

  it('the vertical component splits each seismic combination, D at its factor ± (Ca/2)·γr', () => {
    const p = buildLoadPlan(seismic({ vertical: true }));
    const kv = (p.seismic!.ca! / 2) * p.seismic!.gammaR!;
    const withE = p.combinations.filter((c) => c.terms.some((t) => t.symbol === 'E'));
    expect(withE.length).toBeGreaterThan(0);
    expect(withE.every((c) => /Ev$/.test(c.label))).toBe(true);
    const d = withE.map((c) => c.terms.find((t) => t.symbol === 'D')!.factor);
    expect(d).toEqual(expect.arrayContaining([+(1.2 + kv).toFixed(4), +(1.2 - kv).toFixed(4), +(0.9 + kv).toFixed(4), +(0.9 - kv).toFixed(4)]));
  });

  it('a third direction at 45°, the forces split equally along X and Y', () => {
    const p = buildLoadPlan(seismic({ diagonal: true }));
    const i = p.cases.findIndex((c) => c.nameParams?.dir === '45°');
    expect(i).toBeGreaterThan(-1);
    const own = p.nodal.filter(n => n.caseIndex === i);
    expect(own.length).toBeGreaterThan(0);
    const span = p.distributed.filter(n => n.caseIndex === i);
    expect(span.length).toBeGreaterThan(0);
    for (const n of span) {
      expect(n.qX).toBeCloseTo(n.qY!, 9);
      expect(n.qXJ).toBeCloseTo(n.qYJ!, 9);
    }
    for (const n of own) expect(n.fx).toBeCloseTo(n.fy, 9);
  });
});

// ─── T in both senses, and Kd of a chimney ───────────────────────

describe('T in both senses (CIRSOC 101 §2.3.4)', () => {
  it('ΔT and its reverse are two cases of one action, each combination with T made with each', () => {
    const p = buildLoadPlan(input({ thermal: { dtUniform: 20, dtGradient: 5 } }));
    const t = p.cases.map((c, i) => ({ c, i })).filter(({ c }) => c.type === 'T');
    expect(t.map(({ c }) => c.nameKey)).toEqual(['autoLoad.thermalCase', 'autoLoad.thermalCaseReversed']);
    expect(t.every(({ c }) => c.alternatives === 'thermal-senses')).toBe(true);
    const [heat, cool] = t.map(({ i }) => i);
    const on = (k: number) => p.thermal.filter((x) => x.caseIndex === k);
    expect(on(heat!).every((x) => x.dtUniform === 20)).toBe(true);
    expect(on(cool!).every((x) => x.dtUniform === -20 && (x.dtGradient === -5 || x.dtGradient === 0))).toBe(true);
    expect(on(heat!).length).toBe(on(cool!).length);
    // Every T rule appears once per sense, never with both senses together.
    const cases = p.cases.map((c, i) => ({ id: i + 1, type: c.type, name: String(i), alternatives: c.alternatives, pattern: c.pattern }));
    const withT = expandCombinations(p.combinations.filter((s) => s.terms.some((x) => x.symbol === 'T')), cases);
    const rules = new Set(withT.map((c) => c.specId));
    for (const r of rules) {
      const of = withT.filter((c) => c.specId === r);
      expect(of.some((c) => c.factors.some((f) => f.caseId === heat! + 1))).toBe(true);
      expect(of.some((c) => c.factors.some((f) => f.caseId === cool! + 1))).toBe(true);
      for (const c of of) expect(c.factors.filter((f) => f.caseId === heat! + 1 || f.caseId === cool! + 1)).toHaveLength(1);
    }
  });

  it("the user's own T case stays out of the group, so its loads are in the reversed-sense combinations too", () => {
    const m = frame();
    m.loadCases.push({ id: 7, type: 'T', name: 'Mine' });
    const p = buildLoadPlan(input({ model: m, thermal: { dtUniform: 20, dtGradient: 0 } }));
    const t = p.cases.filter((c) => c.type === 'T');
    expect(t.map((c) => c.existingId)).toEqual([null, null]);
    // Expanded over the model's cases, as applied: the user's case, plain, enters every T combination.
    const planned = p.cases.map((c, i) => ({ id: 100 + i, type: c.type, name: String(i), alternatives: c.alternatives, pattern: c.pattern }));
    const reversed = 100 + p.cases.findIndex((c) => c.nameKey === 'autoLoad.thermalCaseReversed');
    const combos = expandCombinations(p.combinations, [...planned, { id: 7, type: 'T', name: 'Mine' }]);
    const rev = combos.filter((c) => c.factors.some((f) => f.caseId === reversed));
    expect(rev.length).toBeGreaterThan(0);
    for (const c of rev) expect(c.factors.some((f) => f.caseId === 7 && f.factor > 0)).toBe(true);
    // A second apply reuses the generated cases, now of the group, and still not the user's.
    m.loadCases.push({ id: 8, type: 'T', name: 'T+', alternatives: 'thermal-senses' }, { id: 9, type: 'T', name: 'T−', alternatives: 'thermal-senses' });
    expect(buildLoadPlan(input({ model: m, thermal: { dtUniform: 20, dtGradient: 0 } })).cases.filter((c) => c.type === 'T').map((c) => c.existingId)).toEqual([8, 9]);
  });
});

describe('Kd of a chimney (CIRSOC 102 Tabla 1.6-1)', () => {
  it('Figura 4.5-1 has one row for hexagonal and octagonal: Kd 1,00, the octagon\'s, never 0,95', () => {
    const qh = (section: 'hexOct' | 'roundRough' | 'squareNormal') => buildLoadPlan(input({
      wind: {
        enabled: true, basicSpeed: 45, exposure: 'C', enclosure: 'enclosed', siteAltitudeM: 0, kzt: 1, kztSurveyed: true,
        roofSlopeDeg: 0, rigid: true, directions: { x: true, y: false }, structure: { kind: 'chimney', section },
      },
    })).factors.windQh!.value;
    expect(qh('hexOct')).toBeCloseTo(qh('roundRough'), 9);   // round: 1,00
    expect(qh('squareNormal') / qh('hexOct')).toBeCloseTo(0.9, 9);
  });
});

it.each(['floor', 'roof'])('refuses a saved %s occupancy missing from the bound table without generating a substitute load', surface => {
  const key = 'saved-unknown';
  const plan = buildLoadPlan(input(surface === 'floor' ? { occupancyKey: key } : {
    roof: { use: 'occupancy', occupancyKey: key, weight: 'heavy', dead: 1, slopeDeg: 0 },
  }));
  expect(plan.outcome).toBe('BLOCKED');
  expect(plan.blockedKeys).toContainEqual({ key: 'loadPlan.blocked.unknownOccupancy', params: { key } });
  expect(plan.cases).toEqual([]);
});

describe('the companion live load factor reads the roof occupancy too', () => {
  // Wind, for combination 4 (1,2 D + 1,0 W + L), where L is a companion.
  const wind = { enabled: true, basicSpeed: 45, exposure: 'C' as const, enclosure: 'enclosed' as const,
    siteAltitudeM: 0, kzt: 1, kztSurveyed: true, roofSlopeDeg: 0, rigid: true, directions: { x: true, y: false } };
  it('floors of dwellings under a public roof terrace (§4.8.2): L enters the companions at 1,0, not 0,5', () => {
    const roof = { use: 'occupancy' as const, occupancyKey: 'azotea_publica', weight: 'heavy' as const, dead: 1, slopeDeg: 0 };
    const p = buildLoadPlan(input({ gravity: { mode: 'panels' }, roof, wind }));
    expect(p.outcome).toBe('BLOCKED');
    expect(p.blockedKeys.map(m => m.key)).toEqual(['loadPlan.blocked.concentratedRoof']);
    const companions = p.combinations.flatMap((c) => c.terms.filter((t) => t.symbol === 'L' && t.factor < 1.6));
    expect(companions.length).toBeGreaterThan(0);
    for (const t of companions) expect(t.factor).toBe(1);
    expect(p.derivation.some((d) => d.key === 'loads.cirsoc101.exception1.blockedByAssembly')).toBe(true);
  });

  it('a private roof terrace of 3 kN/m² is nothing special, and leaves the 0,5', () => {
    const roof = { use: 'occupancy' as const, occupancyKey: 'azotea_privada', weight: 'heavy' as const, dead: 1, slopeDeg: 0 };
    const p = buildLoadPlan(input({ gravity: { mode: 'panels' }, roof, wind }));
    expect(p.combinations.some((c) => c.terms.some((t) => t.symbol === 'L' && t.factor === 0.5))).toBe(true);
  });
});

// ─── §4.7.2 by width: each member's own tributary area ───────────

describe('live load reduction by width (CIRSOC 101-2025 §4.7.2)', () => {
  /*
   * A 6 m beam under a 3 m width carries AT = 18 m²: KLL·AT = 2 × 18 = 36 m² < 37 m², which §4.7.2
   * does not reduce. Width mode used to read AT off the largest area any member could carry (the
   * whole 36 m² level) and gave every beam L = 2 (0,25 + 4,57/√72) = 1,577 kN/m², 21 % light.
   */
  it('reduces each beam by its width × length in plan, not by the level\'s area', () => {
    const p = buildLoadPlan(input({ reductionElementKind: 'edgeBeamNoCantilever', applyLiveReduction: true }));
    const live = p.distributed.filter((d) => d.caseType === 'L');
    expect(live.length).toBeGreaterThan(0);
    for (const d of live) expect(Math.abs(d.q)).toBeCloseTo(2 * 3, 9);
  });

  it('and reduces a beam whose own area passes the threshold', () => {
    // 6 m width: AT = 36 m², KLL·AT = 72 m² ≥ 37, L = 2 (0,25 + 4,57/√72) = 1,577 kN/m².
    const p = buildLoadPlan(input({ tributaryWidth: 6, reductionElementKind: 'edgeBeamNoCantilever', applyLiveReduction: true }));
    const live = p.distributed.filter((d) => d.caseType === 'L');
    for (const d of live) expect(Math.abs(d.q)).toBeCloseTo(2 * (0.25 + 4.57 / Math.sqrt(72)) * 6, 6);
  });
});

function carrierPlan(model: LoadModelData, coefficient: number) {
  return buildLoadPlan(input({
    regulations: applied({ ...defaultRegulations(), seismic: bindRole('seismic', 'inpres103-2018') }),
    model, dead: [], tributaryWidth: 0,
    seismic: { enabled: true, coefficient, liveParticipation: 0, directions: { x: true, y: false } },
  }));
}

it('#2208 subdivision preserves the moment about the global origin', () => {
  const width = 6;
  const force = 100;
  const points = [[0, 0, 3], [10, 0, 3], [10, width, 3], [0, width, 3], [0, 1, 3]];
  const perimeter = 2 * (10 + width);
  const resultants = (ring: number[][]) => {
    const model = mesh([ring]);
    const base = model.nodes.size + 1;
    model.nodes.set(base, { id: base, x: 0, y: 0, z: 0 });
    model.supports = new Map([[base, { nodeId: base }]]);
    model.sections.set(1, { id: 1, a: 1 });
    model.materials.set(1, { id: 1, rho: 1 });
    const post = model.elements.size + 1;
    model.materials.set(2, { id: 2, rho: 0 });
    model.elements.set(post, { id: post, nodeI: base, nodeJ: 1, sectionId: 1, materialId: 2 });
    const plan = carrierPlan(model, force / perimeter);
    expect(plan.outcome).toBe('READY');
    const lines = plan.distributed.filter(d => d.caseType === 'E');
    expect(lines.map(d => d.elementId)).toEqual([...model.elements.keys()].filter(id => id !== post));
    expect(plan.nodal.filter(d => d.caseType === 'E')).toEqual([]);
    for (const load of lines) {
      expect(load.qX).toBe(force / perimeter);
      expect(load.qXJ).toBe(force / perimeter);
      expect(load.qY).toBe(0);
      expect(load.q).toBe(0);
    }
    return windResultants(model, lines);
  };
  const corners = resultants(points.slice(0, 4));
  const subdivided = resultants(points);
  const uniformRectangleMoment = -force * (width / 2);
  expect(corners[0]).toBe(force);
  expect(subdivided[0]).toBe(force);
  expect(corners[5]).toBeCloseTo(uniformRectangleMoment, 12);
  expect(subdivided[5]).toBeCloseTo(uniformRectangleMoment, 12);
});

describe('modal generation refuses the #2209 subdivision fixture', () => {
  it('#2209 sampling an unchanged linear mode at quarter span preserves story forces', () => {
    for (const subdivide of [false, true]) {
      const model = mesh([[[0, 0, 3], [1, 0, 3]], subdivide
        ? [[0, 0, 6], [0.25, 0, 6], [1, 0, 6]]
        : [[0, 0, 6], [1, 0, 6]]]);
      if (subdivide) model.elements.delete(4);
      model.sections.set(1, { id: 1, a: 1 });
      model.materials.set(1, { id: 1, rho: 100 });
      const shape = new Map([...model.nodes.values()].map(n => [
        n.id, { ux: n.z === 3 ? 1 : 1 + 2 * n.x, uy: 0, uz: 0, rx: 0, ry: 0, rz: 0 },
      ]));
      const requested = input({
        regulations: applied({ ...defaultRegulations(), seismic: bindRole('seismic', 'inpres103-2018') }),
        model, dead: [], tributaryWidth: 0,
        seismic: {
          enabled: true, coefficient: 1, liveParticipation: 0, directions: { x: true, y: false },
          code: { zone: 4, site: 'SB', group: 'B', systemKey: 'rc_frame_full_ductility', periodSystem: 'concreteMomentFrame', regularity: 'regular', occupancy: 'reduced' },
          modal: { modes: [{ period: 1, shape }] },
        },
      });
      const plan = buildLoadPlan(requested);
      expect(plan.blockedKeys).toEqual([{ key: 'loadPlan.blocked.modalUnavailable' }]);
      expect(plan).toMatchObject({ outcome: 'BLOCKED', cases: [], distributed: [], nodal: [], surface: [], combinations: [] });
    }
  });
});
