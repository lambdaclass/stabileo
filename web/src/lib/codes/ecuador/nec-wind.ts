import { fromProject, type ProvenancedValue } from '../regulation';
import { msg, round } from '../message';
import { windDirectionsOf, type LevelMass, type LoadPlanInput, type PlanSink } from '../../engine/loads/load-plan';
import { levelLoads, type WindDirection } from '../../engine/loads/wind-cases';
import { EC_ADAPTER, WIND_DEFAULTS, codeInput, type NecWindInput, type WindExposure } from './inputs';
import { NEC_CG } from './refs';
import { invalidField } from '../families/code-input-guard';

export const MIN_SPEED = 21;
const HEIGHTS = [5, 10, 20, 40, 80, 150] as const;
/** Tabla 5, σ by height and exposure. */
export const SIGMA: Readonly<Record<WindExposure, readonly number[]>> = {
  A: [0.91, 1.0, 1.06, 1.14, 1.21, 1.28],
  B: [0.86, 0.9, 0.97, 1.03, 1.14, 1.22],
  C: [0.8, 0.8, 0.88, 0.96, 1.06, 1.15],
};

/** Tabla 5 between its rows, linearly (a reading of Stabileo's: the table prints six heights); below 5 m the 5 m row, above 150 m the 150 m row. */
export function sigma(exposure: WindExposure, z: number): number {
  const row = SIGMA[exposure];
  if (z <= HEIGHTS[0]) return row[0]!;
  const k = HEIGHTS.findIndex((h) => z <= h);
  if (k < 0) return row[row.length - 1]!;
  const t = (z - HEIGHTS[k - 1]!) / (HEIGHTS[k]! - HEIGHTS[k - 1]!);
  return row[k - 1]! + t * (row[k]! - row[k - 1]!);
}

/** §3.2.4 c: P = ½ ρ Vb² ce cf with Vb = V σ, here without cf, in kN/m². */
export function pressureKNm2(speed: number, exposure: WindExposure, z: number, density: number, ce: number): number {
  const vb = speed * sigma(exposure, z);
  return (0.5 * density * vb * vb * ce) / 1000;
}

function meanPressure(speed: number, exposure: WindExposure, z0: number, z1: number, density: number, ce: number): number {
  if (z1 <= z0) return pressureKNm2(speed, exposure, Math.max(z0, 0), density, ce);
  const n = 24;
  let s = 0;
  for (let i = 0; i < n; i++) s += pressureKNm2(speed, exposure, z0 + ((i + 0.5) * (z1 - z0)) / n, density, ce);
  return s / n;
}

export interface NecWindStorey { elevation: number; nodeIds: number[]; z0: number; z1: number; q: number; force: number }

export function storeyWind(
  levels: ReadonlyArray<{ elevation: number; nodeIds: number[] }>, base: number, cf: number, across: number,
  speed: number, exposure: WindExposure, density: number, ce: number,
): NecWindStorey[] {
  const elevated = levels.filter((l) => l.elevation > base + 1e-6);
  const foot = levels.find((l) => Math.abs(l.elevation - base) <= 1e-6);
  const loaded = foot && elevated.length ? [foot, ...elevated] : elevated;
  return loaded.map((lv, i) => {
    const below = i === 0 ? base : loaded[i - 1]!.elevation;
    const above = i === loaded.length - 1 ? lv.elevation : loaded[i + 1]!.elevation;
    const z0 = lv === foot ? 0 : (below + lv.elevation) / 2 - base, z1 = (lv.elevation + above) / 2 - base;
    const q = meanPressure(speed, exposure, z0, z1, density, ce);
    return { elevation: lv.elevation, nodeIds: lv.nodeIds, z0, z1, q, force: cf * q * across * (z1 - z0) };
  });
}

export function planNecWind(input: LoadPlanInput, levels: LevelMass[], sink: PlanSink): { windQh: ProvenancedValue<number> | undefined } {
  if (!input.wind?.enabled) return { windQh: undefined };
  const wi = codeInput<NecWindInput>(input, EC_ADAPTER.wind);
  const invalid = invalidField(wi, { exposure: ['A', 'B', 'C'] });
  if (invalid) { sink.blockedKeys.push(invalid); return { windQh: undefined }; }
  const region = input.wind.region ? new Set(input.wind.region) : null;
  const lv = region ? levels.map((l) => ({ ...l, nodeIds: l.nodeIds.filter((id) => region.has(id)) })).filter((l) => l.nodeIds.length > 0) : levels;
  const nodes = [...input.model.nodes.values()].filter((n) => !region || region.has(n.id));
  if (!nodes.length || !lv.length) { sink.unsupportedKeys.push(msg('loadPlan.note.windEmptyRegion')); return { windQh: undefined }; }
  const given = wi.speed ?? WIND_DEFAULTS.speed;
  if (!(given > 0)) { sink.blockedKeys.push(msg('loads.nec.wind.blocked.speed')); return { windQh: undefined }; }
  const speed = Math.max(given, MIN_SPEED);
  const exposure = wi.exposure ?? WIND_DEFAULTS.exposure;
  const density = wi.density ?? WIND_DEFAULTS.density;
  const ce = wi.ce ?? WIND_DEFAULTS.ce;
  const leeward = wi.leeward ?? WIND_DEFAULTS.leeward;
  const cf = WIND_DEFAULTS.windward + leeward;
  const base = Math.min(...levels.map((l) => l.elevation));
  const h = Math.max(...lv.map((l) => l.elevation)) - base;
  const xs = nodes.map((n) => n.x), ys = nodes.map((n) => n.y);
  const bx = Math.max(...xs) - Math.min(...xs), by = Math.max(...ys) - Math.min(...ys);
  sink.refs.push(NEC_CG('3.2.4 a', 'velocidad instantánea máxima del viento'), NEC_CG('Tabla 5', 'coeficiente de corrección σ'), NEC_CG('3.2.4 c', 'cálculo de la presión del viento'), NEC_CG('Tabla 6', 'factor de forma cf'));
  sink.derivation.push(msg(given < MIN_SPEED ? 'loads.nec.wind.derivation.speedRaised' : 'loads.nec.wind.derivation.speed', { given: round(given, 2), v: round(speed, 2), min: MIN_SPEED, exposure, density, ce }));
  sink.derivation.push(msg('loads.nec.wind.derivation.cf', { windward: WIND_DEFAULTS.windward, leeward: round(leeward, 2), cf: round(cf, 2) }));
  if (wi.ce === undefined) sink.assumptions.push(msg('loads.nec.wind.assumption.ce'));
  if (wi.leeward === undefined) sink.assumptions.push(msg('loads.nec.wind.assumption.leeward', { leeward: WIND_DEFAULTS.leeward }));
  sink.assumptions.push(msg('loads.nec.wind.assumption.sigma'));
  const dirs: WindDirection[] = wi.directions
    ? [...(wi.directions.x ? (['+x', '-x'] as const) : []), ...(wi.directions.y ? (['+y', '-y'] as const) : [])]
    : windDirectionsOf(input.wind);
  for (const axis of ['x', 'y'] as const) {
    const senses = dirs.filter((d) => d.endsWith(axis));
    if (!senses.length) continue;
    const span = axis === 'x' ? by : bx;
    const across = span > 1e-9 ? span : input.tributaryWidth;
    const storeys = storeyWind(lv, base, cf, across, speed, exposure, density, ce);
    for (const s of storeys) {
      sink.derivation.push(msg('loads.nec.wind.derivation.level', {
        dir: axis.toUpperCase(), level: round(s.elevation, 2), z0: round(s.z0, 2), z1: round(s.z1, 2), q: round(s.q, 3), force: round(s.force, 2),
      }));
    }
    for (const d of senses) {
      const sign = d.startsWith('-') ? -1 : 1;
      const index = sink.cases.length;
      sink.cases.push({ existingId: null, type: 'W', nameKey: 'loads.nec.wind.case', nameParams: { dir: `${sign > 0 ? '+' : '−'}${axis.toUpperCase()}` } });
      for (const s of storeys) {
        for (const n of levelLoads(input.model.nodes, s.nodeIds, axis === 'x' ? sign * s.force : 0, axis === 'y' ? sign * s.force : 0, 0)) {
          sink.nodal.push({ nodeId: n.nodeId, caseType: 'W', caseIndex: index, fx: n.fx, fy: n.fy, fz: 0 });
        }
      }
    }
  }
  if (input.wind.structure && input.wind.structure.kind !== 'building') sink.unsupportedKeys.push(msg('loads.nec.wind.note.notBuilding'));
  sink.unsupportedKeys.push(msg('loads.nec.wind.note.roofAndCladding'));
  return { windQh: fromProject(pressureKNm2(speed, exposure, h, density, ce) * 1000, 'N/m²') };
}
