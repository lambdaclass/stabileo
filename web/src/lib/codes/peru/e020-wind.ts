import { fromProject, type ProvenancedValue } from '../regulation';
import { msg, round } from '../message';
import { windDirectionsOf, type LevelMass, type LoadPlanInput, type PlanSink } from '../../engine/loads/load-plan';
import { levelLoads, type WindDirection } from '../../engine/loads/wind-cases';
import { invalidField } from '../families/code-input-guard';
import { PE_ADAPTER, WIND_DEFAULTS, codeInput, type PeWindInput, type WindType } from './inputs';
import { E020 } from './refs';

export const MIN_SPEED_KMH = 75;
/** Table 4, vertical surfaces of buildings. */
export const C_WINDWARD = 0.8;
export const C_LEEWARD = -0.6;
/** 12.2: Type 2, slender and gust-sensitive, multiplies the exterior load by 1.2. */
export const GUST_TYPE2 = 1.2;
const KGF = 0.00980665;

/** 12.3: Vh = V (h/10)^0.22, V itself up to 10 m. In km/h. */
export const designSpeed = (v: number, h: number): number => (h <= 10 ? v : v * (h / 10) ** 0.22);

/** 12.4: Ph = 0.005 C Vh², kgf/m² with Vh in km/h; returned in kN/m². */
export const pressure = (c: number, vh: number): number => 0.005 * c * vh * vh * KGF;

export interface PeWindStorey { elevation: number; nodeIds: number[]; z0: number; z1: number; force: number }

export function storeyWind(levels: ReadonlyArray<{ elevation: number; nodeIds: number[] }>, base: number, across: number, v: number, factor: number): PeWindStorey[] {
  const elevated = levels.filter((l) => l.elevation > base + 1e-6);
  const foot = levels.find((l) => Math.abs(l.elevation - base) <= 1e-6);
  const loaded = foot && elevated.length ? [foot, ...elevated] : elevated;
  return loaded.map((lv, i) => {
    const below = i === 0 ? base : loaded[i - 1]!.elevation;
    const above = i === loaded.length - 1 ? lv.elevation : loaded[i + 1]!.elevation;
    const z0 = i === 0 ? 0 : (below + lv.elevation) / 2 - base, z1 = (lv.elevation + above) / 2 - base;
    const n = 24;
    let p = 0;
    for (let k = 0; k < n; k++) p += pressure(C_WINDWARD - C_LEEWARD, designSpeed(v, z0 + ((k + 0.5) * (z1 - z0)) / n));
    return { elevation: lv.elevation, nodeIds: lv.nodeIds, z0, z1, force: (factor * p * across * (z1 - z0)) / n };
  });
}

export function planPeWind(input: LoadPlanInput, levels: LevelMass[], sink: PlanSink): { windQh: ProvenancedValue<number> | undefined } {
  if (!input.wind?.enabled) return { windQh: undefined };
  const wi = codeInput<PeWindInput>(input, PE_ADAPTER.wind);
  const invalid = invalidField(wi, { type: [1, 2] });
  if (invalid) { sink.blockedKeys.push(invalid); return { windQh: undefined }; }
  if (wi.speedKmh === undefined) { sink.blockedKeys.push(msg('loads.pe.wind.blocked.speed', { min: MIN_SPEED_KMH })); return { windQh: undefined }; }
  if (!(wi.speedKmh > 0)) { sink.blockedKeys.push(msg('loads.pe.wind.blocked.positive')); return { windQh: undefined }; }
  const region = input.wind.region ? new Set(input.wind.region) : null;
  const lv = region ? levels.map((l) => ({ ...l, nodeIds: l.nodeIds.filter((id) => region.has(id)) })).filter((l) => l.nodeIds.length > 0) : levels;
  const nodes = [...input.model.nodes.values()].filter((n) => !region || region.has(n.id));
  if (!nodes.length || !lv.length) { sink.unsupportedKeys.push(msg('loadPlan.note.windEmptyRegion')); return { windQh: undefined }; }
  const dirs: WindDirection[] = wi.directions
    ? [...(wi.directions.x ? (['+x', '-x'] as const) : []), ...(wi.directions.y ? (['+y', '-y'] as const) : [])]
    : windDirectionsOf(input.wind);
  if (!dirs.length) { sink.blockedKeys.push(msg('loads.tr.noDirection')); return { windQh: undefined }; }
  const base = Math.min(...levels.map((l) => l.elevation));
  if (!lv.some((l) => l.elevation > base + 1e-6)) { sink.unsupportedKeys.push(msg('loads.pe.wind.note.noStorey')); return { windQh: undefined }; }
  const v = Math.max(wi.speedKmh, MIN_SPEED_KMH);
  const type: WindType = wi.type ?? WIND_DEFAULTS.type;
  const factor = type === 2 ? GUST_TYPE2 : 1;
  const h = Math.max(...lv.map((l) => l.elevation)) - base;
  const xs = nodes.map((n) => n.x), ys = nodes.map((n) => n.y);
  const bx = Math.max(...xs) - Math.min(...xs), by = Math.max(...ys) - Math.min(...ys);
  sink.refs.push(
    E020('12.2', 'clasificación de las edificaciones'), E020('12.3', 'velocidad de diseño'), E020('12.4', 'carga exterior de viento'),
    E020('Tabla 4', 'factores de forma'),
  );
  sink.derivation.push(msg(wi.speedKmh < MIN_SPEED_KMH ? 'loads.pe.wind.derivation.raised' : 'loads.pe.wind.derivation.speed', { v: round(wi.speedKmh, 1), min: MIN_SPEED_KMH }));
  sink.derivation.push(msg('loads.pe.wind.derivation.pressure', {
    vh: round(designSpeed(v, h), 1), h: round(h, 2), windward: C_WINDWARD, leeward: C_LEEWARD, p: round(pressure(C_WINDWARD - C_LEEWARD, designSpeed(v, h)), 3),
  }));
  if (type === 2) sink.derivation.push(msg('loads.pe.wind.derivation.type2', { f: GUST_TYPE2 }));
  if (wi.type === undefined) sink.assumptions.push(msg('loads.pe.wind.assumption.type'));
  for (const axis of ['x', 'y'] as const) {
    const senses = dirs.filter((d) => d.endsWith(axis));
    if (!senses.length) continue;
    const span = axis === 'x' ? by : bx;
    const across = span > 1e-9 ? span : input.tributaryWidth;
    const storeys = storeyWind(lv, base, across, v, factor);
    for (const s of storeys) {
      sink.derivation.push(msg('loads.pe.wind.derivation.level', { dir: axis.toUpperCase(), level: round(s.elevation, 2), z0: round(s.z0, 2), z1: round(s.z1, 2), force: round(s.force, 2) }));
    }
    for (const d of senses) {
      const sign = d.startsWith('-') ? -1 : 1;
      const index = sink.cases.length;
      sink.cases.push({ existingId: null, type: 'W', nameKey: 'loads.pe.wind.case', nameParams: { dir: `${sign > 0 ? '+' : '−'}${axis.toUpperCase()}` } });
      for (const s of storeys) {
        for (const n of levelLoads(input.model.nodes, s.nodeIds, axis === 'x' ? sign * s.force : 0, axis === 'y' ? sign * s.force : 0, 0)) {
          sink.nodal.push({ nodeId: n.nodeId, caseType: 'W', caseIndex: index, fx: n.fx, fy: n.fy, fz: 0 });
        }
      }
    }
  }
  if (input.wind.structure && input.wind.structure.kind !== 'building') sink.unsupportedKeys.push(msg('loads.pe.wind.note.notBuilding'));
  sink.unsupportedKeys.push(msg('loads.pe.wind.note.roofAndCladding'));
  return { windQh: fromProject(pressure(1, designSpeed(v, h)) * 1000, 'N/m²') };
}
