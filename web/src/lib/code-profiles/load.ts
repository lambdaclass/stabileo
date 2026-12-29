import { scalarMagnitude, scalarUnit, siUnitOf, toSI, type Unit } from './units';
import { validateProfile } from './validate';
import type { CodeProfile, ProfileIssue } from './types';

type Obj = Record<string, unknown>;

const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);

export class ProfileError extends Error {
  constructor(readonly profileId: string, readonly issues: ProfileIssue[]) {
    super(`code profile "${profileId}": ${issues.map((i) => `${i.path || '(root)'}: ${i.message}`).join('; ')}`);
  }
}

function clone<T>(x: T): T {
  if (Array.isArray(x)) return x.map(clone) as T;
  if (isObj(x)) return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, clone(v)])) as T;
  return x;
}

const magnitudeKeys = ['v', 'min', 'max', 'default', 'values'] as const;

function checkInheritedUnits(parent: Obj, child: Obj, profileId: string, path: string) {
  const refuse = (field: string) => {
    throw new ProfileError(profileId, [{ path: path + field, message: 'changing units requires replacing the inherited measurements' }]);
  };
  if ('unit' in child && child.unit !== parent.unit) {
    if (magnitudeKeys.some(k => k in parent && !(k in child))) refuse('unit');
    if (isObj(parent.rows) && child.rows !== null) {
      const rows = isObj(child.rows) ? child.rows : {};
      if (Object.keys(parent.rows).some(key => !(key in rows))) refuse('unit');
    }
  }
  if ('units' in child && isObj(parent.units) && Array.isArray(parent.rows) && !('rows' in child)) {
    const units = isObj(child.units) ? child.units : {};
    for (const key of Object.keys(parent.units)) {
      if ((!isObj(child.units) || key in units) && units[key] !== parent.units[key]
        && parent.rows.some(row => isObj(row) && typeof row[key] === 'number')) refuse('units.' + key);
    }
  }
}

/** Objects merge key by key; a list or a number replaces the parent's; `null` removes the key. */
export function mergeInto(parent: unknown, child: unknown, profileId?: string, path = ''): unknown {
  if (!isObj(parent) || !isObj(child)) return clone(child);
  if (profileId !== undefined) checkInheritedUnits(parent, child, profileId, path);
  const out: Obj = clone(parent);
  for (const [k, v] of Object.entries(child)) {
    if (v === null) delete out[k];
    else out[k] = k in out ? mergeInto(out[k], v, profileId, path + k + '.') : clone(v);
  }
  return out;
}

/** The child's meta is its own; only the sources add up, the child's replacing a parent's of the same id. */
function mergeMeta(parent: Obj, child: Obj): Obj {
  const sources = new Map<string, Obj>();
  for (const meta of [parent, child]) {
    if (meta.sources === undefined) continue;
    const id = String(meta.id ?? '?');
    if (!Array.isArray(meta.sources)) throw new ProfileError(id, [{ path: 'meta.sources', message: 'must be a list' }]);
    for (const [i, source] of meta.sources.entries()) {
      if (!isObj(source) || typeof source.id !== 'string') throw new ProfileError(id, [{ path: `meta.sources.${i}`, message: 'a source needs an id' }]);
      sources.set(source.id, clone(source));
    }
  }
  return { ...clone(child), sources: [...sources.values()] };
}

export function mergeProfiles(parent: unknown, child: unknown): Obj {
  const p = isObj(parent) ? parent : {}, c = isObj(child) ? child : {};
  const { meta: pm, ...pRest } = p, { meta: cm, ...cRest } = c;
  return { meta: mergeMeta(isObj(pm) ? pm : {}, isObj(cm) ? cm : {}), ...(mergeInto(pRest, cRest, isObj(cm) && typeof cm.id === 'string' ? cm.id : '?') as Obj) };
}

function scaled(values: unknown, unit: Unit): unknown {
  return Array.isArray(values) ? values.map((v) => scaled(v, unit)) : typeof values === 'number' ? toSI(values, unit) : values;
}

function normalize(x: unknown, path = ''): void {
  if (Array.isArray(x)) { x.forEach((value, index) => normalize(value, `${path}.${index}`)); return; }
  if (!isObj(x)) return;
  const unit = x.unit as Unit | undefined;
  if (unit && typeof x.v === 'number') {
    const expected = scalarUnit(path);
    x.v = scalarMagnitude(x.v, unit, expected);
    x.unit = expected;
  } else if (unit && siUnitOf(unit) !== unit) {
    for (const key of magnitudeKeys) if (key in x) x[key] = scaled(x[key], unit);
    if (isObj(x.rows)) x.rows = Object.fromEntries(Object.entries(x.rows).map(([k, r]) => [k, scaled(r, unit)]));
    x.unit = siUnitOf(unit);
  }
  if (isObj(x.units) && Array.isArray(x.rows)) {
    const u = x.units as { q: Unit; Q: Unit };
    for (const r of x.rows as Obj[]) {
      if (typeof r.q === 'number') r.q = toSI(r.q, u.q);
      if (typeof r.Q === 'number') r.Q = toSI(r.Q, u.Q);
    }
    x.units = { q: siUnitOf(u.q), Q: siUnitOf(u.Q) };
  }
  for (const [k, v] of Object.entries(x)) if (k !== 'meta') normalize(v, path ? `${path}.${k}` : k);
}

/** The profile's raw documents by `meta.id`. Two documents with the same id are an error. */
export function indexProfiles(docs: readonly unknown[]): Map<string, unknown> {
  const out = new Map<string, unknown>();
  for (const d of docs) {
    const id = isObj(d) && isObj(d.meta) ? d.meta.id : undefined;
    if (typeof id !== 'string') throw new ProfileError('?', [{ path: 'meta.id', message: 'required' }]);
    if (out.has(id)) throw new ProfileError(id, [{ path: 'meta.id', message: 'two profiles share this id' }]);
    out.set(id, d);
  }
  return out;
}

/** The profile with its `extends` chain applied, validated and in SI. Throws a `ProfileError` listing every issue. */
export function resolveProfile(id: string, docs: ReadonlyMap<string, unknown>): CodeProfile {
  const chain: unknown[] = [];
  const seen: string[] = [];
  for (let cur: string | undefined = id; cur !== undefined;) {
    if (seen.includes(cur)) throw new ProfileError(id, [{ path: 'meta.extends', message: `extends itself through ${[...seen, cur].join(' → ')}` }]);
    seen.push(cur);
    const doc = docs.get(cur);
    if (doc === undefined) throw new ProfileError(id, [{ path: 'meta.extends', message: `no profile "${cur}"` }]);
    chain.unshift(doc);
    const meta = isObj(doc) && isObj(doc.meta) ? doc.meta : {};
    cur = typeof meta.extends === 'string' ? meta.extends : undefined;
  }
  const merged = chain.slice(1).reduce<Obj>((acc, d) => mergeProfiles(acc, d), mergeProfiles({}, chain[0]));
  const issues = validateProfile(merged);
  if (issues.length) throw new ProfileError(id, issues);
  normalize(merged);
  return merged as unknown as CodeProfile;
}

/** The `extends` chain of a profile, itself first. */
export function chainOf(id: string, docs: ReadonlyMap<string, unknown>): string[] {
  const out: string[] = [];
  for (let cur: string | undefined = id; cur !== undefined && !out.includes(cur);) {
    out.push(cur);
    const doc = docs.get(cur);
    const meta = isObj(doc) && isObj(doc.meta) ? doc.meta : {};
    cur = typeof meta.extends === 'string' ? meta.extends : undefined;
  }
  return out;
}

const at = (doc: unknown, path: readonly string[]): unknown => path.reduce<unknown>((x, k) => (isObj(x) ? x[k] : undefined), doc);

/** The profile of the chain that writes the value at `path` (dot-separated): `id` for its own, an ancestor's for an inherited one. */
export function originOf(id: string, path: string, docs: ReadonlyMap<string, unknown>): string | undefined {
  const keys = path.split('.');
  return chainOf(id, docs).find((p) => at(docs.get(p), keys) !== undefined);
}

/** The values (objects with a cite) a profile's own document replaces in the profile it extends, as dot paths. */
export function replacedValues(id: string, docs: ReadonlyMap<string, unknown>): string[] {
  const [own, parent] = chainOf(id, docs);
  if (parent === undefined) return [];
  const out: string[] = [];
  const walk = (x: unknown, path: string[]) => {
    if (!isObj(x)) return;
    if (path.length && isObj(at(docs.get(parent), path)) && 'cite' in (at(docs.get(parent), path) as Obj)) { out.push(path.join('.')); return; }
    for (const [k, v] of Object.entries(x)) if (k !== 'meta') walk(v, [...path, k]);
  };
  walk(docs.get(own), []);
  return out;
}
