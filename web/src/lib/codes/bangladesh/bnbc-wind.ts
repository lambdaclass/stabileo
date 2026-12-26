import type { Exposure, WindProject } from '../cirsoc102/wind';
import { CP_SIDE_WALL, CP_WINDWARD_WALL, cpLeewardWall, internalPressureCoefficient } from '../cirsoc102/wind';
import { derived, type ProvenancedValue } from '../regulation';
import { msg, round } from '../message';
import { windLoadCases, type WindAxis, type WindDirection } from '../../engine/loads/wind-cases';
import { windRoofCarriers } from '../../engine/loads/wind-roof-geometry';
import { windHeightField, WindPressureRefusal } from '../../engine/loads/wind-pressure-field';
import type { LevelMass, LoadPlanInput, PlanSink } from '../../engine/loads/load-plan';
import { invalidField } from '../families/code-input-guard';
import { BD_ADAPTER, CATEGORIES, ENCLOSURES, EXPOSURES, WIND_DEFAULTS, categoryOf, codeInput, type BdBasisInput, type BdExposure, type BdWindInput, type OccupancyCategory } from './inputs';
import { place } from './places';
import { BNBC } from './refs';

/** Table 6.2.10. */
export const EXPOSURE: Readonly<Record<BdExposure, { alpha: number; zg: number }>> = Object.freeze({
  A: { alpha: 7.0, zg: 365.76 },
  B: { alpha: 9.5, zg: 274.32 },
  C: { alpha: 11.5, zg: 213.36 },
});
export const Z_MIN_M = 4.57;
/** Table 6.2.12, buildings' main wind-force resisting system. */
export const KD = 0.85;
/** Sec 2.4.8.1, rigid structures. */
export const G_RIGID = 0.85;
/** Sec 2.4.1, minimum design wind loading. */
export const MIN_KNM2 = 0.5;
/** Table 6.2.9; category I takes the 0.87 of regions up to 44 m/s, which the 0.77 of cyclone-prone regions above it never exceeds. */
export const IMPORTANCE: Readonly<Record<OccupancyCategory, number>> = { I: 0.87, II: 1, III: 1.15, IV: 1.15 };
/** The equivalent exposure of CIRSOC 102 / ASCE 7 the shared case generator is told; it reads only the geometry. */
const AS_EXPOSURE: Readonly<Record<BdExposure, Exposure>> = { A: 'B', B: 'C', C: 'D' };

export const REF = {
  speed: BNBC('Table 6.2.8', 'basic wind speeds for selected locations'),
  importance: BNBC('Table 6.2.9', 'importance factor (wind loads)'),
  exposure: BNBC('Table 6.2.10', 'terrain exposure constants'),
  kz: BNBC('Table 6.2.11', 'velocity pressure exposure coefficients'),
  kd: BNBC('Table 6.2.12', 'wind directionality factor'),
  kzt: BNBC('2.4.7.2', 'topographic factor'),
  g: BNBC('2.4.8.1', 'gust effect factor, rigid structures'),
  qz: BNBC('2.4.9.5', 'velocity pressure, Eq. 6.2.17'),
  gcpi: BNBC('Figure 6.2.5', 'internal pressure coefficient'),
  cp: BNBC('Figure 6.2.6', 'external pressure coefficients'),
  p: BNBC('2.4.11.2', 'main wind-force resisting systems, Eq. 6.2.19'),
  min: BNBC('2.4.1', 'minimum design wind loading'),
  cases: BNBC('Figure 6.2.9', 'design wind load cases'),
};

/** Table 6.2.11, note 2, Case 2: Kz = 2.01 (z/zg)^(2/α), z not below 4.57 m. */
export function kz(zM: number, exposure: BdExposure): number {
  const { alpha, zg } = EXPOSURE[exposure];
  return 2.01 * Math.pow(Math.min(Math.max(zM, Z_MIN_M), zg) / zg, 2 / alpha);
}

/** Eq. 6.2.17, N/m² with V in m/s: qz = 0.613 Kz Kzt Kd V² I. */
export function velocityPressure(zM: number, w: { V: number; exposure: BdExposure; kzt: number; importance: number }): number {
  return 0.613 * kz(zM, w.exposure) * w.kzt * KD * w.V * w.V * w.importance;
}

/** Eq. 6.2.19 with q already holding Kd and I. */
export const designPressure = (q: number, qi: number, cp: number, gcpi: number): number => q * G_RIGID * cp - qi * gcpi;

export function wallCp(lOverB: number) {
  return { windward: CP_WINDWARD_WALL, leeward: cpLeewardWall(lOverB), side: CP_SIDE_WALL };
}

/** V from the location, or the one typed; undefined where neither gives a positive speed. */
export function basicSpeed(wi: BdWindInput): { v: number; from: 'location' | 'typed' } | undefined {
  const p = place(wi.location);
  if (p?.v !== undefined) return { v: p.v, from: 'location' };
  return wi.V !== undefined && wi.V > 0 ? { v: wi.V, from: 'typed' } : undefined;
}

export function planBdWind(input: LoadPlanInput, allLevels: LevelMass[], sink: PlanSink): { windQh: ProvenancedValue<number> | undefined } {
  const work: PlanSink = { ...sink, cases: [...sink.cases], nodal: [...sink.nodal], distributed: [...sink.distributed], derivation: [...sink.derivation], refs: [...sink.refs], assumptions: [...sink.assumptions], unsupportedKeys: [...sink.unsupportedKeys], blockedKeys: [...sink.blockedKeys] };
  try {
    const result = planUnchecked(input, allLevels, work);
    for (const key of ['cases', 'nodal', 'distributed', 'derivation', 'refs', 'assumptions', 'unsupportedKeys', 'blockedKeys'] as const) {
      const target = sink[key] as unknown[];
      for (let i = target.length; i < work[key].length; i++) target.push(work[key][i]);
    }
    return result;
  } catch (error) {
    if (!(error instanceof WindPressureRefusal)) throw error;
    sink.blockedKeys.push(msg(error.message));
    return { windQh: undefined };
  }
}

function planUnchecked(input: LoadPlanInput, allLevels: LevelMass[], sink: PlanSink): { windQh: ProvenancedValue<number> | undefined } {
  const none = { windQh: undefined };
  if (!input.wind?.enabled) return none;
  const wi = codeInput<BdWindInput>(input, BD_ADAPTER.wind);
  const { derivation, refs, unsupportedKeys, blockedKeys, cases, nodal, distributed, assumptions } = sink;
  const invalid = invalidField(wi, { exposure: [...EXPOSURES], enclosure: [...ENCLOSURES] }) ?? invalidField(codeInput<BdBasisInput>(input, BD_ADAPTER.basis), { category: [...CATEGORIES] });
  if (invalid) { blockedKeys.push(invalid); return none; }
  if (wi.location !== undefined && place(wi.location)?.v === undefined) { blockedKeys.push(msg('loads.bd.wind.blocked.location', { location: String(wi.location) })); return none; }
  const speed = basicSpeed(wi);
  if (!speed) { blockedKeys.push(msg('loads.bd.wind.blocked.speed')); return none; }
  if (wi.kzt !== undefined && !(wi.kzt >= 1)) { blockedKeys.push(msg('loads.bd.wind.blocked.kzt')); return none; }
  if (input.wind.structure && input.wind.structure.kind !== 'building') { unsupportedKeys.push(msg('loads.bd.wind.unsupported.otherStructure')); return none; }

  const region = input.wind.region ? new Set(input.wind.region) : null;
  const modelElevations = allLevels.map((l) => l.elevation);
  const levels = region ? allLevels.map((l) => ({ ...l, nodeIds: l.nodeIds.filter((id) => region.has(id)) })).filter((l) => l.nodeIds.length > 0) : allLevels;
  const pts = [...input.model.nodes.entries()].filter(([id]) => !region || region.has(id)).map(([, n]) => n);
  if (!pts.length) { unsupportedKeys.push(msg('loadPlan.note.windEmptyRegion')); return none; }

  const category = categoryOf(input);
  const exposure = wi.exposure ?? WIND_DEFAULTS.exposure;
  const kzt = wi.kzt ?? WIND_DEFAULTS.kzt;
  const enclosure = wi.enclosure ?? WIND_DEFAULTS.enclosure;
  const importance = IMPORTANCE[category];
  const w = { V: speed.v, exposure, kzt, importance };
  const base = modelElevations.length ? Math.min(...modelElevations) : 0;
  const extent = Math.max(...levels.map((l) => l.elevation - base), 0);
  const model = {
    ...input.model,
    nodes: new Map([...input.model.nodes].filter(([id]) => !region || region.has(id)).map(([id, node]) => [id, { ...node, z: (node.z ?? 0) - base }])),
    elements: region ? new Map([...input.model.elements].filter(([, e]) => region.has(e.nodeI) && region.has(e.nodeJ))) : input.model.elements,
  };
  const roof = windRoofCarriers(model);
  if (!roof.members.length) throw new WindPressureRefusal('wind.pressure.roofUnresolved');
  const h = roof.meanHeight;
  const top = Math.max(extent, ...pts.map((n) => (n.z ?? 0) - base));
  const xs = pts.map((n) => n.x), ys = pts.map((n) => n.y);
  const bx = Math.max(...xs) - Math.min(...xs), by = Math.max(...ys) - Math.min(...ys);
  const qh = velocityPressure(h, w);
  const gcpi = internalPressureCoefficient(enclosure);
  const slope = wi.roofSlopeDeg ?? input.wind.roofSlopeDeg ?? 0;
  refs.push(REF.speed, REF.importance, REF.qz, REF.kz, REF.exposure, REF.kd, REF.kzt, REF.g, REF.gcpi, REF.cp, REF.p);
  derivation.push(msg(speed.from === 'location' ? 'loads.bd.wind.derivation.location' : 'loads.bd.wind.derivation.typed', { location: wi.location ?? '', v: round(speed.v, 1) }));
  derivation.push(msg('loads.bd.wind.derivation.qh', {
    category, i: importance, exposure, h: round(h, 2), kh: round(kz(h, exposure), 3), kzt: round(kzt, 3), kd: KD, qh: round(qh, 0), g: G_RIGID, gcpi,
  }));
  if (wi.exposure === undefined) assumptions.push(msg('loads.bd.wind.assumption.exposure', { exposure }));
  if (category === 'I') unsupportedKeys.push(msg('loads.bd.wind.note.categoryI'));

  const axes0 = wi.directions ?? { x: true, y: true };
  const dirs: WindDirection[] = [...(axes0.x ? (['+x', '-x'] as const) : []), ...(axes0.y ? (['+y', '-y'] as const) : [])];
  const axes: WindAxis[] = [];
  for (const [axis, along, across] of [['x', bx, by], ['y', by, bx]] as const) {
    if (!dirs.some((d) => d.endsWith(axis))) continue;
    const cp = wallCp(Math.max(along, 1e-6) / Math.max(across, 1e-6));
    derivation.push(msg('loads.bd.wind.derivation.walls', { dir: axis.toUpperCase(), lb: round(along / Math.max(across, 1e-6), 2), cpw: cp.windward, cpl: round(cp.leeward, 3), cps: cp.side }));
    const netAt = (z: number) => (designPressure(velocityPressure(Math.max(z - base, 0), w), qh, cp.windward, 0) - designPressure(qh, qh, cp.leeward, 0)) / 1000;
    const bandNet = (z0: number, z1: number) => {
      const n = 8, hh = (z1 - z0) / n;
      if (z1 <= z0) return netAt(base + z0);
      let sum = netAt(base + z0) + netAt(base + z1);
      for (let k = 1; k < n; k++) sum += (k % 2 ? 4 : 2) * netAt(base + z0 + k * hh);
      return (sum * hh) / 3 / (z1 - z0);
    };
    const elevated = levels.filter((l) => l.elevation > base + 1e-6);
    elevated.forEach((lv, i) => {
      const below = i === 0 ? Math.max(base, ...modelElevations.filter((z) => z < lv.elevation - 1e-6)) : elevated[i - 1]!.elevation;
      const above = i === elevated.length - 1 ? lv.elevation : elevated[i + 1]!.elevation;
      const z0 = (below + lv.elevation) / 2 - base, z1 = (lv.elevation + above) / 2 - base;
      const net = bandNet(z0, z1);
      const force = net * across * (z1 - z0);
      derivation.push(msg('loadPlan.derivation.windLevel', { dir: axis.toUpperCase(), level: round(lv.elevation, 2), z0: round(z0, 2), z1: round(z1, 2), net: round(net, 3), force: round(force, 1) }));
      if (MIN_KNM2 * across * (z1 - z0) > force) {
        unsupportedKeys.push(msg('loads.bd.wind.minimumGoverns', { dir: axis.toUpperCase(), level: round(lv.elevation, 2), min: MIN_KNM2 }));
        if (!refs.includes(REF.min)) refs.push(REF.min);
      }
    });
    const field = (pressure: (z: number) => number, to = extent) => windHeightField({
      model: input.model, axis, from: base, to: base + to, region: region ?? undefined,
      boundaries: [base + Z_MIN_M, base + EXPOSURE[exposure].zg], pressure, width: across > 0 ? across : input.tributaryWidth,
    });
    const pressureField = field(netAt);
    const minimumField = field(() => MIN_KNM2, Math.max(top, extent));
    const project: WindProject = {
      basicSpeed: speed.v, exposure: AS_EXPOSURE[exposure], siteAltitudeM: 0, kzt, kztSurveyed: kzt !== 1, structureKind: 'building',
      enclosure, meanRoofHeight: h, L: Math.max(along, 1), B: Math.max(across, 1), roofSlopeDeg: slope, rigid: true,
    };
    axes.push({ axis, across, along, pressureField, minimumField, project, qhNm2: qh, gcpi, G: G_RIGID });
    derivation.push(msg('loadPlan.derivation.wind', { dir: axis.toUpperCase(), qh: round(qh, 0), net: round(bandNet(h, h), 3), front: round(across, 1) }));
  }
  if (!axes.length) { blockedKeys.push(msg('loads.tr.noDirection')); return none; }
  const set = wi.caseSet ?? WIND_DEFAULTS.caseSet;
  const generated = windLoadCases({ model, roof: roof.members, axes, set, directions: dirs, tributaryWidth: input.tributaryWidth, speed: round(speed.v, 1) });
  unsupportedKeys.push(...generated.notes.filter((n) => n.key !== 'loadPlan.note.windCases34NeedBothAxes'));
  if (generated.notes.some((n) => n.key === 'loadPlan.note.windCases34NeedBothAxes')) unsupportedKeys.push(msg('loads.bd.wind.cases34NeedBothAxes'));
  refs.push(REF.cases);
  derivation.push(msg('loads.bd.wind.derivation.cases', { set, count: generated.cases.length }));
  unsupportedKeys.push(msg('loads.bd.wind.note.rigid'));
  const inRegion = (id: number) => { const e = input.model.elements.get(id); return !region || (!!e && region.has(e.nodeI) && region.has(e.nodeJ)); };
  for (const c of generated.cases) {
    const index = cases.length;
    cases.push({ existingId: null, type: 'W', nameKey: c.nameKey, nameParams: c.nameParams });
    for (const n of c.nodal) nodal.push({ nodeId: n.nodeId, caseType: 'W', caseIndex: index, fx: n.fx, fy: n.fy, fz: 0, mz: n.mz });
    for (const d of c.distributed) if (d.facet === -1 || inRegion(d.elementId)) distributed.push({ ...d, elementId: d.elementId, caseType: 'W', caseIndex: index, q: d.q });
  }
  return { windQh: derived(qh, [REF.qz], 'N/m²') };
}
