import { buildLoadPlan, type LoadModelData, type LoadPlan, type LoadPlanInput } from '../../engine/loads/load-plan';
import { FAMILY_STACKS, type LoadFamilyChoice } from '../../codes/families/stacks';
import { bindRole, defaultRegulations, unsetBinding, type ProjectRegulations, type RegulationRole } from '../../codes/roles';
import { factorsBySymbol, verdictOf, type BankCase, type CombinationSet, type Observed } from '../compare';

const WIND = { enabled: true, basicSpeed: 45, exposure: 'C', enclosure: 'enclosed', siteAltitudeM: 0, kzt: 1, kztSurveyed: false, roofSlopeDeg: 0, rigid: true, directions: { x: true, y: true } };
const SEISMIC = { enabled: true, coefficient: 0, liveParticipation: null, directions: { x: true, y: true }, vertical: false };

export const OFFICES: Readonly<Record<LoadFamilyChoice, string>> = { cirsoc: 'oficina', eurocode: 'ec-B', uk: 'uk-B1', us: 'offices', turkey: 'tr_office', ecuador: 'nec_offices', brazil: 'nbr_office', mexico: 'ntc_office', india: 'is_offices', colombia: 'nsr_offices', peru: 'pe_offices', bangladesh: 'bd_offices', pakistan: 'pk_offices', chile: 'cl_offices', bolivia: 'bo_offices', vietnam: 'vn_B1', indonesia: 'id_offices' };

export const SITE: Record<LoadFamilyChoice, { codeInputs: Record<string, unknown>; wind?: object; seismic?: object }> = {
  cirsoc: { codeInputs: {}, wind: { basicSpeed: 45, exposure: 'C' }, seismic: { code: { zone: 3, site: 'SC', group: 'B', systemKey: 'rc_frame_full_ductility', periodSystem: 'concreteMomentFrame', regularity: 'regular', occupancy: 'reduced' } } },
  eurocode: { codeInputs: { 'en1991-1-4': { vb0: 27, terrain: 'II' }, 'en1998-1': { agR: 0.25, groundType: 'B', q: 3 } } },
  uk: { codeInputs: { 'en1991-1-4-uk': { vbMap: 24, altitude: 100, terrain: 'II' } } },
  us: { codeInputs: { 'asce7-22-wind': { V: 50, exposure: 'C' }, 'asce7-22-seismic': { sds: 1.0, sd1: 0.6, s1: 0.4, tl: 8, systemKey: 'steelSMF', periodKey: 'steelMRF' } } },
  turkey: { codeInputs: { tbdy2018: { ss: 1.0, s1: 0.3, soil: 'ZC', bks: 3, system: 'A11', tp: 0.4 } } },
  ecuador: { codeInputs: { 'nec15-wind': { speed: 30, exposure: 'B' }, 'nec15-seismic': { zone: 'V', region: 'sierra', soil: 'C' } } },
  brazil: { codeInputs: { 'nbr6123-wind': { v0: 40, category: 'II' }, 'nbr15421-seismic': { ag: 0.1, site: 'C' } } },
  mexico: { codeInputs: { 'ntc23-wind': { vr: 36, roughness: 'R2' }, 'ntc23-seismic': { zone: 'B', a0: 0.2, c: 0.6, ta: 0.5, tb: 1.5, k: 0.7, q: 2 } } },
  india: { codeInputs: { 'is875-3-wind': { zone: 44, terrain: 2 }, 'is1893-seismic': { seismicZone: 'IV', soil: 'II', importance: 'other' } } },
  colombia: { codeInputs: { 'nsr10-wind': { region: 3, exposure: 'C' }, 'nsr10-seismic': { aa: 0.25, av: 0.25, soil: 'C' } } },
  peru: { codeInputs: { 'e020-wind': { speedKmh: 100 }, 'e030-seismic': { zone: 4, soil: 'S1' } } },
  bangladesh: { codeInputs: { 'bnbc2020-wind': { V: 60, exposure: 'B' }, 'bnbc2020-seismic': { bnbcZone: 3, site: 'SC' } } },
  pakistan: { codeInputs: { 'bcp2021-wind': { speedRegion: 'interior', exposure: 'C' }, 'bcp2021-seismic': { ss: 1.0, s1: 0.4, siteClass: 'C' } } },
  chile: { codeInputs: { 'nch432-wind': { latitudeS: 33.4, altitudeM: 500, exposure: 'C', caseSet: 'case1' }, 'nch433-seismic': { comuna: 'Metropolitana de Santiago/Santiago', site: 'C', tx: 0.4, ty: 0.4 } } },
  bolivia: { codeInputs: { 'nb1225003-wind': { windCity: 'La Paz', exposure: 'C', caseSet: 'case1' }, 'nbds2023-seismic': { nbdsTown: 'Cochabamba/Cochabamba', soil: 'S2' } } },
  vietnam: { codeInputs: { 'tcvn2737-wind': { w0: 0.95 }, 'tcvn9386-seismic': { agR: 0.1, groundType: 'C', q: 3, combine30: false } } },
  indonesia: { codeInputs: { 'sni1727-wind': { V: 40, exposure: 'C' }, 'sni1726-seismic': { ss: 1.0, s1: 0.4, siteClass: 'D' } } },
};

interface Building { storeys: number; bay_m: number; storey_height_m: number; member_area_m2: number; unit_weight_kN_m3: number; dead_kPa: number; edge_beams_off?: { out_m: number; up_m: number } }

export function buildingModel(b: Building): LoadModelData {
  const nodes = new Map<number, { id: number; x: number; y: number; z?: number }>();
  const elements: LoadModelData['elements'] = new Map();
  const off = b.edge_beams_off && { x: 0, y: -b.edge_beams_off.out_m, z: b.edge_beams_off.up_m };
  let nid = 1, eid = 1;
  const grid: number[][] = [];
  for (let s = 0; s <= b.storeys; s++) {
    const level: number[] = [];
    for (const [x, y] of [[0, 0], [b.bay_m, 0], [b.bay_m, b.bay_m], [0, b.bay_m]]) { nodes.set(nid, { id: nid, x: x!, y: y!, z: s * b.storey_height_m }); level.push(nid++); }
    grid.push(level);
  }
  for (let s = 0; s < b.storeys; s++) {
    for (let i = 0; i < 4; i++) elements.set(eid, { id: eid++, nodeI: grid[s]![i]!, nodeJ: grid[s + 1]![i]!, sectionId: 1, materialId: 1 });
    for (let i = 0; i < 4; i++) elements.set(eid, { id: eid++, nodeI: grid[s + 1]![i]!, nodeJ: grid[s + 1]![(i + 1) % 4]!, sectionId: 1, materialId: 1, ...(off && i === 0 ? { offset: { frame: 'global' as const, i: off, j: off } } : {}) });
  }
  return { nodes, elements, sections: new Map([[1, { id: 1, a: b.member_area_m2 }]]), materials: new Map([[1, { id: 1, rho: b.unit_weight_kN_m3 }]]), loadCases: [], supports: new Map(grid[0]!.map((id) => [id, { nodeId: id }])) } as LoadModelData;
}

export function familyStack(family: LoadFamilyChoice): ProjectRegulations {
  const reg = defaultRegulations();
  for (const [role, id] of Object.entries(FAMILY_STACKS[family]) as Array<[RegulationRole, string | null]>) {
    reg[role] = id ? { ...bindRole(role, id), configComplete: true, state: 'applied', appliedAtRevision: 0 } : unsetBinding(role);
  }
  return reg;
}

const SNOW_KEY: Partial<Record<LoadFamilyChoice, [string, string]>> = { eurocode: ['en1991-1-3', 'sk'], us: ['asce7-22-snow', 'pg'] };

export function planInput(family: LoadFamilyChoice, building: Building, withSite: boolean, gravity: 'panels' | 'width' = 'panels', width = 3, snowGround?: number): LoadPlanInput {
  const site = SITE[family];
  const snowKey = SNOW_KEY[family];
  return {
    ...(snowGround ? { snow: { enabled: true, pg: snowGround, source: 'site', terrain: 'C', exposure: 'partial', thermal: 'normal', category: 'II', roofKind: 'mono', slippery: false, roofSlopeDeg: 0, partial: false } } : {}),
    regulations: familyStack(family), model: buildingModel(building), dead: [{ labelKey: 'a', q: building.dead_kPa }], occupancyKey: OFFICES[family], tributaryWidth: width,
    reductionElementKind: 'interiorBeam', floorsSupported: 1, applyLiveReduction: false, generateCombinations: true,
    codeInputs: withSite ? { ...site.codeInputs, ...(snowGround && snowKey ? { [snowKey[0]]: { [snowKey[1]]: snowGround } } : {}) } : {}, gravity: gravity === 'panels' ? { mode: 'panels', loadEveryPanel: true } : { mode: 'width' }, combinationSet: 'both',
    wind: { ...WIND, ...(site.wind ?? {}) } as never,
    ...(family === 'uk' ? {} : { seismic: { ...SEISMIC, ...(site.seismic ?? {}) } as never }),
  } as LoadPlanInput;
}

function resultants(p: LoadPlan, m: LoadModelData) {
  const length = (id: number) => { const e = m.elements.get(id)!, a = m.nodes.get(e.nodeI)!, b = m.nodes.get(e.nodeJ)!; return Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0)); };
  return p.cases.map((c, i) => {
    const r = { type: c.type, x: 0, y: 0, z: 0 };
    for (const d of p.distributed) {
      if ((d.caseIndex ?? p.cases.findIndex((k) => k.type === d.caseType)) !== i) continue;
      const L = (d.b ?? length(d.elementId)) - (d.a ?? 0);
      r.z += ((d.q + (d.qJ ?? d.q)) / 2) * L; r.x += (((d.qX ?? 0) + (d.qXJ ?? d.qX ?? 0)) / 2) * L; r.y += (((d.qY ?? 0) + (d.qYJ ?? d.qY ?? 0)) / 2) * L;
    }
    for (const q of p.nodal) {
      if ((q.caseIndex ?? p.cases.findIndex((k) => k.type === q.caseType)) !== i) continue;
      r.x += q.fx; r.y += q.fy; r.z += q.fz;
    }
    return r;
  });
}

/** How far along y the force of the top level in X stands from the middle of the plan, m; cases of opposite accidental eccentricity cancel. */
function topLever(p: LoadPlan, m: LoadModelData, top: number): number | null {
  const at = [...m.nodes.values()].filter((n) => n.z === top), mid = (k: 'x' | 'y') => at.reduce((s, n) => s + n[k], 0) / at.length, [x0, y0] = [mid('x'), mid('y')];
  const levers = p.cases.flatMap((c, i) => {
    if (c.type !== 'E') return [];
    const loads = p.nodal.filter((q) => q.caseIndex === i && m.nodes.get(q.nodeId)!.z === top), force = loads.reduce((s, q) => s + q.fx, 0);
    if (Math.abs(force) < 1e-6) return [];
    return [-loads.reduce((s, q) => { const n = m.nodes.get(q.nodeId)!; return s + (n.x - x0) * q.fy - (n.y - y0) * q.fx + (q.mz ?? 0); }, 0) / force];
  });
  return levers.length ? levers.reduce((s, v) => s + v, 0) / levers.length : null;
}

const factor = (p: LoadPlan, key: string): number | null => {
  const v = (p.factors as Record<string, { value?: unknown } | undefined>)[key]?.value;
  return typeof v === 'number' ? v : null;
};

export function runLoads(c: BankCase): Observed | { error: string } {
  const family = c.code as LoadFamilyChoice;
  const building = (c.inputs as { building: Building }).building;
  try {
    const input = planInput(family, building, c.group !== 'missing-data', (c.inputs as { gravity?: 'panels' | 'width' }).gravity ?? 'panels', (c.inputs as { tributary_width_m?: number }).tributary_width_m ?? 3, (c.inputs as { site?: { snow?: { ground_kPa?: number } } }).site?.snow?.ground_kPa);
    const p = buildLoadPlan(input);
    if (c.group === 'missing-data') return { 'plan.outcome': verdictOf('loadPlan', p.outcome), 'plan.blocked': p.blockedKeys.map((b) => b.key).join(', ') };
    const cases = resultants(p, input.model);
    const sum = (types: string[]) => -cases.filter((k) => types.includes(k.type)).reduce((s, k) => s + k.z, 0);
    const wind = cases.filter((k) => k.type === 'W');
    const senses = ['x', 'y'].flatMap((axis) => [1, -1].map((sign) => wind.some((k) => sign * (k as unknown as Record<string, number>)[axis]! > 1e-6)));
    const strength: CombinationSet = p.combinations.filter((k) => (k.purpose ?? 'strength') === 'strength').map((k) => factorsBySymbol(k.terms));
    const weight = factor(p, 'seismicWeight'), shear = factor(p, 'baseShear');
    const quake = p.cases.findIndex((k, i) => k.type === 'E' && Math.abs(cases[i]!.x) > 1e-6);
    const z = (id: number) => input.model.nodes.get(id)!.z ?? 0;
    const top = Math.max(...[...input.model.nodes.values()].map((n) => n.z ?? 0));
    const lateral = quake < 0 ? [] : [
      ...p.nodal.filter((q) => (q.caseIndex ?? p.cases.findIndex((k) => k.type === q.caseType)) === quake).map((q) => ({ z: z(q.nodeId), fx: q.fx })),
      ...p.distributed.filter((d) => (d.caseIndex ?? p.cases.findIndex((k) => k.type === d.caseType)) === quake).map((d) => {
        const e = input.model.elements.get(d.elementId)!, a = input.model.nodes.get(e.nodeI)!, b = input.model.nodes.get(e.nodeJ)!;
        const L = (d.b ?? Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0))) - (d.a ?? 0);
        return { z: ((a.z ?? 0) + (b.z ?? 0)) / 2, fx: (((d.qX ?? 0) + (d.qXJ ?? d.qX ?? 0)) / 2) * L };
      }),
    ];
    const total = lateral.reduce((s2, q) => s2 + q.fx, 0);
    return {
      'plan.outcome': verdictOf('loadPlan', p.outcome), 'plan.blocked': p.blockedKeys.map((b) => b.key).join(', ') || null,
      'dead.total': sum(['D']), 'live.total': sum(['L']), 'live.offices': factor(p, 'occupancy'),
      'snow.roof-total': cases.some((k) => k.type === 'S') ? Math.max(...cases.filter((k) => k.type === 'S').map((k) => -k.z)) : null,
      'wind.velocity-pressure': factor(p, 'windQh'), 'wind.resultant-x': wind.length ? Math.max(...wind.map((k) => Math.abs(k.x))) : null, 'seismic.weight': weight, 'seismic.base-shear': shear,
      'seismic.coefficient': weight && shear ? shear / weight : null,
      'seismic.top-level-share': Math.abs(total) > 1e-9 ? lateral.filter((q) => Math.abs(q.z - top) < 1e-6).reduce((s2, q) => s2 + q.fx, 0) / total : null,
      'seismic.top-level-lever': topLever(p, input.model, top),
      'combinations.strength': strength,
      'wind.senses': wind.length === 0 ? null : senses.every(Boolean) ? 'both senses of both axes' : `x+ ${senses[0]}, x− ${senses[1]}, y+ ${senses[2]}, y− ${senses[3]}`,
    };
  } catch (err) {
    return { error: (err as Error).message };
  }
}
