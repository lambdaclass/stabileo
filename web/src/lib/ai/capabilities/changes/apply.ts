import type { EngineMessage } from '../../../codes/message';
import { is3DWorkspace } from '../../../utils/workspace';
import { isPlainObject } from '../actions';
import { AiActionError } from '../limits';
import type { Json } from '../snapshot-json';
import { addLoads, addRow, addShell, addSupports, removeRows, setLoads, setRows, setShells, setSupports } from './apply-loads';
import { addMember, addNode, asData, removeMembers, removeNodes, replaceMembersBy, setMembers, setNodes } from './apply-members';
import {
  addGroup, addLink, addMaterial, addSection, addSpringLink, pickLinks, pickSpringLinks, removeLinks, removeUnused, setGroups, setMaterials, setProject, setSections, setSpringLinks,
} from './apply-project';
import { addFootings, addSoil, pickFootings, removeSoils, setFootings, setSoils } from './apply-foundations';
import { addCrane } from './crane';
import { combineLeftOut } from './combine-cases';
import type { Context } from './read-fields';
import { DEFAULT_GRADES, type EditAids, Refs } from './refs';
import {
  casesOf, combosOf, materialsInUse, pickLoads, pickMembers, pickNamed, pickNodes, pickShells, pickSupports, readWhere, sectionsInUse, soilsOf, type Where,
} from './select';
import { type Data, entries, idOf, keepIds, loadsOf, SHELLS } from './snap';
import { sweep, type Tally, tally } from './sweep';

export const VERBS = ['add', 'set', 'remove', 'replace'] as const;
export const ENTITIES = ['node', 'member', 'section', 'material', 'support', 'load', 'load_case', 'combination', 'shell', 'link', 'spring_link', 'footing', 'soil', 'group', 'crane', 'project'] as const;
/** Slabs, footings, their ground and cranes are of space models only. */
const SPACE_ONLY: ReadonlySet<Entity> = new Set<Entity>(['shell', 'footing', 'soil', 'crane']);
export const entitiesOf = (space: boolean): Entity[] => ENTITIES.filter((e) => space || !SPACE_ONLY.has(e));
export type Verb = (typeof VERBS)[number];
export type Entity = (typeof ENTITIES)[number];
export interface Change { do: Verb; what: Entity; where?: Where; data?: unknown }

/** What a replacement could not keep as it was, for the person to know. */
export interface EditNotes { lostLoads: number; fixedBases: number; movedNodes: number; /** Ties and crosses that hung from the trusses replaced. */ ties: number; tapered: number; plates: boolean; /** Load cases with loads that no combination takes. */ uncombined: string[]; crane: EngineMessage[] }
export interface EditDone { snapshot: Json; counts: Tally[]; notes: EditNotes }

export const MAX_CHANGES = 200;

interface Handler {
  add?(ctx: Context, where: Where | null, data: unknown, at: string): void;
  /** What where picks, for the changes that act on something there already. */
  pick?(ctx: Context, where: Where): readonly unknown[];
  set?(ctx: Context, picked: readonly never[], data: Data, at: string): void;
  remove?(ctx: Context, picked: readonly never[], at: string): void;
}

const drop = (ctx: Context, key: string, ids: readonly number[]) => { ctx.snap[key] = entries(ctx.snap, key).filter(([id]) => !ids.includes(id)); };

const HANDLERS: Readonly<Record<Entity, Handler>> = {
  node: { add: (c, _w, d, at) => addNode(c, asData(d, at), at), pick: (c, w) => pickNodes(c.snap, w), set: setNodes, remove: removeNodes },
  member: { add: (c, _w, d, at) => addMember(c, asData(d, at), at), pick: (c, w) => pickMembers(c.snap, w.ids ? { ...w, ids: w.ids.flatMap((id) => c.cuts.get(id) ?? [id]) } : w, c.space), set: setMembers, remove: removeMembers },
  section: {
    add: (c, _w, d) => addSection(c, d), pick: (c, w) => pickNamed(entries(c.snap, 'sections'), w, () => sectionsInUse(c.snap)),
    set: setSections, remove: (c, ids, at) => removeUnused(c, 'sections', ids, at),
  },
  material: {
    add: (c, _w, d) => addMaterial(c, d), pick: (c, w) => pickNamed(entries(c.snap, 'materials'), w, () => materialsInUse(c.snap)),
    set: setMaterials, remove: (c, ids, at) => removeUnused(c, 'materials', ids, at),
  },
  support: { add: (c, w, d, at) => addSupports(c, w, asData(d, at), at), pick: (c, w) => pickSupports(c.snap, w), set: setSupports, remove: (c, ids) => drop(c, 'supports', ids) },
  load: {
    add: (c, w, d, at) => addLoads(c, w, asData(d, at), at), pick: (c, w) => pickLoads(c.snap, w, c.space), set: setLoads,
    remove: (c, picked) => { const gone = new Set<unknown>(picked); c.snap.loads = loadsOf(c.snap).filter((l) => !gone.has(l)); },
  },
  load_case: {
    add: (c, _w, d, at) => addRow(c, 'loadCases', asData(d, at), at), pick: (c, w) => pickNamed(casesOf(c.snap), w, () => new Set(loadsOf(c.snap).map((l) => idOf(l.data.caseId ?? 1)))),
    set: (c, ids, d, at) => setRows(c, 'loadCases', ids, d, at), remove: (c, ids, at) => removeRows(c, 'loadCases', ids, at),
  },
  combination: {
    add: (c, _w, d, at) => addRow(c, 'combinations', asData(d, at), at), pick: (c, w) => pickNamed(combosOf(c.snap), w, () => new Set()),
    set: (c, ids, d, at) => setRows(c, 'combinations', ids, d, at), remove: (c, ids, at) => removeRows(c, 'combinations', ids, at),
  },
  shell: {
    add: (c, _w, d, at) => addShell(c, asData(d, at), at), pick: (c, w) => pickShells(c.snap, w), set: setShells,
    remove: (c, picked) => { for (const key of SHELLS) drop(c, key, (picked as ReadonlyArray<{ key: string; id: number }>).filter((s) => s.key === key).map((s) => s.id)); },
  },
  link: { add: (c, _w, d, at) => addLink(c, asData(d, at), at), pick: pickLinks, remove: removeLinks },
  spring_link: { add: (c, _w, d, at) => addSpringLink(c, asData(d, at), at), pick: pickSpringLinks, set: setSpringLinks, remove: (c, ids) => drop(c, 'connectors', ids) },
  footing: { add: (c, w, d, at) => addFootings(c, w, asData(d, at), at), pick: pickFootings, set: setFootings, remove: (c, ids) => drop(c, 'footings', ids) },
  soil: { add: (c, _w, d, at) => addSoil(c, asData(d, at), at), pick: (c, w) => pickNamed(soilsOf(c.snap), w, () => new Set(entries(c.snap, 'footings').map(([, f]) => idOf(f.soilProfileId)))), set: setSoils, remove: removeSoils },
  group: { add: (c, w, d, at) => addGroup(c, w, asData(d, at), at), pick: (c, w) => pickNamed(entries(c.snap, 'groups'), w, () => new Set()), set: setGroups, remove: (c, ids) => drop(c, 'groups', ids) },
  crane: { add: (c, _w, d, at) => { c.crane.push(...addCrane(c, asData(d, at), at)); } },
  project: { set: (c, _picked, d, at) => setProject(c, d, at) },
};

export const verbsOf = (what: Entity): Verb[] => VERBS.filter((v) => (v === 'replace' ? what === 'member' : HANDLERS[what][v] !== undefined));

/** An object some models write as text inside their call. */
function fromText(v: unknown): unknown {
  if (typeof v !== 'string' || !/^\s*[[{]/.test(v)) return v;
  try { return JSON.parse(v); } catch { return v; }
}

function readChange(given: unknown, k: number): Change {
  const at = `changes[${k}]`, raw = fromText(given);
  if (!isPlainObject(raw)) throw new AiActionError(`${at} must be an object {do, what, where, data}`);
  const unknown = Object.keys(raw).filter((key) => !['do', 'what', 'where', 'data'].includes(key));
  if (unknown.length) throw new AiActionError(`${at} has no ${unknown.join(', ')}; it takes do, what, where and data`);
  if (!(ENTITIES as readonly unknown[]).includes(raw.what)) throw new AiActionError(`${at}.what must be one of ${ENTITIES.join(', ')}`);
  const what = raw.what as Entity;
  if (!(verbsOf(what) as readonly unknown[]).includes(raw.do)) throw new AiActionError(`${at}.do must be one of ${verbsOf(what).join(', ')} for a ${what}`);
  return { do: raw.do as Verb, what, ...(raw.where !== undefined ? { where: readWhere(fromText(raw.where), `${at}.where`) } : {}), ...(raw.data !== undefined ? { data: fromText(raw.data) } : {}) };
}

function applyOne(ctx: Context, c: Change, k: number, notes: EditNotes): void {
  const at = `changes[${k}].data`, handler = HANDLERS[c.what];
  if (c.do === 'add') {
    if (c.data === undefined) throw new AiActionError(`changes[${k}] needs data`);
    for (const [i, one] of (Array.isArray(c.data) ? c.data : [c.data]).entries()) handler.add!(ctx, c.where ?? null, one, Array.isArray(c.data) ? `${at}[${i}]` : at);
    return;
  }
  if (c.what === 'project') { setProject(ctx, asData(c.data, at), at); return; }
  if (!c.where) throw new AiActionError(`changes[${k}] needs where: which ${c.what} to ${c.do}; {} means all of them`);
  const picked = handler.pick!(ctx, c.where);
  if (!picked.length) throw new AiActionError(`changes[${k}].where matches no ${c.what}: ${JSON.stringify(c.where)}. ${hint(ctx, c)}`);
  if (c.do === 'remove') { handler.remove!(ctx, picked as never, at); return; }
  if (c.do === 'replace') {
    const done = replaceMembersBy(ctx, picked as number[], asData(c.data, at), at);
    for (const k of ['lostLoads', 'fixedBases', 'movedNodes', 'ties'] as const) notes[k] += done[k];
    return;
  }
  const data = asData(c.data, at);
  if (!Object.keys(data).length) throw new AiActionError(`${at} says nothing to change`);
  handler.set!(ctx, picked as never, data, at);
}

/** The names there are, for a where that named none of them. */
function hint(ctx: Context, c: Change): string {
  const names = (rows: ReadonlyArray<readonly [number, Data]>) => [...new Set(rows.map(([id, d]) => String(d.name ?? id)))].slice(0, 40).join(', ') || 'none';
  const w = c.where!;
  if (w.section !== undefined || c.what === 'section') return `The model's sections: ${names(entries(ctx.snap, 'sections'))}`;
  if (w.material !== undefined || c.what === 'material') return `The model's materials: ${names(entries(ctx.snap, 'materials'))}`;
  if (w.group !== undefined || c.what === 'group') return `The model's groups: ${names(entries(ctx.snap, 'groups'))}`;
  if (w.case !== undefined || c.what === 'load_case') return `The model's load cases: ${names(casesOf(ctx.snap))}`;
  if (c.what === 'combination') return `The model's combinations: ${names(combosOf(ctx.snap))}`;
  return 'Every criterion given must hold at once; leave out the ones that are not needed';
}

const NEXT: Readonly<Record<string, string>> = { nodes: 'node', materials: 'material', sections: 'section', elements: 'element', supports: 'support', connectors: 'connector', groups: 'group', footings: 'footing' };
function bumpNextIds(snap: Json): void {
  const next: Data = isPlainObject(snap.nextId) ? { ...snap.nextId } : {};
  const raise = (name: string, ids: number[]) => { next[name] = Math.max(Number(next[name] ?? 1), ...ids.map((id) => id + 1)); };
  for (const [key, name] of Object.entries(NEXT)) if (snap[key] !== undefined) raise(name, entries(snap, key).map(([id]) => id));
  const shells = SHELLS.flatMap((key) => (snap[key] === undefined ? [] : entries(snap, key).map(([id]) => id)));
  if (shells.length) { raise('quad', shells); raise('plate', shells); }
  raise('load', loadsOf(snap).map((l) => idOf(l.data.id)));
  if (soilsOf(snap).length) raise('soilProfile', soilsOf(snap).map(([id]) => id));
  raise('loadCase', casesOf(snap).map(([id]) => id));
  raise('combination', combosOf(snap).map(([id]) => id));
  snap.nextId = next;
}

export const editContext = (snap: Json, aids: EditAids = DEFAULT_GRADES): Context =>
  ({ snap, refs: new Refs(snap, aids), space: is3DWorkspace(String(snap.analysisMode ?? '')), leftHand: aids.leftHand ?? false, tapered: { runs: 0, plates: false }, cuts: new Map(), crane: [], ...(aids.basis ? { basis: aids.basis } : {}) });

/** The changes, one after another on a copy of the model, then what they left behind taken out. */
export function applyChanges(snapshot: Json, changes: readonly unknown[], aids: EditAids = DEFAULT_GRADES): EditDone {
  if (changes.length > MAX_CHANGES) throw new AiActionError(`an edit has at most ${MAX_CHANGES} changes; where picks many at once`);
  const snap = structuredClone(snapshot);
  const present = new Set(Object.keys(snap));
  const ctx = editContext(snap, aids);
  const notes: EditNotes = { lostLoads: 0, fixedBases: 0, movedNodes: 0, ties: 0, tapered: 0, plates: false, uncombined: [], crane: [] };
  changes.map(readChange).forEach((c, k) => {
    if (!ctx.space && SPACE_ONLY.has(c.what)) throw new AiActionError(`changes[${k}]: a ${c.what} is for 3D models; this one is 2D`);
    keepIds(snap, { loadCases: casesOf(snap).map(([id]) => id), combinations: combosOf(snap).map(([id]) => id), soils: soilsOf(snap).map(([id]) => id) });
    applyOne(ctx, c, k, notes);
  });
  Object.assign(notes, { tapered: ctx.tapered.runs, plates: ctx.tapered.plates, crane: ctx.crane });
  sweep(snap, snapshot);
  notes.uncombined = combineLeftOut(snap, snapshot, aids.basis);
  bumpNextIds(snap);
  for (const key of Object.keys(snap)) if (!present.has(key) && Array.isArray(snap[key]) && (snap[key] as unknown[]).length === 0) delete snap[key];
  return { snapshot: snap, counts: tally(snapshot, snap), notes };
}
