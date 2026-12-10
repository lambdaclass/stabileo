/**
 * The engineer's own library of joints: a study saved as a template, its members numbered from one
 * at the origin, apart from the model it was taken from, with its connections, operations,
 * steel, settings and combinations, kept in the browser. A template starts a study as the
 * catalogue's do.
 */
import type { Connection } from './connections';
import type { Operation } from './operations';
import { readStudy, type JointStudy } from './study';

export interface SavedJoint {
  id: string;
  name: string;
  /** When it was saved, ISO. */
  saved: string;
  study: Omit<JointStudy, 'id' | 'name' | 'source'>;
}

const KEY = 'stabileo-joint-library';

/** The study as a template: members renumbered from one in the order they are listed, every reference to them with them, and nothing tied to a model. */
export function toTemplate(study: JointStudy): SavedJoint['study'] {
  const ids = new Map(study.members.map((m, k) => [m.id, k + 1]));
  const to = (id: number) => ids.get(id) ?? id;
  const members = study.members.map(({ part: _part, ...m }) => ({ ...m, id: to(m.id) }));
  const connections = study.connections.map((c) => {
    const next = { ...c, member: to(c.member) } as Connection & { to?: number; members?: { id: number }[] };
    if ('to' in c && typeof c.to === 'number') next.to = to(c.to);
    if (c.kind === 'trussNode') (next as Extract<Connection, { kind: 'trussNode' }>).members = c.members.map((m) => ({ ...m, id: to(m.id) }));
    return next as Connection;
  });
  const plate = (part: string) => part.replace(/~(\d+)$/, (_, id: string) => `~${to(Number(id))}`);
  const operations = (study.operations ?? []).map((o): Operation => (o.kind === 'opening' || o.kind === 'trim' ? { ...o, part: plate(o.part) } : { ...o, member: to(o.member) }));
  const cases = study.cases.map((c) => ({ ...c, forces: Object.fromEntries(Object.entries(c.forces).map(([id, f]) => [String(to(Number(id))), f])) }));
  const { id: _id, name: _name, source: _source, gallery: _gallery, ...rest } = study;
  return { ...rest, origin: [0, 0, 0], members, connections, cases, ...(operations.length ? { operations } : { operations: undefined }) };
}

/** A study from a template, with the id and name given. */
export function fromTemplate(saved: SavedJoint, id: number, name: string): JointStudy | null {
  return readStudy({ ...saved.study, id, name, source: null });
}

export function readLibrary(storage: Pick<Storage, 'getItem'> | null = globalThis.localStorage ?? null): SavedJoint[] {
  try {
    const raw = storage?.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    if (!Array.isArray(list)) return [];
    return list.filter((s): s is SavedJoint => !!s && typeof s === 'object' && typeof s.id === 'string' && typeof s.name === 'string' && !!s.study && readStudy({ ...s.study, id: 1, name: s.name, source: null }) !== null);
  } catch { return []; }
}

function write(list: SavedJoint[], storage: Pick<Storage, 'setItem'> | null) {
  try { storage?.setItem(KEY, JSON.stringify(list)); } catch { /* storage full or off: the library stays as it was */ }
}

/** Save `study` as a template named `name`, replacing one of the same name. */
export function saveTemplate(study: JointStudy, name: string, storage: Storage | null = globalThis.localStorage ?? null, now = new Date()): SavedJoint {
  const entry: SavedJoint = { id: `${now.getTime().toString(36)}-${Math.round(Math.random() * 1e6).toString(36)}`, name: name.trim() || study.name, saved: now.toISOString(), study: toTemplate(study) };
  const list = readLibrary(storage).filter((s) => s.name !== entry.name);
  write([entry, ...list], storage);
  return entry;
}

export function removeTemplate(id: string, storage: Storage | null = globalThis.localStorage ?? null): void {
  write(readLibrary(storage).filter((s) => s.id !== id), storage);
}
