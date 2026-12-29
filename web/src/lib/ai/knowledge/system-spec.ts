/**
 * A structure described as systems placed on named grid lines and levels, with named changes made
 * to them: what the AI writes instead of nodes and bars. Each system is built by one of the app's
 * generators; the changes are re-applied every time it is built again, so they survive a change of
 * parameters. New kinds (RC buildings, floors, bridges) are new entries of `SystemEntry`.
 */
import { AiActionError } from '../capabilities/limits';
import { isPlainObject } from '../capabilities/actions';
import { STRUCTURE_KINDS, type StructureKind } from '../../engine/generators/structures';
import { MEMBER_ROLES, type MemberRole } from '../../engine/generators/member-roles';

export const SYSTEM_SPEC_VERSION = 0;

export interface NamedLine { name: string; at: number }
export interface NamedLevel { name: string; z: number }

/** A point by name, "B/3@roof" (x line B, y line 3, level roof), or by coordinates. */
export type PointRef = string | { x: number; y: number; z: number };

export interface TrussSystem { id: string; kind: 'truss'; from: PointRef; to: PointRef; params: Record<string, unknown> }
export interface PortalSystem { id: string; kind: 'portal'; from: PointRef; to: PointRef; bays: number; storeys: number[]; fixedBase: boolean }
export interface ShedSystem { id: string; kind: 'shed'; x: [string, string]; y: [string, string]; level?: string; params: Record<string, unknown> }
export interface StructureSystem { id: string; kind: 'structure'; structure: StructureKind; at: PointRef; rotationDeg: number; params: Record<string, unknown> }

export type SystemEntry = TrussSystem | PortalSystem | ShedSystem | StructureSystem;
export type SystemKind = SystemEntry['kind'];

/** Members of a system picked by role and by the point they are nearest to, or all of the role. */
export interface Selector { system: string; role?: MemberRole; near?: PointRef; all?: boolean }

export interface LooseMember { id: string; from: PointRef; to: PointRef; profile: string; type: 'frame' | 'truss'; role?: MemberRole }

export type Modification =
  | { id: string; op: 'remove'; target: Selector }
  | { id: string; op: 'profile'; target: Selector; profile: string }
  | { id: string; op: 'support'; at: PointRef; type: SupportKind }
  | { id: string; op: 'add'; member: LooseMember };

export const SUPPORT_KINDS = ['fixed', 'pinned', 'rollerX', 'rollerY', 'free'] as const;
export type SupportKind = (typeof SUPPORT_KINDS)[number];

export interface SystemSpec {
  version: typeof SYSTEM_SPEC_VERSION;
  /** Names the structure in the model, so applying it again finds what it placed before. */
  id: string;
  grid: { x: NamedLine[]; y: NamedLine[] };
  levels: NamedLevel[];
  systems: SystemEntry[];
  members: LooseMember[];
  modifications: Modification[];
}

export const SPEC_LIMITS = { lines: 40, levels: 20, systems: 12, members: 200, modifications: 200 } as const;

function fail(detail: string): never { throw new AiActionError(`system spec: ${detail}`); }
function str(v: unknown, name: string): string { return typeof v === 'string' && v.trim() ? v.trim() : fail(`${name} must be a non-empty string`); }
function num(v: unknown, name: string): number { return typeof v === 'number' && Number.isFinite(v) ? v : fail(`${name} must be a number`); }
function list(v: unknown, name: string, max: number): unknown[] {
  if (v === undefined) return [];
  if (!Array.isArray(v)) fail(`${name} must be a list`);
  if ((v as unknown[]).length > max) fail(`${name} has more than ${max} entries`);
  return v as unknown[];
}

function lines(v: unknown, name: string): NamedLine[] {
  const out = list(v, name, SPEC_LIMITS.lines).map((l, i) => {
    const o = isPlainObject(l) ? l : fail(`${name}[${i}] must be an object`);
    return { name: str(o.name, `${name}[${i}].name`), at: num(o.at, `${name}[${i}].at`) };
  });
  if (new Set(out.map((l) => l.name)).size !== out.length) fail(`${name} repeats a name`);
  return out.sort((a, b) => a.at - b.at);
}

const POINT = /^\s*([^/@\s]+)\s*\/\s*([^/@\s]+)\s*(?:@\s*(\S+))?\s*$/;

function point(v: unknown, name: string, s: Pick<SystemSpec, 'grid' | 'levels'>): PointRef {
  if (typeof v === 'string') {
    const m = POINT.exec(v) ?? fail(`${name} "${v}" is not a point like "A/1@roof"`);
    if (!s.grid.x.some((l) => l.name === m[1])) fail(`${name}: no x grid line ${m[1]}`);
    if (!s.grid.y.some((l) => l.name === m[2])) fail(`${name}: no y grid line ${m[2]}`);
    if (m[3] && !s.levels.some((l) => l.name === m[3])) fail(`${name}: no level ${m[3]}`);
    return v.trim();
  }
  if (Array.isArray(v) && v.length === 3) return { x: num(v[0], `${name}[0]`), y: num(v[1], `${name}[1]`), z: num(v[2], `${name}[2]`) };
  const o = isPlainObject(v) ? v : fail(`${name} must be a named point or [x, y, z]`);
  return { x: num(o.x, `${name}.x`), y: num(o.y, `${name}.y`), z: num(o.z, `${name}.z`) };
}

/** A point's coordinates, m. */
export function resolvePoint(p: PointRef, s: Pick<SystemSpec, 'grid' | 'levels'>): { x: number; y: number; z: number } {
  if (typeof p !== 'string') return p;
  const m = POINT.exec(p)!;
  const level = m[3] ? s.levels.find((l) => l.name === m[3])!.z : (s.levels[0]?.z ?? 0);
  return { x: s.grid.x.find((l) => l.name === m[1])!.at, y: s.grid.y.find((l) => l.name === m[2])!.at, z: level };
}

function role(v: unknown, name: string): MemberRole | undefined {
  if (v === undefined) return undefined;
  if (typeof v !== 'string' || !(MEMBER_ROLES as readonly string[]).includes(v)) fail(`${name} must be one of ${MEMBER_ROLES.join(', ')}`);
  return v as MemberRole;
}

function member(v: unknown, name: string, s: Pick<SystemSpec, 'grid' | 'levels'>): LooseMember {
  const o = isPlainObject(v) ? v : fail(`${name} must be an object`);
  const type = o.type ?? 'frame';
  if (type !== 'frame' && type !== 'truss') fail(`${name}.type must be frame or truss`);
  const r = role(o.role, `${name}.role`);
  return { id: str(o.id, `${name}.id`), from: point(o.from, `${name}.from`, s), to: point(o.to, `${name}.to`, s), profile: str(o.profile, `${name}.profile`), type: type as 'frame' | 'truss', ...(r ? { role: r } : {}) };
}

function system(v: unknown, i: number, s: Pick<SystemSpec, 'grid' | 'levels'>): SystemEntry {
  const name = `systems[${i}]`;
  const o = isPlainObject(v) ? v : fail(`${name} must be an object`);
  const id = str(o.id, `${name}.id`);
  const params = isPlainObject(o.params) ? o.params : {};
  switch (o.kind) {
    case 'truss': return { id, kind: 'truss', from: point(o.from, `${name}.from`, s), to: point(o.to, `${name}.to`, s), params };
    case 'portal': {
      const storeys = list(o.storeys, `${name}.storeys`, 10).map((h, k) => num(h, `${name}.storeys[${k}]`));
      if (!storeys.length) fail(`${name}.storeys must list each storey's height`);
      const bays = Math.round(num(o.bays ?? 1, `${name}.bays`));
      if (bays < 1 || bays > 10) fail(`${name}.bays must be 1 to 10`);
      return { id, kind: 'portal', from: point(o.from, `${name}.from`, s), to: point(o.to, `${name}.to`, s), bays, storeys, fixedBase: o.fixed_base !== false };
    }
    case 'shed': {
      const x = list(o.x, `${name}.x`, 2), y = list(o.y, `${name}.y`, 2);
      if (x.length !== 2 || y.length !== 2) fail(`${name}.x and .y must each name two grid lines`);
      const xs = x.map((l, k) => str(l, `${name}.x[${k}]`)) as [string, string], ys = y.map((l, k) => str(l, `${name}.y[${k}]`)) as [string, string];
      for (const l of xs) if (!s.grid.x.some((g) => g.name === l)) fail(`${name}: no x grid line ${l}`);
      for (const l of ys) if (!s.grid.y.some((g) => g.name === l)) fail(`${name}: no y grid line ${l}`);
      const level = o.level === undefined ? undefined : str(o.level, `${name}.level`);
      if (level && !s.levels.some((l) => l.name === level)) fail(`${name}: no level ${level}`);
      return { id, kind: 'shed', x: xs, y: ys, ...(level ? { level } : {}), params };
    }
    case 'structure': {
      const structure = o.structure;
      if (typeof structure !== 'string' || !(STRUCTURE_KINDS as readonly string[]).includes(structure)) fail(`${name}.structure must be one of ${STRUCTURE_KINDS.join(', ')}`);
      return { id, kind: 'structure', structure: structure as StructureKind, at: point(o.at, `${name}.at`, s), rotationDeg: o.rotation_deg === undefined ? 0 : num(o.rotation_deg, `${name}.rotation_deg`), params };
    }
    default: return fail(`${name}.kind must be truss, portal, shed or structure`);
  }
}

function selector(v: unknown, name: string, s: Pick<SystemSpec, 'grid' | 'levels'>, systems: Set<string>): Selector {
  const o = isPlainObject(v) ? v : fail(`${name} must be an object`);
  const sys = str(o.system, `${name}.system`);
  if (!systems.has(sys)) fail(`${name}: no system ${sys}`);
  const r = role(o.role, `${name}.role`);
  const near = o.near === undefined ? undefined : point(o.near, `${name}.near`, s);
  if (!near && o.all !== true) fail(`${name} needs near (a point) or all: true`);
  return { system: sys, ...(r ? { role: r } : {}), ...(near ? { near } : {}), ...(o.all === true ? { all: true } : {}) };
}

function modification(v: unknown, i: number, s: Pick<SystemSpec, 'grid' | 'levels'>, systems: Set<string>): Modification {
  const name = `modifications[${i}]`;
  const o = isPlainObject(v) ? v : fail(`${name} must be an object`);
  const id = str(o.id, `${name}.id`);
  switch (o.op) {
    case 'remove': return { id, op: 'remove', target: selector(o.target, `${name}.target`, s, systems) };
    case 'profile': return { id, op: 'profile', target: selector(o.target, `${name}.target`, s, systems), profile: str(o.profile, `${name}.profile`) };
    case 'support': {
      if (typeof o.type !== 'string' || !(SUPPORT_KINDS as readonly string[]).includes(o.type)) fail(`${name}.type must be one of ${SUPPORT_KINDS.join(', ')}`);
      return { id, op: 'support', at: point(o.at, `${name}.at`, s), type: o.type as SupportKind };
    }
    case 'add': return { id, op: 'add', member: member(o.member, `${name}.member`, s) };
    default: return fail(`${name}.op must be remove, profile, support or add`);
  }
}

/** The spec the AI wrote, checked against its own names; a reference to a line, level or system it does not define is refused. */
export function parseSystemSpec(input: unknown): SystemSpec {
  const o = isPlainObject(input) ? input : fail('must be an object');
  const g = isPlainObject(o.grid) ? o.grid : {};
  const base = {
    grid: { x: lines(g.x, 'grid.x'), y: lines(g.y, 'grid.y') },
    levels: list(o.levels, 'levels', SPEC_LIMITS.levels).map((l, i) => {
      const v = isPlainObject(l) ? l : fail(`levels[${i}] must be an object`);
      return { name: str(v.name, `levels[${i}].name`), z: num(v.z, `levels[${i}].z`) };
    }).sort((a, b) => a.z - b.z),
  };
  if (new Set(base.levels.map((l) => l.name)).size !== base.levels.length) fail('levels repeats a name');
  const systems = list(o.systems, 'systems', SPEC_LIMITS.systems).map((v, i) => system(v, i, base));
  const ids = new Set(systems.map((x) => x.id));
  if (ids.size !== systems.length) fail('two systems share an id');
  const members = list(o.members, 'members', SPEC_LIMITS.members).map((v, i) => member(v, `members[${i}]`, base));
  const modifications = list(o.modifications, 'modifications', SPEC_LIMITS.modifications).map((v, i) => modification(v, i, base, ids));
  if (!systems.length && !members.length) fail('needs at least one system or member');
  const named = [...members.map((m) => m.id), ...modifications.map((m) => m.id)];
  if (new Set(named).size !== named.length) fail('two members or modifications share an id');
  return { version: SYSTEM_SPEC_VERSION, id: typeof o.id === 'string' && o.id.trim() ? o.id.trim().slice(0, 60) : 'structure', ...base, systems, members, modifications };
}
