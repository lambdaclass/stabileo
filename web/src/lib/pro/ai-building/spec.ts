import { tp, t, capitalized } from '../../i18n';
import { letterName } from '../../model/grid';
import { AiActionError, promptLabel } from '../../ai/capabilities/limits';
import { isPlainObject } from '../../ai/capabilities/actions';

export type Cell = [number, number];
export interface Run { from: Cell; to: Cell }

export interface BuildingLevel {
  name: string;
  z: number;
  columns: Cell[];
  beams: Run[];
  slabs: Cell[];
  walls: Run[];
}

export interface BuildingSpec {
  axesX: number[];
  axesY: number[];
  levels: BuildingLevel[];
  column: { b: number; h: number };
  beam: { b: number; h: number };
  slabThickness: number;
  wallThickness: number;
  deadLoad: number;
  liveLoad: number;
  /** INPRES-CIRSOC 103 seismic zone of the site, 0 to 4, when the AI knows it. */
  seismicZone?: SeismicZoneNumber;
  /** The place asks for ductile concrete by its own code, where that code has no INPRES-CIRSOC zones. */
  seismicDesign?: boolean;
}

export type SeismicZoneNumber = 0 | 1 | 2 | 3 | 4;

/** A seismic zone as the building tools take it: a whole number from 0 to 4, or nothing. */
export function seismicZoneOf(v: unknown, name = 'seismic_zone'): SeismicZoneNumber | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > 4) bad(`${name} must be a whole number from 0 to 4`);
  return v as SeismicZoneNumber;
}

export function seismicDesignOf(v: unknown): boolean {
  if (v !== undefined && v !== null && typeof v !== 'boolean') bad('seismic_design must be true or false');
  return v === true;
}

export const BUILDING_LIMITS = {
  axes: 30,
  levels: 30,
  minSpacing: 0.5,
  maxSpacing: 15,
  minStorey: 1.5,
  maxStorey: 10,
  members: 4000,
  maxLoad: 50,
} as const;

export const SIZE_RANGES = {
  'column.b': [0.15, 2], 'column.h': [0.15, 2],
  'beam.b': [0.1, 1.5], 'beam.h': [0.15, 2.5],
  slab_thickness: [0.06, 0.6], wall_thickness: [0.08, 0.8],
} as const;

export const BUILDING_DEFAULTS = { column: { b: 0.25, h: 0.25 }, beam: { b: 0.2, h: 0.4 }, slabThickness: 0.12, wallThickness: 0.15 } as const;

const fail = (key: string, params: Record<string, string | number> = {}): never => { throw new AiActionError(tp(key, params)); };
const bad = (detail: string): never => fail('ai.bld.bad', { detail });

export const axisLabelX = (i: number): string => String(i + 1);
export const axisLabelY = (j: number): string => letterName(j);

function num(v: unknown, name: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) bad(`${name} must be a number`);
  return v as number;
}

function optNum(v: unknown, name: string, fallback: number): number {
  return v === undefined || v === null ? fallback : num(v, name);
}

function cell(v: unknown, name: string): Cell {
  if (!Array.isArray(v) || v.length !== 2 || !v.every((x) => Number.isInteger(x))) bad(`${name} must be a pair of axis indices [i, j]`);
  const [i, j] = v as [number, number];
  return [i, j];
}

function list<T>(v: unknown, name: string, read: (x: unknown, name: string) => T): T[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) bad(`${name} must be a list`);
  return (v as unknown[]).map((x, i) => read(x, `${name}[${i}]`));
}

function run(v: unknown, name: string): Run {
  if (!isPlainObject(v)) bad(`${name} must be { from: [i, j], to: [i, j] }`);
  const o = v as Record<string, unknown>;
  return { from: cell(o.from, `${name}.from`), to: cell(o.to, `${name}.to`) };
}

function size(v: unknown, name: string, fallback: { b: number; h: number }): { b: number; h: number } {
  if (v === undefined || v === null) return { ...fallback };
  if (!isPlainObject(v)) bad(`${name} must be { b, h } in metres`);
  const o = v as Record<string, unknown>;
  return { b: num(o.b, `${name}.b`), h: num(o.h, `${name}.h`) };
}

function inRange(name: keyof typeof SIZE_RANGES, value: number): void {
  const [min, max] = SIZE_RANGES[name];
  if (value < min || value > max) fail('ai.bld.size', { name, value, min, max });
}

function axes(v: unknown, dir: 'X' | 'Y'): number[] {
  const xs = list(v, `axes_${dir.toLowerCase()}`, num);
  const { axes: max, minSpacing, maxSpacing } = BUILDING_LIMITS;
  const ok = xs.length >= 2 && xs.length <= max && xs.every((x, i) => i === 0 || (x - xs[i - 1]! >= minSpacing - 1e-9 && x - xs[i - 1]! <= maxSpacing + 1e-9));
  if (!ok) fail('ai.bld.axes', { dir, max, min: minSpacing, maxSpan: maxSpacing });
  return xs;
}

const KNOWN = new Set(['axes_x', 'axes_y', 'levels', 'column_section', 'beam_section', 'slab_thickness', 'wall_thickness', 'dead_load', 'live_load', 'seismic_zone', 'seismic_design']);
const LEVEL_KNOWN = new Set(['name', 'elevation', 'columns', 'beams', 'slabs', 'walls', 'same_as']);

export function parseBuildingSpec(input: unknown): BuildingSpec {
  if (!isPlainObject(input)) bad('the parameters must be an object');
  const p = input as Record<string, unknown>;
  const extra = Object.keys(p).filter((k) => !KNOWN.has(k));
  if (extra.length) bad(`unknown parameter ${extra.map((k) => JSON.stringify(promptLabel(k))).join(', ')}`);
  const axesX = axes(p.axes_x, 'X'), axesY = axes(p.axes_y, 'Y');
  if (!Array.isArray(p.levels)) bad('levels must be a list');
  const levels: BuildingLevel[] = [];
  (p.levels as unknown[]).forEach((raw, k) => {
    if (!isPlainObject(raw)) bad(`levels[${k}] must be an object`);
    const o = raw as Record<string, unknown>;
    const unknownKeys = Object.keys(o).filter((key) => !LEVEL_KNOWN.has(key));
    if (unknownKeys.length) bad(`levels[${k}] has unknown field ${unknownKeys.map((key) => JSON.stringify(promptLabel(key))).join(', ')}`);
    const like = o.same_as === undefined ? undefined : levels.find((l) => l.name === o.same_as);
    if (o.same_as !== undefined && !like) bad(`levels[${k}].same_as must name a level below it`);
    levels.push({
      name: typeof o.name === 'string' && promptLabel(o.name) ? promptLabel(o.name) : `N${k}`,
      z: num(o.elevation, `levels[${k}].elevation`),
      columns: o.columns === undefined && like ? like.columns : list(o.columns, `levels[${k}].columns`, cell),
      beams: o.beams === undefined && like ? like.beams : list(o.beams, `levels[${k}].beams`, run),
      slabs: o.slabs === undefined && like ? like.slabs : list(o.slabs, `levels[${k}].slabs`, cell),
      walls: o.walls === undefined && like ? like.walls : list(o.walls, `levels[${k}].walls`, run),
    });
  });
  const { levels: maxLevels, minStorey, maxStorey } = BUILDING_LIMITS;
  const names = new Set(levels.map((l) => l.name));
  const levelsOk = levels.length >= 2 && levels.length <= maxLevels && names.size === levels.length
    && levels.every((l, k) => k === 0 || (l.z - levels[k - 1]!.z >= minStorey - 1e-9 && l.z - levels[k - 1]!.z <= maxStorey + 1e-9));
  if (!levelsOk) fail('ai.bld.levels', { max: maxLevels, min: minStorey, maxH: maxStorey });
  const spec: BuildingSpec = {
    axesX, axesY, levels,
    column: size(p.column_section, 'column_section', BUILDING_DEFAULTS.column),
    beam: size(p.beam_section, 'beam_section', BUILDING_DEFAULTS.beam),
    slabThickness: optNum(p.slab_thickness, 'slab_thickness', BUILDING_DEFAULTS.slabThickness),
    wallThickness: optNum(p.wall_thickness, 'wall_thickness', BUILDING_DEFAULTS.wallThickness),
    deadLoad: optNum(p.dead_load, 'dead_load', 0),
    liveLoad: optNum(p.live_load, 'live_load', 0),
  };
  const zone = seismicZoneOf(p.seismic_zone);
  if (zone !== undefined) spec.seismicZone = zone;
  if (seismicDesignOf(p.seismic_design)) spec.seismicDesign = true;
  inRange('column.b', spec.column.b); inRange('column.h', spec.column.h);
  inRange('beam.b', spec.beam.b); inRange('beam.h', spec.beam.h);
  inRange('slab_thickness', spec.slabThickness); inRange('wall_thickness', spec.wallThickness);
  for (const [name, q] of [['dead_load', spec.deadLoad], ['live_load', spec.liveLoad]] as const) {
    if (q < 0 || q > BUILDING_LIMITS.maxLoad) fail('ai.bld.load', { name, max: BUILDING_LIMITS.maxLoad });
  }
  checkTopology(spec);
  return spec;
}

export function cellLabel(s: Pick<BuildingSpec, 'axesX' | 'axesY'>, [i, j]: Cell): string {
  const at = (xs: number[], k: number) => (k >= 0 && k < xs.length ? `${xs[k]}` : '?');
  return `${axisLabelX(i)}-${axisLabelY(j)} (x = ${at(s.axesX, i)} m, y = ${at(s.axesY, j)} m)`;
}

const key = ([i, j]: Cell) => `${i},${j}`;

export function runBays(r: Run): Array<[Cell, Cell]> {
  const [i0, j0] = r.from, [i1, j1] = r.to;
  const out: Array<[Cell, Cell]> = [];
  if (j0 === j1) for (let i = Math.min(i0, i1); i < Math.max(i0, i1); i++) out.push([[i, j0], [i + 1, j0]]);
  else for (let j = Math.min(j0, j1); j < Math.max(j0, j1); j++) out.push([[i0, j], [i0, j + 1]]);
  return out;
}

const bayKey = (a: Cell, b: Cell) => (key(a) < key(b) ? `${key(a)}|${key(b)}` : `${key(b)}|${key(a)}`);

function checkTopology(s: BuildingSpec): void {
  const nx = s.axesX.length, ny = s.axesY.length;
  const what = (k: string) => t(`ai.bld.${k}`);
  const inside = (c: Cell, kind: string, level: string, bay = false) => {
    const [i, j] = c;
    const ok = i >= 0 && j >= 0 && i < nx - (bay ? 1 : 0) && j < ny - (bay ? 1 : 0);
    if (!ok) fail('ai.bld.outside', { what: what(kind), at: `[${i}, ${j}]`, level, nx, ny });
  };
  const alongAxis = (r: Run, kind: string, level: string) => {
    inside(r.from, kind, level); inside(r.to, kind, level);
    const [i0, j0] = r.from, [i1, j1] = r.to;
    if ((i0 === i1) === (j0 === j1)) fail('ai.bld.notOnAxis', { what: what(kind), from: cellLabel(s, r.from), to: cellLabel(s, r.to), level });
  };
  const base = s.levels[0]!;
  if (base.columns.length || base.beams.length || base.slabs.length || base.walls.length) fail('ai.bld.baseLevel', { level: base.name });
  let members = 0;
  let anyUpright = false;
  s.levels.forEach((l, k) => {
    if (k === 0) return;
    for (const c of l.columns) inside(c, 'column', l.name);
    for (const r of l.beams) alongAxis(r, 'beam', l.name);
    for (const r of l.walls) alongAxis(r, 'wall', l.name);
    for (const c of l.slabs) inside(c, 'slab', l.name, true);
    const beams = new Set(l.beams.flatMap(runBays).map(([a, b]) => bayKey(a, b)));
    for (const [i, j] of l.slabs) {
      const edges: Array<[Cell, Cell, string]> = [
        [[i, j], [i + 1, j], axisLabelY(j)], [[i, j + 1], [i + 1, j + 1], axisLabelY(j + 1)],
        [[i, j], [i, j + 1], axisLabelX(i)], [[i + 1, j], [i + 1, j + 1], axisLabelX(i + 1)],
      ];
      for (const [a, b, axis] of edges) {
        if (!beams.has(bayKey(a, b))) fail('ai.bld.slabEdge', { bay: `${axisLabelX(i)}-${axisLabelX(i + 1)} / ${axisLabelY(j)}-${axisLabelY(j + 1)}`, level: l.name, axis });
      }
    }
    const upright = l.columns.length + l.walls.length > 0;
    anyUpright ||= upright;
    if (!upright && (l.beams.length || l.slabs.length)) fail('ai.bld.floating', { level: l.name });
    if (k > 1) {
      const below = s.levels[k - 1]!;
      const held = new Set([
        ...below.columns.map(key),
        ...below.beams.flatMap(runBays).flat().map(key),
        ...below.walls.flatMap(runBays).flat().map(key),
      ]);
      for (const c of l.columns) if (!held.has(key(c))) fail('ai.bld.columnOnNothing', { at: cellLabel(s, c), level: l.name, below: below.name });
    }
    members += l.columns.length + l.beams.flatMap(runBays).length;
  });
  if (!anyUpright) fail('ai.bld.noColumns');
  if (members > BUILDING_LIMITS.members) fail('ai.bld.tooBig', { n: members, max: BUILDING_LIMITS.members });
}

/** What the spec builds: column positions, and beam, slab and wall bays counted on every level. */
export function buildingCounts(s: BuildingSpec): { columns: number; beams: number; slabs: number; walls: number } {
  const bays = (rs: Run[]) => new Set(rs.flatMap(runBays).map(([a, b]) => bayKey(a, b))).size;
  const columns = new Set(s.levels.flatMap((l) => l.columns.map(key))).size;
  return s.levels.reduce((n, l) => ({
    columns,
    beams: n.beams + bays(l.beams),
    slabs: n.slabs + new Set(l.slabs.map(key)).size,
    walls: n.walls + bays(l.walls),
  }), { columns: 0, beams: 0, slabs: 0, walls: 0 });
}

const counted = (what: string, n: number) => tp(`ai.sum.bld.${what}.${n === 1 ? 'one' : 'other'}`, { n });

/** The draft's summary line: zero counts and the sizes of what is not built are left out. */
export function buildingSummary(s: BuildingSpec): string {
  const n = buildingCounts(s);
  const cm = (v: number) => Math.round(v * 100);
  const sep = t('ai.sum.bld.sep');
  const parts = (['columns', 'beams', 'slabs', 'walls'] as const).filter((k) => n[k] > 0).map((k) => counted(k, n[k]));
  const sizes = [
    ...(n.columns ? [tp('ai.sum.bld.columnSize', { v: `${cm(s.column.b)}×${cm(s.column.h)}` })] : []),
    ...(n.beams ? [tp('ai.sum.bld.beamSize', { v: `${cm(s.beam.b)}×${cm(s.beam.h)}` })] : []),
    ...(n.slabs ? [tp('ai.sum.bld.slabSize', { v: cm(s.slabThickness) })] : []),
    ...(n.walls ? [tp('ai.sum.bld.wallSize', { v: cm(s.wallThickness) })] : []),
  ];
  const loads = n.slabs && (s.deadLoad || s.liveLoad) ? tp('ai.sum.bld.loads', { d: s.deadLoad, l: s.liveLoad }) : '';
  return tp('ai.sum.building', {
    nx: s.axesX.length, ny: s.axesY.length, levels: counted('storeys', s.levels.length - 1),
    parts: parts.join(sep), sizes: capitalized(sizes.join(sep)), loads,
  });
}
