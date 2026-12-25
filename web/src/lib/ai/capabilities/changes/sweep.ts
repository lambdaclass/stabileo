import { AiActionError } from '../limits';
import type { Json } from '../snapshot-json';
import { casesOf, combosOf, soilsOf } from './select';
import { type Data, entries, idOf, type LoadEntry, loadsOf, SHELLS } from './snap';

export type EntityKind = 'node' | 'member' | 'shell' | 'section' | 'material' | 'support' | 'load' | 'loadCase' | 'combination' | 'link' | 'footing' | 'soil' | 'group';
export interface Tally { kind: EntityKind; added: number; changed: number; removed: number }

const linkNodes = (k: Data): number[] => [k.masterNode, k.slaveNode, k.nodeI, k.nodeJ, ...((k.slaveNodes as unknown[]) ?? []), ...((k.terms as Data[]) ?? []).map((t) => t.nodeId)].filter((n) => n !== undefined).map(idOf);
const constraintsOf = (snap: Json): Data[] => (Array.isArray(snap.constraints) ? (snap.constraints as Data[]) : []);

/** The nodes something is built on: a member, a shell or a link. */
function builtOn(snap: Json): Set<number> {
  const out = new Set<number>();
  for (const [, e] of entries(snap, 'elements')) { out.add(idOf(e.nodeI)); out.add(idOf(e.nodeJ)); }
  for (const key of SHELLS) for (const [, s] of entries(snap, key)) for (const n of s.nodes as number[]) out.add(n);
  for (const [, k] of entries(snap, 'connectors')) for (const n of linkNodes(k)) out.add(n);
  for (const k of constraintsOf(snap)) for (const n of linkNodes(k)) out.add(n);
  return out;
}

const without = (before: Json, now: Json, key: string): Set<number> => {
  const have = new Set(entries(now, key).map(([id]) => id));
  return new Set(entries(before, key).map(([id]) => id).filter((id) => !have.has(id)));
};

/**
 * What the edit left behind, taken out: whatever stood on something it removed, and the nodes only
 * its removed members held. A node it added and joined to nothing is a mistake of the request.
 */
export function sweep(snap: Json, before: Json): void {
  const members = without(before, snap, 'elements'), shells = new Set(SHELLS.flatMap((k) => [...without(before, snap, k)]));
  let nodes = without(before, snap, 'nodes');
  const alive = new Set(entries(snap, 'nodes').map(([id]) => id));

  snap.elements = entries(snap, 'elements').filter(([id, e]) => { const ok = !nodes.has(idOf(e.nodeI)) && !nodes.has(idOf(e.nodeJ)); if (!ok) members.add(id); return ok; });
  for (const key of SHELLS) if (snap[key] !== undefined) snap[key] = entries(snap, key).filter(([id, s]) => { const ok = !(s.nodes as number[]).some((n) => nodes.has(n)); if (!ok) shells.add(id); return ok; });

  const used = builtOn(snap), once = builtOn(before), were = new Set(entries(before, 'nodes').map(([id]) => id));
  const lone = [...alive].filter((n) => !used.has(n));
  const loose = lone.filter((n) => !were.has(n));
  if (loose.length) throw new AiActionError(`nodes ${loose.slice(0, 24).join(', ')} are new and join nothing; every new node needs a member, a shell or a link`);
  const orphans = new Set(lone.filter((n) => once.has(n)));
  if (orphans.size) snap.nodes = entries(snap, 'nodes').filter(([id]) => !orphans.has(id));
  nodes = new Set([...nodes, ...orphans]);

  if (nodes.size) {
    if (snap.connectors !== undefined) snap.connectors = entries(snap, 'connectors').filter(([, k]) => !linkNodes(k).some((n) => nodes.has(n)));
    if (snap.constraints !== undefined) snap.constraints = constraintsOf(snap).filter((k) => !linkNodes(k).some((n) => nodes.has(n)));
    if (snap.footings !== undefined) snap.footings = entries(snap, 'footings').filter(([, x]) => !nodes.has(idOf(x.nodeId)));
    snap.supports = entries(snap, 'supports').filter(([, s]) => !nodes.has(idOf(s.nodeId)));
  }
  const cases = new Set(casesOf(before).map(([id]) => id));
  for (const [id] of casesOf(snap)) cases.delete(id);
  if (nodes.size || members.size || shells.size || cases.size) {
    snap.loads = loadsOf(snap).filter(({ data: d }) => !(d.nodeId !== undefined && nodes.has(idOf(d.nodeId))) && !(d.elementId !== undefined && members.has(idOf(d.elementId)))
      && !(d.quadId !== undefined && shells.has(idOf(d.quadId))) && !cases.has(idOf(d.caseId ?? 1)));
  }
  forgetMembers(snap, { nodes, elements: members, quads: shells, plates: shells });
  if (cases.size) forgetCases(snap, cases);
  const combos = new Set(combosOf(before).map(([id]) => id));
  for (const [id] of combosOf(snap)) combos.delete(id);
  const scopes = snap.resultScopes as { active?: number[]; envelopes?: Array<{ comboIds: number[] }> } | undefined;
  if (combos.size && scopes) {
    if (scopes.active) scopes.active = scopes.active.filter((id) => !combos.has(id));
    for (const e of scopes.envelopes ?? []) e.comboIds = e.comboIds.filter((id) => !combos.has(id));
  }
}

function forgetMembers(snap: Json, gone: Record<'nodes' | 'elements' | 'quads' | 'plates', Set<number>>): void {
  if (snap.groups !== undefined) {
    snap.groups = entries(snap, 'groups').filter(([, g]) => {
      const m = (g.members ?? {}) as Record<string, number[]>;
      let had = 0, left = 0;
      for (const key of ['nodes', 'elements', 'quads', 'plates'] as const) {
        if (!Array.isArray(m[key])) continue;
        had += m[key]!.length;
        m[key] = m[key]!.filter((id) => !gone[key].has(id));
        left += m[key]!.length;
      }
      return had === 0 || left > 0;
    });
  }
  const limits = snap.deflectionLimits as { rules: Array<{ scope: { kind: string; ids?: number[] } }> } | undefined;
  if (limits?.rules) limits.rules = limits.rules.filter((r) => { if (r.scope.kind !== 'members') return true; r.scope.ids = (r.scope.ids ?? []).filter((id) => !gone.elements.has(id)); return r.scope.ids.length > 0; });
  const weights = (snap.analysis as { selfWeight?: Array<{ elements?: number[] }> } | undefined)?.selfWeight;
  if (weights) (snap.analysis as Data).selfWeight = weights.filter((r) => { if (!r.elements) return true; r.elements = r.elements.filter((id) => !gone.elements.has(id)); return r.elements.length > 0; });
}

function forgetCases(snap: Json, gone: ReadonlySet<number>): void {
  const keep = (f: { caseId: number }) => !gone.has(f.caseId);
  for (const [, c] of combosOf(snap)) c.factors = (c.factors as Array<{ caseId: number }>).filter(keep);
  for (const [, c] of casesOf(snap)) if (Array.isArray(c.includes)) c.includes = (c.includes as Array<{ caseId: number }>).filter(keep);
  const mass = snap.massSource as { factors?: Array<{ caseId: number }> } | undefined;
  if (mass?.factors) mass.factors = mass.factors.filter(keep);
  const analysis = snap.analysis as { selfWeight?: Array<{ caseId: number }> } | undefined;
  if (analysis?.selfWeight) analysis.selfWeight = analysis.selfWeight.filter(keep);
  if (snap.groups !== undefined) snap.groups = entries(snap, 'groups').filter(([, g]) => { const id = (g.data as { caseId?: number } | undefined)?.caseId; return id === undefined || !gone.has(id); });
}

const rowsOf: Readonly<Record<EntityKind, (snap: Json) => ReadonlyArray<readonly [string | number, unknown]>>> = {
  node: (s) => entries(s, 'nodes'), member: (s) => entries(s, 'elements'), shell: (s) => SHELLS.flatMap((k) => entries(s, k)),
  section: (s) => entries(s, 'sections'), material: (s) => entries(s, 'materials'), support: (s) => entries(s, 'supports'),
  load: (s) => loadsOf(s).map((l: LoadEntry) => [idOf(l.data.id), l]), loadCase: casesOf, combination: combosOf,
  link: (s) => [...entries(s, 'connectors').map(([id, k]) => [`c${id}`, k] as const), ...constraintsOf(s).map((k) => [JSON.stringify(k), k] as const)],
  footing: (s) => entries(s, 'footings'), soil: soilsOf, group: (s) => entries(s, 'groups'),
};

/** What the edit did to each kind of thing, counted on the model before and after it. */
export function tally(before: Json, after: Json): Tally[] {
  return (Object.keys(rowsOf) as EntityKind[]).flatMap((kind) => {
    const was = new Map(rowsOf[kind](before)), now = new Map(rowsOf[kind](after));
    let added = 0, changed = 0;
    for (const [id, d] of now) {
      if (!was.has(id)) added++;
      else if (was.get(id) !== d && JSON.stringify(was.get(id)) !== JSON.stringify(d)) changed++;
    }
    const removed = [...was.keys()].filter((id) => !now.has(id)).length;
    return added || changed || removed ? [{ kind, added, changed, removed }] : [];
  });
}
