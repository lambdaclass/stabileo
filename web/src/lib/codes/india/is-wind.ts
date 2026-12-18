import { fromProject, type ProvenancedValue } from '../regulation';
import { msg, round } from '../message';
import { type LevelMass, type LoadPlanInput, type PlanSink } from '../../engine/loads/load-plan';
import { levelLoads, type WindDirection } from '../../engine/loads/wind-cases';
import { invalidField } from '../families/code-input-guard';
import { BASIC_SPEEDS, CYCLONIC, IN_ADAPTER, STRUCTURE_CLASSES, TERRAINS, WIND_DEFAULTS, codeInput, type BasicSpeed, type Cyclonic, type IsWindInput, type StructureClass, type Terrain } from './inputs';
import { IS_875_3 } from './refs';
import cities from './is-wind-cities.json';

/** Annex A as Amendment No. 2 (2020) gives it: basic wind speed at 10 m, m/s. */
export const CITY_SPEED: Readonly<Record<string, BasicSpeed>> = cities as Record<string, BasicSpeed>;
export const CITIES: readonly string[] = Object.keys(CITY_SPEED);
export const cityOf = (name: string | undefined): BasicSpeed | undefined => (name !== undefined && Object.hasOwn(CITY_SPEED, name) ? CITY_SPEED[name] : undefined);

/** Table 1, k1 by class of structure and basic wind speed zone. */
export const K1: Readonly<Record<StructureClass, readonly number[]>> = {
  general: [1, 1, 1, 1, 1, 1],
  temporary: [0.82, 0.76, 0.73, 0.71, 0.7, 0.67],
  lowHazard: [0.94, 0.92, 0.91, 0.9, 0.9, 0.89],
  important: [1.05, 1.06, 1.07, 1.07, 1.08, 1.08],
};
export const k1 = (cls: StructureClass, vb: BasicSpeed): number => K1[cls][BASIC_SPEEDS.indexOf(vb)]!;

const HEIGHTS = [10, 15, 20, 30, 50, 100, 150, 200, 250, 300, 350, 400, 450, 500];
/** Table 2, k2 by height and terrain category. */
export const K2: Readonly<Record<Terrain, readonly number[]>> = {
  1: [1.05, 1.09, 1.12, 1.15, 1.2, 1.26, 1.3, 1.32, 1.34, 1.35, 1.35, 1.35, 1.35, 1.35],
  2: [1, 1.05, 1.07, 1.12, 1.17, 1.24, 1.28, 1.3, 1.32, 1.34, 1.35, 1.35, 1.35, 1.35],
  3: [0.91, 0.97, 1.01, 1.06, 1.12, 1.2, 1.24, 1.27, 1.29, 1.31, 1.32, 1.34, 1.35, 1.35],
  4: [0.8, 0.8, 0.8, 0.97, 1.1, 1.2, 1.24, 1.27, 1.28, 1.3, 1.31, 1.32, 1.33, 1.34],
};

/** Table 2 with its note's linear interpolation; constant below 10 m (6.3, note). */
export function k2(terrain: Terrain, z: number): number {
  const row = K2[terrain];
  if (z <= HEIGHTS[0]!) return row[0]!;
  if (z >= HEIGHTS[HEIGHTS.length - 1]!) return row[row.length - 1]!;
  const j = HEIGHTS.findIndex((h) => z <= h);
  const t = (z - HEIGHTS[j - 1]!) / (HEIGHTS[j]! - HEIGHTS[j - 1]!);
  return row[j - 1]! + t * (row[j]! - row[j - 1]!);
}

/** 6.3.4: k4 within the cyclonic belt; 7.2.1: Kd = 1.0 there, 0.90 for buildings elsewhere. */
export const K4: Readonly<Record<Cyclonic, number>> = { none: 1, other: 1, industrial: 1.15, postCyclone: 1.3 };
export const kd = (c: Cyclonic): number => (c === 'none' ? 0.9 : 1);

/** Table 4 and its amended note: 1.0 up to 10 m², 0.9 at 25, 0.8 from 100, linearly between. */
export function ka(area: number): number {
  if (area <= 10) return 1;
  if (area <= 25) return 1 - (0.1 * (area - 10)) / 15;
  if (area < 100) return 0.9 - (0.1 * (area - 25)) / 75;
  return 0.8;
}

export const MIN_SHARE = 0.7;

export interface WindFactors { vb: number; k1: number; terrain: Terrain; k3: number; k4: number; kd: number; ka: number; kc: number }

/** 7.2: pz = 0.6 Vz² with Vz = Vb k1 k2 k3 k4; pd = Kd Ka Kc pz, not below 0.70 pz. In kN/m². */
export function pz(f: WindFactors, z: number): number {
  const vz = f.vb * f.k1 * k2(f.terrain, z) * f.k3 * f.k4;
  return (0.6 * vz * vz) / 1000;
}
export const pd = (f: WindFactors, z: number): number => Math.max(f.kd * f.ka * f.kc, MIN_SHARE) * pz(f, z);

export type Face = 'long' | 'short';
/**
 * Table 5, as Amendment No. 1 bounds its rows: windward and leeward Cpe for the wind on the long face
 * (θ = 0°, faces A and B) or on the short one (θ = 90°, faces C and D). h/w up to 5 only: above it 9.1 asks for the dynamic analysis.
 */
export function cpe(hOverW: number, lOverW: number, face: Face): { windward: number; leeward: number } | null {
  if (!(lOverW < 4) || !(hOverW < 6)) return null;
  const squat = lOverW <= 1.5;
  if (hOverW <= 0.5) return face === 'long' ? { windward: 0.7, leeward: squat ? -0.2 : -0.25 } : { windward: 0.7, leeward: squat ? -0.2 : -0.1 };
  if (hOverW <= 1.5) return face === 'long' ? { windward: 0.7, leeward: squat ? -0.25 : -0.3 } : { windward: 0.7, leeward: squat ? -0.25 : -0.1 };
  return face === 'long' ? { windward: squat ? 0.8 : 0.7, leeward: squat ? -0.25 : -0.4 } : { windward: 0.8, leeward: squat ? -0.25 : -0.1 };
}

export const SLENDER = 5;

export interface IsWindStorey { elevation: number; nodeIds: number[]; z0: number; z1: number; force: number }

export function storeyWind(
  levels: ReadonlyArray<{ elevation: number; nodeIds: number[] }>, base: number, across: number, net: number, f: WindFactors,
): IsWindStorey[] {
  const elevated = levels.filter((l) => l.elevation > base + 1e-6);
  const foot = levels.find((l) => Math.abs(l.elevation - base) <= 1e-6);
  const loaded = foot && elevated.length ? [foot, ...elevated] : elevated;
  return loaded.map((lv, i) => {
    const below = i === 0 ? base : loaded[i - 1]!.elevation;
    const above = i === loaded.length - 1 ? lv.elevation : loaded[i + 1]!.elevation;
    const z0 = i === 0 ? 0 : (below + lv.elevation) / 2 - base, z1 = (lv.elevation + above) / 2 - base;
    const n = 24;
    let p = 0;
    for (let k = 0; k < n; k++) p += pd(f, z0 + ((k + 0.5) * (z1 - z0)) / n);
    return { elevation: lv.elevation, nodeIds: lv.nodeIds, z0, z1, force: (net * p * across * (z1 - z0)) / n };
  });
}

export function planIsWind(input: LoadPlanInput, levels: LevelMass[], sink: PlanSink): { windQh: ProvenancedValue<number> | undefined } {
  if (!input.wind?.enabled) return { windQh: undefined };
  const wi = codeInput<IsWindInput>(input, IN_ADAPTER.wind);
  const invalid = invalidField(wi, { zone: [...BASIC_SPEEDS], terrain: [...TERRAINS], structureClass: [...STRUCTURE_CLASSES], cyclonic: [...CYCLONIC] });
  if (invalid) { sink.blockedKeys.push(invalid); return { windQh: undefined }; }
  if (wi.city !== undefined && cityOf(wi.city) === undefined) { sink.blockedKeys.push(msg('loads.is.wind.blocked.city', { city: wi.city })); return { windQh: undefined }; }
  const vb = cityOf(wi.city) ?? wi.zone;
  if (vb === undefined) { sink.blockedKeys.push(msg('loads.is.wind.blocked.speed')); return { windQh: undefined }; }
  if (wi.k3 !== undefined && !(wi.k3 >= 1 && wi.k3 <= 1.36)) { sink.blockedKeys.push(msg('loads.is.wind.blocked.k3')); return { windQh: undefined }; }
  if (wi.tributaryAreaM2 !== undefined && !(wi.tributaryAreaM2 > 0)) { sink.blockedKeys.push(msg('loads.is.wind.blocked.area')); return { windQh: undefined }; }
  const region = input.wind.region ? new Set(input.wind.region) : null;
  const lv = region ? levels.map((l) => ({ ...l, nodeIds: l.nodeIds.filter((id) => region.has(id)) })).filter((l) => l.nodeIds.length > 0) : levels;
  const nodes = [...input.model.nodes.values()].filter((n) => !region || region.has(n.id));
  if (!nodes.length || !lv.length) { sink.unsupportedKeys.push(msg('loadPlan.note.windEmptyRegion')); return { windQh: undefined }; }
  const axes = wi.directions ?? { x: true, y: true };
  const dirs: WindDirection[] = [...(axes.x ? (['+x', '-x'] as const) : []), ...(axes.y ? (['+y', '-y'] as const) : [])];
  if (!dirs.length) { sink.blockedKeys.push(msg('loads.tr.noDirection')); return { windQh: undefined }; }
  const base = Math.min(...levels.map((l) => l.elevation));
  if (!lv.some((l) => l.elevation > base + 1e-6)) { sink.unsupportedKeys.push(msg('loads.is.wind.note.noStorey')); return { windQh: undefined }; }

  const terrain = wi.terrain ?? WIND_DEFAULTS.terrain, cls = wi.structureClass ?? WIND_DEFAULTS.structureClass, cyclonic = wi.cyclonic ?? WIND_DEFAULTS.cyclonic;
  const f: WindFactors = {
    vb, k1: k1(cls, vb), terrain, k3: wi.k3 ?? WIND_DEFAULTS.k3, k4: K4[cyclonic], kd: kd(cyclonic),
    ka: wi.tributaryAreaM2 !== undefined ? ka(wi.tributaryAreaM2) : 1, kc: 1,
  };
  const h = Math.max(...lv.map((l) => l.elevation)) - base;
  const xs = nodes.map((n) => n.x), ys = nodes.map((n) => n.y);
  const bx = Math.max(...xs) - Math.min(...xs), by = Math.max(...ys) - Math.min(...ys);
  const real = [bx, by].filter((d) => d > 1e-9);
  const least = real.length ? Math.min(...real) : 0;
  if (least > 0 && h / least > SLENDER + 1e-9) {
    sink.blockedKeys.push(msg('loads.is.wind.blocked.slender', { h: round(h, 2), d: round(least, 2), ratio: round(h / least, 2) }));
    return { windQh: undefined };
  }
  const storeys = lv.filter((l) => l.elevation > base + 1e-6).length;
  if (0.1 * storeys > 1 + 1e-9) {
    sink.blockedKeys.push(msg('loads.is.wind.blocked.flexible', { n: storeys, t: round(0.1 * storeys, 2) }));
    return { windQh: undefined };
  }

  const faces = [];
  for (const axis of ['x', 'y'] as const) {
    const senses = dirs.filter((d) => d.endsWith(axis));
    if (!senses.length) continue;
    const span = axis === 'x' ? by : bx, along = axis === 'x' ? bx : by;
    const across = span > 1e-9 ? span : input.tributaryWidth;
    const plan = [span, along].filter((d) => d > 1e-9);
    const l = plan.length ? Math.max(...plan) : 0, w = plan.length ? Math.min(...plan) : 0;
    const face: Face = span >= along ? 'long' : 'short';
    const c = w > 1e-9 ? cpe(h / w, l / w, face) : null;
    if (!c) { sink.blockedKeys.push(msg('loads.is.wind.blocked.plan', { ratio: round(w > 1e-9 ? l / w : 0, 2) })); return { windQh: undefined }; }
    faces.push({ axis, senses, across, l, w, face, c });
  }

  sink.refs.push(
    IS_875_3('6.2', 'basic wind speed'), IS_875_3('Table 1', 'risk coefficient k1'), IS_875_3('Table 2', 'terrain and height factor k2'),
    IS_875_3('6.3.3', 'topography factor k3'), IS_875_3('6.3.4', 'importance factor for the cyclonic region k4'), IS_875_3('7.2', 'design wind pressure'),
    IS_875_3('7.2.1', 'directionality factor Kd'), IS_875_3('Table 4', 'area averaging factor Ka'), IS_875_3('Table 5', 'external pressure coefficients of walls'),
    IS_875_3('9.1', 'dynamic effects'),
  );
  if (cityOf(wi.city) !== undefined) sink.derivation.push(msg('loads.is.wind.derivation.city', { city: wi.city!, vb }));
  else sink.derivation.push(msg('loads.is.wind.derivation.zone', { vb }));
  sink.derivation.push(msg('loads.is.wind.derivation.factors', {
    k1: f.k1, cls: msg(`loads.is.wind.class.${cls}`), terrain, k3: f.k3, k4: f.k4, kd: f.kd, ka: round(f.ka, 3), kc: f.kc,
    pz: round(pz(f, h), 3), pd: round(pd(f, h), 3), h: round(h, 2),
  }));
  if (wi.terrain === undefined) sink.assumptions.push(msg('loads.is.wind.assumption.terrain', { terrain }));
  if (wi.tributaryAreaM2 === undefined) sink.assumptions.push(msg('loads.is.wind.assumption.ka'));
  if (f.kd * f.ka * f.kc < MIN_SHARE) sink.derivation.push(msg('loads.is.wind.derivation.floor', { share: MIN_SHARE }));
  for (const { axis, senses, across, l, w, face, c } of faces) {
    sink.derivation.push(msg('loads.is.wind.derivation.cp', {
      dir: axis.toUpperCase(), hw: round(h / w, 2), lw: round(l / w, 2), face: msg(`loads.is.wind.face.${face}`), windward: c.windward, leeward: c.leeward,
    }));
    const storeyForces = storeyWind(lv, base, across, c.windward - c.leeward, f);
    for (const s of storeyForces) {
      sink.derivation.push(msg('loads.is.wind.derivation.level', { dir: axis.toUpperCase(), level: round(s.elevation, 2), z0: round(s.z0, 2), z1: round(s.z1, 2), force: round(s.force, 2) }));
    }
    for (const d of senses) {
      const sign = d.startsWith('-') ? -1 : 1;
      const index = sink.cases.length;
      sink.cases.push({ existingId: null, type: 'W', nameKey: 'loads.is.wind.case', nameParams: { dir: `${sign > 0 ? '+' : '−'}${axis.toUpperCase()}` } });
      for (const s of storeyForces) {
        for (const n of levelLoads(input.model.nodes, s.nodeIds, axis === 'x' ? sign * s.force : 0, axis === 'y' ? sign * s.force : 0, 0)) {
          sink.nodal.push({ nodeId: n.nodeId, caseType: 'W', caseIndex: index, fx: n.fx, fy: n.fy, fz: 0 });
        }
      }
    }
  }
  if (input.wind.structure && input.wind.structure.kind !== 'building') sink.unsupportedKeys.push(msg('loads.is.wind.note.notBuilding'));
  sink.unsupportedKeys.push(msg('loads.is.wind.note.roofAndCladding'));
  return { windQh: fromProject(pz(f, h) * 1000, 'N/m²') };
}
