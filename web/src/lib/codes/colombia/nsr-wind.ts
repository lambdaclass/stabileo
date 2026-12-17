import { fromProject, type ProvenancedValue } from '../regulation';
import { msg, round } from '../message';
import { windDirectionsOf, type LevelMass, type LoadPlanInput, type PlanSink } from '../../engine/loads/load-plan';
import { levelLoads, type WindDirection } from '../../engine/loads/wind-cases';
import { CO_ADAPTER, EXPOSURES, GROUPS, WIND_DEFAULTS, WIND_REGIONS, codeInput, groupOf, type Exposure, type NsrBasisInput, type NsrWindInput, type UseGroup, type WindRegion } from './inputs';
import { NSR_B } from './refs';
import { invalidField } from '../families/code-input-guard';

/** Figura B.6.4-1: basic wind speed by region, m/s; the zones the map leaves unstudied take 28 m/s. */
export const REGION_SPEED: Readonly<Record<WindRegion, number>> = { 1: 17, 2: 22, 3: 28, 4: 33, 5: 36 };
export const UNSTUDIED_SPEED = 28;
/** Tabla B.6.5-2. */
export const TERRAIN: Readonly<Record<Exposure, { alpha: number; zg: number }>> = {
  B: { alpha: 7.0, zg: 365.8 }, C: { alpha: 9.5, zg: 274.3 }, D: { alpha: 11.5, zg: 213.4 },
};
/** Tabla B.6.5-1, regions that hurricanes do not reach: Colombia's map tops out at 36 m/s. */
export const WIND_IMPORTANCE: Readonly<Record<UseGroup, number>> = { I: 0.87, II: 1.0, III: 1.15, IV: 1.15 };
export const KD = 0.85;
export const GUST = 0.85;
export const CP_WINDWARD = 0.8;
export const MIN_KNM2 = 0.4;
/**
 * Tabla B.6.5-3 starts at a 0–4.5 m row, and its values are the formula's with 4.5 m; Note 2 prints 4.0 m.
 * The table is followed.
 */
export const Z_FLOOR = 4.5;

/** Tabla B.6.5-3, Caso 2: Kz = 2.01 (z/zg)^(2/α), z not below 4.5 m. */
export function kz(exposure: Exposure, z: number): number {
  const { alpha, zg } = TERRAIN[exposure];
  return 2.01 * (Math.min(Math.max(z, Z_FLOOR), zg) / zg) ** (2 / alpha);
}

/** Ec. B.6.5-13: qz = 0.613 Kz Kzt Kd V² I, in kN/m². */
export function velocityPressure(speed: number, exposure: Exposure, z: number, kzt: number, importance: number): number {
  return (0.613 * kz(exposure, z) * kzt * KD * speed * speed * importance) / 1000;
}

/** Figura B.6.5-3, leeward wall: −0.5 up to L/B = 1, −0.3 at 2, −0.2 from 4, linearly between. */
export function leewardCp(lOverB: number): number {
  const r = Math.max(0, lOverB);
  if (r <= 1) return -0.5;
  if (r <= 2) return -0.5 + 0.2 * (r - 1);
  if (r <= 4) return -0.3 + 0.05 * (r - 2);
  return -0.2;
}

export interface NsrWindStorey { elevation: number; nodeIds: number[]; z0: number; z1: number; force: number; raised: boolean }

export function storeyWind(
  levels: ReadonlyArray<{ elevation: number; nodeIds: number[] }>, base: number, across: number, h: number, cpLee: number,
  speed: number, exposure: Exposure, kzt: number, importance: number,
): NsrWindStorey[] {
  const elevated = levels.filter((l) => l.elevation > base + 1e-6);
  const foot = levels.find((l) => Math.abs(l.elevation - base) <= 1e-6);
  const loaded = foot && elevated.length ? [foot, ...elevated] : elevated;
  const leeward = -cpLee * GUST * velocityPressure(speed, exposure, h, kzt, importance);
  return loaded.map((lv, i) => {
    const below = i === 0 ? base : loaded[i - 1]!.elevation;
    const above = i === loaded.length - 1 ? lv.elevation : loaded[i + 1]!.elevation;
    const z0 = i === 0 ? 0 : (below + lv.elevation) / 2 - base, z1 = (lv.elevation + above) / 2 - base;
    const n = 24;
    let windward = 0;
    for (let k = 0; k < n; k++) windward += CP_WINDWARD * GUST * velocityPressure(speed, exposure, z0 + ((k + 0.5) * (z1 - z0)) / n, kzt, importance);
    windward /= n;
    const area = across * (z1 - z0);
    const computed = (windward + leeward) * area, least = MIN_KNM2 * area;
    return { elevation: lv.elevation, nodeIds: lv.nodeIds, z0, z1, force: Math.max(computed, least), raised: least > computed + 1e-9 };
  });
}

export function planNsrWind(input: LoadPlanInput, levels: LevelMass[], sink: PlanSink): { windQh: ProvenancedValue<number> | undefined } {
  if (!input.wind?.enabled) return { windQh: undefined };
  const wi = codeInput<NsrWindInput>(input, CO_ADAPTER.wind);
  const invalid = invalidField(wi, { exposure: [...EXPOSURES], region: [...WIND_REGIONS] }) ?? invalidField(codeInput<NsrBasisInput>(input, CO_ADAPTER.basis), { group: [...GROUPS] });
  if (invalid) { sink.blockedKeys.push(invalid); return { windQh: undefined }; }
  const region = input.wind.region ? new Set(input.wind.region) : null;
  const lv = region ? levels.map((l) => ({ ...l, nodeIds: l.nodeIds.filter((id) => region.has(id)) })).filter((l) => l.nodeIds.length > 0) : levels;
  const nodes = [...input.model.nodes.values()].filter((n) => !region || region.has(n.id));
  if (!nodes.length || !lv.length) { sink.unsupportedKeys.push(msg('loadPlan.note.windEmptyRegion')); return { windQh: undefined }; }
  if (wi.speed !== undefined && !(wi.speed > 0)) { sink.blockedKeys.push(msg('loads.nsr.wind.blocked.speed')); return { windQh: undefined }; }
  if (wi.kzt !== undefined && !(wi.kzt >= 1)) { sink.blockedKeys.push(msg('loads.nsr.wind.blocked.kzt')); return { windQh: undefined }; }
  const speed = wi.speed ?? (wi.region ? REGION_SPEED[wi.region] : UNSTUDIED_SPEED);
  const exposure = wi.exposure ?? WIND_DEFAULTS.exposure;
  const kzt = wi.kzt ?? WIND_DEFAULTS.kzt;
  const group = groupOf(input);
  const importance = WIND_IMPORTANCE[group];
  const base = Math.min(...levels.map((l) => l.elevation));
  const h = Math.max(...lv.map((l) => l.elevation)) - base;
  const xs = nodes.map((n) => n.x), ys = nodes.map((n) => n.y);
  const bx = Math.max(...xs) - Math.min(...xs), by = Math.max(...ys) - Math.min(...ys);
  sink.refs.push(
    NSR_B('Figura B.6.4-1', 'velocidad del viento básico'), NSR_B('Tabla B.6.5-1', 'factor de importancia'), NSR_B('Tabla B.6.5-3', 'coeficiente de exposición Kz'),
    NSR_B('Tabla B.6.5-4', 'factor de direccionalidad Kd'), NSR_B('B.6.5.10', 'presión dinámica qz'), NSR_B('B.6.5.8.1', 'factor de ráfaga, estructuras rígidas'),
    NSR_B('Figura B.6.5-3', 'coeficientes de presión externa Cp'), NSR_B('B.6.1.3.1', 'carga de viento de diseño mínima'),
  );
  if (wi.speed !== undefined) sink.derivation.push(msg('loads.nsr.wind.derivation.speedGiven', { v: round(speed, 2) }));
  else if (wi.region) sink.derivation.push(msg('loads.nsr.wind.derivation.region', { region: wi.region, v: speed }));
  else sink.assumptions.push(msg('loads.nsr.wind.assumption.region', { v: UNSTUDIED_SPEED }));
  sink.derivation.push(msg('loads.nsr.wind.derivation.factors', { exposure, kzt, kd: KD, group, i: importance, g: GUST, qh: round(velocityPressure(speed, exposure, h, kzt, importance), 3), h: round(h, 2) }));
  if (wi.exposure === undefined) sink.assumptions.push(msg('loads.nsr.wind.assumption.exposure', { exposure }));
  const dirs: WindDirection[] = wi.directions
    ? [...(wi.directions.x ? (['+x', '-x'] as const) : []), ...(wi.directions.y ? (['+y', '-y'] as const) : [])]
    : windDirectionsOf(input.wind);
  if (!dirs.length) { sink.blockedKeys.push(msg('loads.tr.noDirection')); return { windQh: undefined }; }
  if (!lv.some((l) => l.elevation > base + 1e-6)) { sink.unsupportedKeys.push(msg('loads.nsr.wind.note.noStorey')); return { windQh: undefined }; }
  for (const axis of ['x', 'y'] as const) {
    const senses = dirs.filter((d) => d.endsWith(axis));
    if (!senses.length) continue;
    const span = axis === 'x' ? by : bx, along = axis === 'x' ? bx : by;
    const across = span > 1e-9 ? span : input.tributaryWidth;
    const cpLee = leewardCp(span > 0 ? along / span : 1);
    sink.derivation.push(msg('loads.nsr.wind.derivation.cp', { dir: axis.toUpperCase(), ratio: round(span > 0 ? along / span : 1, 2), windward: CP_WINDWARD, leeward: round(cpLee, 3) }));
    const storeys = storeyWind(lv, base, across, h, cpLee, speed, exposure, kzt, importance);
    for (const s of storeys) {
      sink.derivation.push(msg(s.raised ? 'loads.nsr.wind.derivation.levelMin' : 'loads.nsr.wind.derivation.level', {
        dir: axis.toUpperCase(), level: round(s.elevation, 2), z0: round(s.z0, 2), z1: round(s.z1, 2), force: round(s.force, 2), min: MIN_KNM2,
      }));
    }
    for (const d of senses) {
      const sign = d.startsWith('-') ? -1 : 1;
      const index = sink.cases.length;
      sink.cases.push({ existingId: null, type: 'W', nameKey: 'loads.nsr.wind.case', nameParams: { dir: `${sign > 0 ? '+' : '−'}${axis.toUpperCase()}` } });
      for (const s of storeys) {
        for (const n of levelLoads(input.model.nodes, s.nodeIds, axis === 'x' ? sign * s.force : 0, axis === 'y' ? sign * s.force : 0, 0)) {
          sink.nodal.push({ nodeId: n.nodeId, caseType: 'W', caseIndex: index, fx: n.fx, fy: n.fy, fz: 0 });
        }
      }
    }
  }
  if (input.wind.structure && input.wind.structure.kind !== 'building') sink.unsupportedKeys.push(msg('loads.nsr.wind.note.notBuilding'));
  sink.unsupportedKeys.push(msg('loads.nsr.wind.note.roofAndCladding'));
  return { windQh: fromProject(velocityPressure(speed, exposure, h, kzt, importance) * 1000, 'N/m²') };
}
