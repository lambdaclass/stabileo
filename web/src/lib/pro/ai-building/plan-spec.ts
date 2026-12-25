import { tp, t } from '../../i18n';
import { AiActionError, promptLabel } from '../../ai/capabilities/limits';
import { isPlainObject } from '../../ai/capabilities/actions';
import { BUILDING_LIMITS, seismicDesignOf, seismicZoneOf, type SeismicZoneNumber } from './spec';
import { LANDING_RESTS, type LandingRest } from '../../model/building/landing-rest';

export type XY = [number, number];

export interface PlanColumn { at: XY; b: number; h: number; angle: number; from: string; to: string }
/** `type`: concrete, load-bearing masonry, a masonry infill of a frame bay, or a partition that carries nothing (its weight a load). */
export interface PlanWall { from: XY; to: XY; thickness: number; bottom: string; top: string; type: 'concrete' | 'masonry' | 'infill' | 'partition' }
export interface PlanBeam { level: string; from: XY; to: XY; b: number; h: number; flat: boolean }
export interface PlanSlab { level: string; at?: XY; outline?: XY[]; thickness: number; type: SlabType; direction?: number }
/** `risers`: per side of the walking line, the risers set for it (null leaves a side to share the rest); `landingRun`: how deep the landings are along the flights. */
export interface PlanStair { path: XY[]; width: number; bottom: string; top: string; plates: boolean; landing: LandingRest; risers?: Array<number | null>; landingRun?: number }
export type SlabType = 'solid' | 'joist' | 'waffle' | 'hollowCore';

export interface PlanBuildingSpec {
  kind: 'plan';
  levels: Array<{ name: string; z: number }>;
  columns: PlanColumn[];
  walls: PlanWall[];
  beams: PlanBeam[];
  slabs: PlanSlab[];
  stairs: PlanStair[];
  deadLoad: number;
  liveLoad: number;
  /** INPRES-CIRSOC 103 seismic zone of the site, 0 to 4, when the AI knows it. */
  seismicZone?: SeismicZoneNumber;
  /** The place asks for ductile concrete by its own code, where that code has no INPRES-CIRSOC zones. */
  seismicDesign?: boolean;
}

const SLAB_TYPES: readonly SlabType[] = ['solid', 'joist', 'waffle', 'hollowCore'];
const MAX_COORD = 5000;
const RANGES = {
  'column.b': [0.15, 2], 'column.h': [0.15, 2], 'beam.b': [0.1, 1.5], 'beam.h': [0.1, 2.5],
  'slab.thickness': [0.06, 0.8], 'wall.thickness': [0.08, 0.8], 'stair.width': [0.6, 4], 'stair.landing_run': [0.6, 4],
} as const;

const fail = (key: string, params: Record<string, string | number> = {}): never => { throw new AiActionError(tp(key, params)); };
const bad = (detail: string): never => fail('ai.bld.bad', { detail });
const oneOf = <T extends string>(v: unknown, of: readonly T[], at: string): T => (of.includes(v as T) ? (v as T) : bad(`${at} must be one of ${of.join(', ')}`));

function num(v: unknown, name: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) bad(`${name} must be a number`);
  return v as number;
}

function xy(v: unknown, name: string): XY {
  if (!Array.isArray(v) || v.length !== 2) bad(`${name} must be a point [x, y] in metres`);
  const [x, y] = [num((v as unknown[])[0], `${name}[0]`), num((v as unknown[])[1], `${name}[1]`)];
  if (Math.abs(x) > MAX_COORD || Math.abs(y) > MAX_COORD) bad(`${name} is more than ${MAX_COORD} m from the origin`);
  return [x, y];
}

function list<T>(v: unknown, name: string, read: (x: Record<string, unknown>, name: string) => T): T[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) bad(`${name} must be a list`);
  return (v as unknown[]).map((x, i) => {
    if (!isPlainObject(x)) bad(`${name}[${i}] must be an object`);
    return read(x as Record<string, unknown>, `${name}[${i}]`);
  });
}

function inRange(name: keyof typeof RANGES, value: number): number {
  const [min, max] = RANGES[name];
  if (value < min || value > max) fail('ai.bld.size', { name, value, min, max });
  return value;
}

const KNOWN = new Set(['levels', 'columns', 'walls', 'beams', 'slabs', 'stairs', 'dead_load', 'live_load', 'seismic_zone', 'seismic_design']);

/** A building given by coordinates on the plan (m), level by level, as the plan drawing places it. */
export function parsePlanBuildingSpec(input: unknown): PlanBuildingSpec {
  if (!isPlainObject(input)) bad('the parameters must be an object');
  const p = input as Record<string, unknown>;
  const extra = Object.keys(p).filter((k) => !KNOWN.has(k));
  if (extra.length) bad(`unknown parameter ${extra.map((k) => JSON.stringify(promptLabel(k))).join(', ')}`);
  const levels = list(p.levels, 'levels', (o, n) => ({
    name: typeof o.name === 'string' && promptLabel(o.name) ? promptLabel(o.name) : n,
    z: num(o.elevation, `${n}.elevation`),
  }));
  const { levels: maxLevels, minStorey, maxStorey } = BUILDING_LIMITS;
  const ok = levels.length >= 2 && levels.length <= maxLevels && new Set(levels.map((l) => l.name)).size === levels.length
    && levels.every((l, k) => k === 0 || (l.z - levels[k - 1]!.z >= minStorey - 1e-9 && l.z - levels[k - 1]!.z <= maxStorey + 1e-9));
  if (!ok) fail('ai.bld.levels', { max: maxLevels, min: minStorey, maxH: maxStorey });
  const index = new Map(levels.map((l, k) => [l.name, k]));
  const level = (v: unknown, n: string): string => {
    if (typeof v !== 'string' || !index.has(v)) bad(`${n} must name one of the levels (${[...index.keys()].join(', ')})`);
    return v as string;
  };
  const span = (o: Record<string, unknown>, n: string, lo: string, hi: string): [string, string] => {
    const a = level(o[lo], `${n}.${lo}`), b = level(o[hi], `${n}.${hi}`);
    if (index.get(a)! >= index.get(b)!) bad(`${n}.${lo} must be below ${n}.${hi}`);
    return [a, b];
  };
  const above = (o: Record<string, unknown>, n: string): string => {
    const l = level(o.level, `${n}.level`);
    if (index.get(l) === 0) fail('ai.bld.baseLevel', { level: l });
    return l;
  };

  const columns = list(p.columns, 'columns', (o, n): PlanColumn => {
    const [from, to] = span(o, n, 'from', 'to');
    return { at: xy(o.at, `${n}.at`), b: inRange('column.b', num(o.b, `${n}.b`)), h: inRange('column.h', num(o.h, `${n}.h`)), angle: o.angle === undefined ? 0 : num(o.angle, `${n}.angle`), from, to };
  });
  const walls = list(p.walls, 'walls', (o, n): PlanWall => {
    const [bottom, top] = span(o, n, 'bottom', 'top');
    const a = xy(o.from, `${n}.from`), b = xy(o.to, `${n}.to`);
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.3) bad(`${n} is shorter than 0.3 m`);
    return { from: a, to: b, thickness: inRange('wall.thickness', num(o.thickness, `${n}.thickness`)), bottom, top, type: o.type === undefined ? (o.masonry === true ? 'masonry' : 'concrete') : oneOf(o.type, ['concrete', 'masonry', 'infill', 'partition'] as const, `${n}.type`) };
  });
  const onLevels = (o: Record<string, unknown>, n: string): string[] => {
    if (o.levels === undefined) return [above(o, n)];
    if (!Array.isArray(o.levels) || o.levels.length === 0) bad(`${n}.levels must list at least one level`);
    return [...new Set((o.levels as unknown[]).map((l, i) => above({ level: l }, `${n}.levels[${i}]`)))];
  };
  const beams = list(p.beams, 'beams', (o, n): PlanBeam[] => {
    const a = xy(o.from, `${n}.from`), b = xy(o.to, `${n}.to`);
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.3) bad(`${n} is shorter than 0.3 m`);
    const sized = { from: a, to: b, b: inRange('beam.b', num(o.b, `${n}.b`)), h: inRange('beam.h', num(o.h, `${n}.h`)), flat: o.flat === true };
    return onLevels(o, n).map((level) => ({ level, ...sized }));
  }).flat();
  const slabs = list(p.slabs, 'slabs', (o, n): PlanSlab[] => {
    const type = o.type === undefined ? 'solid' : (o.type as SlabType);
    if (!SLAB_TYPES.includes(type)) bad(`${n}.type must be one of ${SLAB_TYPES.join(', ')}`);
    const outline = o.outline === undefined ? undefined : (() => {
      if (!Array.isArray(o.outline) || o.outline.length < 3) bad(`${n}.outline must list at least three points`);
      return (o.outline as unknown[]).map((q, i) => xy(q, `${n}.outline[${i}]`));
    })();
    if (!outline && o.at === undefined) bad(`${n} needs a point inside its panel (at) or its outline`);
    const slab = {
      ...(outline ? { outline } : { at: xy(o.at, `${n}.at`) }),
      thickness: inRange('slab.thickness', num(o.thickness, `${n}.thickness`)), type,
      ...(o.direction !== undefined ? { direction: num(o.direction, `${n}.direction`) } : {}),
    };
    return onLevels(o, n).map((level) => ({ level, ...slab }));
  }).flat();
  const stairs = list(p.stairs, 'stairs', (o, n): PlanStair => {
    const [bottom, top] = span(o, n, 'bottom', 'top');
    if (!Array.isArray(o.path) || o.path.length < 2) bad(`${n}.path must list at least two points`);
    const landing = o.landing === undefined ? 'free' : o.landing;
    if (!LANDING_RESTS.includes(landing as LandingRest)) bad(`${n}.landing must be one of ${LANDING_RESTS.join(', ')}`);
    const path = (o.path as unknown[]).map((q, i) => xy(q, `${n}.path[${i}]`));
    let risers: Array<number | null> | undefined;
    if (o.risers !== undefined && o.risers !== null) {
      if (!Array.isArray(o.risers) || o.risers.length !== path.length - 1) bad(`${n}.risers must give one entry per side of the path (${path.length - 1})`);
      risers = (o.risers as unknown[]).map((r, i) => {
        if (r === null || r === 0) return null;
        if (typeof r !== 'number' || !Number.isInteger(r) || r < 1 || r > 40) bad(`${n}.risers[${i}] must be a whole number from 0 (a side crossed on a landing) to 40`);
        return r as number;
      });
    }
    const landingRun = o.landing_run === undefined || o.landing_run === null ? undefined : inRange('stair.landing_run', num(o.landing_run, `${n}.landing_run`));
    return { path, width: inRange('stair.width', num(o.width, `${n}.width`)), bottom, top, plates: o.plates !== false, landing: landing as LandingRest, ...(risers ? { risers } : {}), ...(landingRun !== undefined ? { landingRun } : {}) };
  });
  const deadLoad = p.dead_load === undefined ? 0 : num(p.dead_load, 'dead_load');
  const liveLoad = p.live_load === undefined ? 0 : num(p.live_load, 'live_load');
  for (const [name, q] of [['dead_load', deadLoad], ['live_load', liveLoad]] as const) {
    if (q < 0 || q > BUILDING_LIMITS.maxLoad) fail('ai.bld.load', { name, max: BUILDING_LIMITS.maxLoad });
  }
  if (columns.length + walls.length === 0) fail('ai.bld.noColumns');
  const storeys = (a: string, b: string) => index.get(b)! - index.get(a)!;
  const members = columns.reduce((n, c) => n + storeys(c.from, c.to), 0) + beams.length;
  if (members > BUILDING_LIMITS.members) fail('ai.bld.tooBig', { n: members, max: BUILDING_LIMITS.members });
  const seismicZone = seismicZoneOf(p.seismic_zone);
  return { kind: 'plan', levels, columns, walls, beams, slabs, stairs, deadLoad, liveLoad, ...(seismicZone !== undefined ? { seismicZone } : {}), ...(seismicDesignOf(p.seismic_design) ? { seismicDesign: true } : {}) };
}

const counted = (what: string, n: number) => tp(`ai.sum.bld.${what}.${n === 1 ? 'one' : 'other'}`, { n });

/** The draft's summary line, as the grid building's, without the axes. */
export function planBuildingSummary(s: PlanBuildingSpec): string {
  const sep = t('ai.sum.bld.sep');
  const n = { columns: s.columns.length, beams: s.beams.length, slabs: s.slabs.length, walls: s.walls.length, stairs: s.stairs.length };
  const parts = (['columns', 'beams', 'slabs', 'walls', 'stairs'] as const).filter((k) => n[k] > 0).map((k) => counted(k, n[k]));
  const loads = n.slabs && (s.deadLoad || s.liveLoad) ? tp('ai.sum.bld.loads', { d: s.deadLoad, l: s.liveLoad }) : '';
  return tp('ai.sum.planBuilding', { levels: counted('storeys', s.levels.length - 1), parts: parts.join(sep), loads });
}
