import { fromProject, type ProvenancedValue } from '../regulation';
import { msg, round } from '../message';
import { type LevelMass, type LoadPlanInput, type PlanSink } from '../../engine/loads/load-plan';
import { levelLoads, type WindDirection } from '../../engine/loads/wind-cases';
import { BR_ADAPTER, WIND_DEFAULTS, WIND_ECCENTRICITY, WIND_STRUCTURES, codeInput, type NbrWindInput, type StatisticalGroup, type Terrain, type WindStructure } from './inputs';
import { dragCoefficient } from './nbr-drag';
import { NBR_6123 } from './refs';
import { invalidField } from '../families/code-input-guard';

export type BuildingClass = 'A' | 'B' | 'C';
const CLASSES: readonly BuildingClass[] = ['A', 'B', 'C'];

/** Tabela 1 of NBR 6123:2023 (Tabela 4 of the CBCA manual): zg, bm and p by category and class; Fr by class. */
export const TERRAIN: Readonly<Record<Terrain, { zg: number; bm: readonly number[]; p: readonly number[] }>> = {
  I: { zg: 250, bm: [1.10, 1.11, 1.12], p: [0.06, 0.065, 0.07] },
  II: { zg: 300, bm: [1.00, 1.00, 1.00], p: [0.085, 0.09, 0.10] },
  III: { zg: 350, bm: [0.94, 0.94, 0.93], p: [0.10, 0.105, 0.115] },
  IV: { zg: 420, bm: [0.86, 0.85, 0.84], p: [0.12, 0.125, 0.135] },
  V: { zg: 500, bm: [0.74, 0.73, 0.71], p: [0.15, 0.16, 0.175] },
};
export const GUST: Readonly<Record<BuildingClass, number>> = { A: 1.0, B: 0.98, C: 0.95 };
/** Tabela 4 of NBR 6123:2023: S3 by group. */
export const S3: Readonly<Record<StatisticalGroup, number>> = { 1: 1.11, 2: 1.06, 3: 1.0, 4: 0.95, 5: 0.83 };

/** Classes by the largest dimension of the face the wind meets: A up to 20 m, B up to 50 m, C beyond. */
export const classOf = (lt: number): BuildingClass => (lt <= 20 ? 'A' : lt <= 50 ? 'B' : 'C');

/** S2 = bm Fr (z/10)^p up to zg; constant below 10 m in category V and, a reading of Stabileo's after the code's tables, below 5 m in the others. */
export function s2(category: Terrain, cls: BuildingClass, z: number): number {
  const t = TERRAIN[category], k = CLASSES.indexOf(cls);
  const zz = Math.min(Math.max(z, category === 'V' ? 10 : 5), t.zg);
  return t.bm[k]! * GUST[cls] * (zz / 10) ** t.p[k]!;
}

/** q = 0.613 Vk², in kN/m². */
export const dynamicPressure = (vk: number): number => (0.613 * vk * vk) / 1000;

/**
 * Tabela 6 of NBR 6123:2023 (Tabela 12 of the CBCA manual), external shape coefficients of the walls
 * of a rectangular building: windward and leeward, by h/b and a/b, with the wind on the short face
 * (α = 0°, faces C and D) or on the long one (α = 90°, faces A and B).
 */
const WALLS = [
  { hb: 0.5, windward: 0.7, d: [-0.4, -0.3], b: [-0.4, -0.5] },
  { hb: 1.5, windward: 0.7, d: [-0.5, -0.3], b: [-0.5, -0.6] },
  { hb: 6, windward: 0.8, d: [-0.6, -0.3], b: [-0.6, -0.6] },
] as const;

export function wallCoefficients(h: number, across: number, along: number): { windward: number; leeward: number; outside: boolean } {
  const a = Math.max(across, along), b = Math.min(across, along);
  const hb = b > 0 ? h / b : Infinity, ab = b > 0 ? a / b : 1;
  const row = WALLS.find((r) => hb <= r.hb + 1e-9) ?? WALLS[WALLS.length - 1]!;
  const pair = across >= along - 1e-9 ? row.b : row.d;
  const t = Math.min(1, Math.max(0, (ab - 1.5) / 0.5));
  return { windward: row.windward, leeward: pair[0] + t * (pair[1] - pair[0]), outside: hb > 6 + 1e-9 || ab > 4 + 1e-9 };
}

export interface NbrWindStorey { elevation: number; nodeIds: number[]; z0: number; z1: number; q: number; force: number }

function meanPressure(vs: number, category: Terrain, cls: BuildingClass, z0: number, z1: number): number {
  const at = (z: number) => dynamicPressure(vs * s2(category, cls, z));
  if (z1 <= z0) return at(Math.max(z0, 0));
  const n = 24;
  let s = 0;
  for (let i = 0; i < n; i++) s += at(z0 + ((i + 0.5) * (z1 - z0)) / n);
  return s / n;
}

export function storeyWind(
  levels: ReadonlyArray<{ elevation: number; nodeIds: number[] }>, base: number, cf: number, across: number,
  vs: number, category: Terrain, cls: BuildingClass,
): NbrWindStorey[] {
  const elevated = levels.filter((l) => l.elevation > base + 1e-6);
  const foot = levels.find((l) => Math.abs(l.elevation - base) <= 1e-6);
  const loaded = foot && elevated.length ? [foot, ...elevated] : elevated;
  return loaded.map((lv, i) => {
    const below = i === 0 ? base : loaded[i - 1]!.elevation;
    const above = i === loaded.length - 1 ? lv.elevation : loaded[i + 1]!.elevation;
    const z0 = lv === foot ? 0 : (below + lv.elevation) / 2 - base, z1 = (lv.elevation + above) / 2 - base;
    const q = meanPressure(vs, category, cls, z0, z1);
    return { elevation: lv.elevation, nodeIds: lv.nodeIds, z0, z1, q, force: cf * q * across * (z1 - z0) };
  });
}

/** Tabela 31: the fundamental period T1 = 1/f1 of a building, h in metres. */
export function fundamentalPeriod(structure: WindStructure, h: number): number {
  return structure === 'concreteFrame' ? 0.05 + 0.015 * h : structure === 'concreteWalls' ? 0.05 + 0.012 * h : Math.max(0, 0.29 * Math.sqrt(h) - 0.4);
}

/** 6.1.5: beyond four times the height or the width, the wind also drags along the faces it runs by. */
export const FRICTION_DEPTH = 4;

export function planNbrWind(input: LoadPlanInput, levels: LevelMass[], sink: PlanSink): { windQh: ProvenancedValue<number> | undefined } {
  if (!input.wind?.enabled) return { windQh: undefined };
  const wi = codeInput<NbrWindInput>(input, BR_ADAPTER.wind);
  const invalid = invalidField(wi, { category: Object.keys(TERRAIN), group: [1, 2, 3, 4, 5], structure: WIND_STRUCTURES, torsion: Object.keys(WIND_ECCENTRICITY) });
  if (invalid) { sink.blockedKeys.push(invalid); return { windQh: undefined }; }
  const region = input.wind.region ? new Set(input.wind.region) : null;
  const lv = region ? levels.map((l) => ({ ...l, nodeIds: l.nodeIds.filter((id) => region.has(id)) })).filter((l) => l.nodeIds.length > 0) : levels;
  const nodes = [...input.model.nodes.values()].filter((n) => !region || region.has(n.id));
  if (!nodes.length || !lv.length) { sink.unsupportedKeys.push(msg('loadPlan.note.windEmptyRegion')); return { windQh: undefined }; }
  const v0 = wi.v0 ?? WIND_DEFAULTS.v0;
  if (!(v0 > 0)) { sink.blockedKeys.push(msg('loads.nbr.wind.blocked.v0')); return { windQh: undefined }; }
  const s1 = wi.s1 ?? WIND_DEFAULTS.s1;
  if (!(s1 > 0)) { sink.blockedKeys.push(msg('loads.nbr.wind.blocked.s1')); return { windQh: undefined }; }
  const category = wi.category ?? WIND_DEFAULTS.category;
  const group = wi.group ?? WIND_DEFAULTS.group;
  const s3 = S3[group];
  const vs = v0 * s1 * s3;
  const base = Math.min(...levels.map((l) => l.elevation));
  const h = Math.max(...lv.map((l) => l.elevation)) - base;
  const xs = nodes.map((n) => n.x), ys = nodes.map((n) => n.y);
  const bx = Math.max(...xs) - Math.min(...xs), by = Math.max(...ys) - Math.min(...ys);
  const structure = wi.structure ?? WIND_DEFAULTS.structure;
  const t1 = fundamentalPeriod(structure, h);
  if (t1 > 1 + 1e-9) {
    sink.refs.push(NBR_6123('9.1', 'resposta dinâmica'), NBR_6123('Tabela 31', 'parâmetros para a determinação de efeitos dinâmicos'));
    sink.blockedKeys.push(msg('loads.nbr.wind.blocked.dynamic', { structure: msg(`loads.nbr.wind.structure.${structure}`), h: round(h, 2), t: round(t1, 2) }));
    return { windQh: undefined };
  }
  sink.refs.push(NBR_6123('5.3', 'fator S2'), NBR_6123('Tabela 1', 'parâmetros meteorológicos'), NBR_6123('Tabela 4', 'fator estatístico S3'), NBR_6123('Tabela 6', 'coeficientes de forma de paredes'));
  sink.derivation.push(msg('loads.nbr.wind.derivation.speed', { v0: round(v0, 2), s1: round(s1, 3), group, s3, category }));
  if (wi.v0 === undefined) sink.assumptions.push(msg('loads.nbr.wind.assumption.v0', { v0 }));
  if (wi.category === undefined) sink.assumptions.push(msg('loads.nbr.wind.assumption.category', { category }));
  if (wi.structure === undefined) sink.assumptions.push(msg('loads.nbr.wind.assumption.structure', { structure: msg(`loads.nbr.wind.structure.${structure}`) }));
  if (t1 > 0) sink.derivation.push(msg('loads.nbr.wind.derivation.period', { structure: msg(`loads.nbr.wind.structure.${structure}`), t: round(t1, 2) }));
  const axes = wi.directions ?? { x: true, y: true };
  const dirs: WindDirection[] = [...(axes.x ? (['+x', '-x'] as const) : []), ...(axes.y ? (['+y', '-y'] as const) : [])];
  if (!dirs.length) { sink.blockedKeys.push(msg('loads.tr.noDirection')); return { windQh: undefined }; }
  let qTop = 0, byWalls = false, byDrag = false, twisted = false;
  const ecc = WIND_ECCENTRICITY[wi.torsion ?? WIND_DEFAULTS.torsion];
  for (const axis of ['x', 'y'] as const) {
    const senses = dirs.filter((d) => d.endsWith(axis));
    if (!senses.length) continue;
    const span = axis === 'x' ? by : bx, along = axis === 'x' ? bx : by;
    const across = span > 1e-9 ? span : input.tributaryWidth;
    const cls = classOf(Math.max(h, across));
    const ce = wallCoefficients(h, across, along);
    const ca = span > 1e-9 ? dragCoefficient(h, across, along) : null;
    const cf = ca ?? ce.windward - ce.leeward;
    if (ca === null) byWalls = true; else byDrag = true;
    qTop = Math.max(qTop, dynamicPressure(vs * s2(category, cls, h)));
    sink.derivation.push(ca !== null ? msg('loads.nbr.wind.derivation.drag', {
      dir: axis.toUpperCase(), lt: round(Math.max(h, across), 1), cls, h: round(h, 2), across: round(across, 2), along: round(along, 2), ratio: round(h / across, 2), plan: round(across / along, 2), ca: round(ca, 2),
    }) : msg('loads.nbr.wind.derivation.axis', {
      dir: axis.toUpperCase(), lt: round(Math.max(h, across), 1), cls, h: round(h, 2), across: round(across, 2), along: round(along, 2),
      windward: ce.windward, leeward: round(ce.leeward, 3), cf: round(cf, 3),
    }));
    if (ca === null && ce.outside) sink.assumptions.push(msg('loads.nbr.wind.assumption.outside', { dir: axis.toUpperCase() }));
    if (span > 1e-9 && along > FRICTION_DEPTH * Math.min(h, across) + 1e-9) sink.unsupportedKeys.push(msg('loads.nbr.wind.note.friction', { dir: axis.toUpperCase() }));
    const storeys = storeyWind(lv, base, cf, across, vs, category, cls);
    for (const s of storeys) {
      sink.derivation.push(msg('loads.nbr.wind.derivation.level', {
        dir: axis.toUpperCase(), level: round(s.elevation, 2), z0: round(s.z0, 2), z1: round(s.z1, 2), q: round(s.q, 3), force: round(s.force, 2),
      }));
    }
    for (const d of senses) {
      const sign = d.startsWith('-') ? -1 : 1;
      for (const twist of ecc > 0 && span > 1e-9 ? ([0, 1, -1] as const) : ([0] as const)) {
        const index = sink.cases.length;
        const tag = twist === 0 ? '' : ` ${twist > 0 ? '+' : '−'}e`;
        if (twist !== 0) twisted = true;
        sink.cases.push({ existingId: null, type: 'W', nameKey: 'loads.nbr.wind.case', nameParams: { dir: `${sign > 0 ? '+' : '−'}${axis.toUpperCase()}${tag}` } });
        for (const s of storeys) {
          for (const n of levelLoads(input.model.nodes, s.nodeIds, axis === 'x' ? sign * s.force : 0, axis === 'y' ? sign * s.force : 0, twist * ecc * across * s.force)) {
            sink.nodal.push({ nodeId: n.nodeId, caseType: 'W', caseIndex: index, fx: n.fx, fy: n.fy, fz: 0, ...(n.mz ? { mz: n.mz } : {}) });
          }
        }
      }
    }
  }
  if (byWalls) sink.assumptions.push(msg('loads.nbr.wind.assumption.walls'));
  if (byDrag) sink.refs.push(NBR_6123('Figura 4', 'arrasto, baixa turbulência'));
  if (twisted) {
    sink.refs.push(NBR_6123('6.1.4', 'excentricidade das forças de arrasto'));
    sink.assumptions.push(msg('loads.nbr.wind.assumption.eccentricity', { e: ecc }));
  } else sink.unsupportedKeys.push(msg('loads.nbr.wind.note.eccentricity'));
  if (input.wind.structure && input.wind.structure.kind !== 'building') sink.unsupportedKeys.push(msg('loads.nbr.wind.note.notBuilding'));
  sink.unsupportedKeys.push(msg('loads.nbr.wind.note.roofAndCladding'));
  if (Math.max(h, bx, by) > 80) sink.unsupportedKeys.push(msg('loads.nbr.wind.note.over80'));
  return { windQh: fromProject(qTop * 1000, 'N/m²') };
}
