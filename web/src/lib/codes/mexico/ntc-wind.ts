import { fromProject, type ProvenancedValue } from '../regulation';
import { msg, round, type EngineMessage } from '../message';
import { type LevelMass, type LoadPlanInput, type PlanSink } from '../../engine/loads/load-plan';
import { levelLoads, type WindDirection } from '../../engine/loads/wind-cases';
import { MX_ADAPTER, WIND_DEFAULTS, WIND_PLACES, codeInput, groupOf, type NtcWindInput, type Roughness, type Topography } from './inputs';
import { COUNTRY_SPEED_REFS, countryDerivation, countryWind, leewardWallCp, type CountryWind } from './country-wind';
import { NTC_VIENTO } from './refs';
import { RETURN_PERIOD, coloniaVr } from './ntc-colonias';
import { invalidField } from '../families/code-input-guard';

/** Tabla 3.1.3.2.1: c, α and δ (m) by roughness. */
export const ROUGHNESS: Readonly<Record<Roughness, { c: number; alpha: number; delta: number }>> = {
  R1: { c: 1.142, alpha: 0.061, delta: 280 },
  R2: { c: 1.0, alpha: 0.095, delta: 350 },
  R3: { c: 0.832, alpha: 0.14, delta: 410 },
  R4: { c: 0.668, alpha: 0.192, delta: 470 },
};
/** Tabla 3.1.4.1.1. */
export const TOPOGRAPHY: Readonly<Record<Topography, number>> = { T1: 0.8, T2: 0.9, T3: 1.0, T4: 1.1, T5a: 1.2, T5b: 1.5 };
/** Tabla 5.2.1.1.1, closed buildings: windward wall at its height, leeward wall at the building's height. */
export const CP_WINDWARD = 0.8;
export const CP_LEEWARD = -0.4;
/** §5.1.2: ½ ρ with ρ = 1.03 kg/m³, the air of Mexico City. */
export const HALF_RHO = 0.52;

/** §3.1.3.1: Frz = c up to 10 m, c (z/10)^α up to δ, c (δ/10)^α above. */
export function frz(roughness: Roughness, z: number): number {
  const { c, alpha, delta } = ROUGHNESS[roughness];
  return z <= 10 ? c : c * (Math.min(z, delta) / 10) ** alpha;
}

/** qz = 0.52 VD², VD = FT Frz VR, in kN/m². */
export function basePressure(vr: number, roughness: Roughness, topography: Topography, z: number): number {
  const vd = TOPOGRAPHY[topography] * frz(roughness, z) * vr;
  return (HALF_RHO * vd * vd) / 1000;
}

export interface NtcWindStorey { elevation: number; nodeIds: number[]; z0: number; z1: number; force: number }

export function storeyWind(levels: ReadonlyArray<{ elevation: number; nodeIds: number[] }>, base: number, across: number, h: number,
  q: (z: number) => number, leewardCp: number): NtcWindStorey[] {
  const elevated = levels.filter((l) => l.elevation > base + 1e-6);
  const foot = levels.find((l) => Math.abs(l.elevation - base) <= 1e-6);
  const loaded = foot && elevated.length ? [foot, ...elevated] : elevated;
  const leeward = -leewardCp * q(h);
  return loaded.map((lv, i) => {
    const below = i === 0 ? base : loaded[i - 1]!.elevation;
    const above = i === loaded.length - 1 ? lv.elevation : loaded[i + 1]!.elevation;
    const z0 = lv === foot ? 0 : (below + lv.elevation) / 2 - base, z1 = (lv.elevation + above) / 2 - base;
    const n = 24;
    let windward = 0;
    for (let k = 0; k < n; k++) windward += CP_WINDWARD * q(z0 + ((k + 0.5) * (z1 - z0)) / n);
    windward /= n;
    return { elevation: lv.elevation, nodeIds: lv.nodeIds, z0, z1, force: (windward + leeward) * across * (z1 - z0) };
  });
}

interface CityWind { vr: number; period: number; roughness: Roughness; topography: Topography; q: (z: number) => number }

function cityWind(input: LoadPlanInput, wi: NtcWindInput): CityWind | { blocked: EngineMessage } {
  const group = groupOf(input), fromColonia = wi.colonia ? coloniaVr(wi.colonia, group) : undefined;
  if (wi.colonia && fromColonia === undefined) return { blocked: msg('loadPlan.blocked.invalidCodeInput', { field: 'colonia', value: `${wi.colonia.alcaldia} / ${wi.colonia.name}` }) };
  const vr = fromColonia ?? wi.vr;
  if (!(vr !== undefined && vr > 0)) return { blocked: msg('loads.ntc.wind.blocked.vr') };
  const roughness = wi.roughness ?? WIND_DEFAULTS.roughness, topography = wi.topography ?? WIND_DEFAULTS.topography;
  return { vr, period: RETURN_PERIOD[group], roughness, topography, q: (z) => basePressure(vr, roughness, topography, z) };
}

export function planNtcWind(input: LoadPlanInput, levels: LevelMass[], sink: PlanSink): { windQh: ProvenancedValue<number> | undefined } {
  if (!input.wind?.enabled) return { windQh: undefined };
  const wi = codeInput<NtcWindInput>(input, MX_ADAPTER.wind);
  const invalid = invalidField(wi, { place: WIND_PLACES, roughness: Object.keys(ROUGHNESS), topography: Object.keys(TOPOGRAPHY) });
  if (invalid) { sink.blockedKeys.push(invalid); return { windQh: undefined }; }
  const region = input.wind.region ? new Set(input.wind.region) : null;
  const lv = region ? levels.map((l) => ({ ...l, nodeIds: l.nodeIds.filter((id) => region.has(id)) })).filter((l) => l.nodeIds.length > 0) : levels;
  const nodes = [...input.model.nodes.values()].filter((n) => !region || region.has(n.id));
  if (!nodes.length || !lv.length) { sink.unsupportedKeys.push(msg('loadPlan.note.windEmptyRegion')); return { windQh: undefined }; }
  const country = wi.place === 'country';
  const site = country ? countryWind(wi) : cityWind(input, wi);
  if ('blocked' in site) { sink.blockedKeys.push(site.blocked); return { windQh: undefined }; }
  const base = Math.min(...levels.map((l) => l.elevation));
  const h = Math.max(...lv.map((l) => l.elevation)) - base;
  const xs = nodes.map((n) => n.x), ys = nodes.map((n) => n.y);
  const bx = Math.max(...xs) - Math.min(...xs), by = Math.max(...ys) - Math.min(...ys);
  const top = msg('loads.ntc.wind.derivation.top', { h: round(h, 2), q: round(site.q(h), 3) });
  if (country) {
    const said = countryDerivation(site as CountryWind, wi);
    sink.refs.push(...COUNTRY_SPEED_REFS);
    sink.derivation.push(...said.derivation, top);
    sink.assumptions.push(...said.assumptions);
  } else {
    const { vr, period, roughness, topography } = site as CityWind;
    sink.refs.push(NTC_VIENTO('3.1.1', 'velocidad de diseño VD'), NTC_VIENTO('Tabla 3.1.3.2.1', 'valores de c, α y δ'), NTC_VIENTO('Tabla 3.1.4.1.1', 'factor FT'),
      NTC_VIENTO('5.1.2', 'presiones exteriores'), NTC_VIENTO('Tabla 5.2.1.1.1', 'coeficientes de presión exterior'));
    if (wi.colonia) {
      sink.refs.push(NTC_VIENTO('Tabla A.1', 'VR por colonia'));
      sink.derivation.push(msg('loads.ntc.wind.derivation.colonia', { colonia: wi.colonia.name, alcaldia: wi.colonia.alcaldia, period, vr: round(vr, 2) }));
    }
    sink.derivation.push(msg('loads.ntc.wind.derivation.speed', { vr: round(vr, 2), period, roughness, topography, ft: TOPOGRAPHY[topography] }), top);
    if (wi.roughness === undefined) sink.assumptions.push(msg('loads.ntc.wind.assumption.roughness', { roughness }));
    if (wi.topography === undefined) sink.assumptions.push(msg('loads.ntc.wind.assumption.topography'));
  }
  sink.assumptions.push(msg('loads.ntc.wind.assumption.walls'));
  const axes = wi.directions ?? { x: true, y: true };
  const dirs: WindDirection[] = [...(axes.x ? (['+x', '-x'] as const) : []), ...(axes.y ? (['+y', '-y'] as const) : [])];
  for (const axis of ['x', 'y'] as const) {
    const senses = dirs.filter((d) => d.endsWith(axis));
    if (!senses.length) continue;
    const across = axis === 'x' ? by : bx, along = axis === 'x' ? bx : by;
    const storeys = storeyWind(lv, base, across, h, site.q, country ? leewardWallCp(along > 0 ? across / along : Infinity) : CP_LEEWARD);
    for (const s of storeys) {
      sink.derivation.push(msg('loads.ntc.wind.derivation.level', { dir: axis.toUpperCase(), level: round(s.elevation, 2), z0: round(s.z0, 2), z1: round(s.z1, 2), b: round(across, 2), force: round(s.force, 2) }));
    }
    for (const d of senses) {
      const sign = d.startsWith('-') ? -1 : 1;
      const index = sink.cases.length;
      sink.cases.push({ existingId: null, type: 'W', nameKey: country ? 'loads.ntc.wind.country.case' : 'loads.ntc.wind.case', nameParams: { dir: `${sign > 0 ? '+' : '−'}${axis.toUpperCase()}` } });
      for (const s of storeys) {
        for (const n of levelLoads(input.model.nodes, s.nodeIds, axis === 'x' ? sign * s.force : 0, axis === 'y' ? sign * s.force : 0, 0)) {
          sink.nodal.push({ nodeId: n.nodeId, caseType: 'W', caseIndex: index, fx: n.fx, fy: n.fy, fz: 0 });
        }
      }
    }
  }
  if (input.wind.structure && input.wind.structure.kind !== 'building') sink.unsupportedKeys.push(msg(country ? 'loads.ntc.wind.country.notBuilding' : 'loads.ntc.wind.note.notBuilding'));
  sink.unsupportedKeys.push(msg('loads.ntc.wind.note.notCovered'));
  return { windQh: fromProject(site.q(h) * 1000, 'N/m²') };
}
