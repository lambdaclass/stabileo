import { emitModel, defaultProfileSpec, type GeneratedModel } from '../../engine/generators/emit';
import { MEMBER_ROLES, type MemberRole } from '../../engine/generators/member-roles';
import type { Topology } from '../../engine/generators/truss-topology';

/**
 * The struts that hold the bottom chords along the building, in compression as much as in tension.
 * A rolled section the checks read whole (a tube's tension is CIRSOC 302's, which the app does not
 * carry), stocky enough for a bay: HEA 120 is about L/200 over 6 m.
 */
export const TIE_PROFILE = 'HEA 120';
/** The longest a bottom chord is left unbraced out of its plane, m. */
export const TIE_SPACING_M = 6;

type Json = GeneratedModel['json'];

/** A catalogue tube as the generator writes a section, so the steel checks read it as theirs. */
function tieSection(id: number): Json['sections'][number] {
  return catalogueSection(id, TIE_PROFILE);
}

/** A catalogue profile as the generator writes its section. */
export function catalogueSection(id: number, profile: string): Json['sections'][number] {
  const counts = Object.fromEntries(MEMBER_ROLES.map((r) => [r, r === 'beam' ? 1 : 0])) as Record<MemberRole, number>;
  const t: Topology = {
    nodes: [{ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }] as Topology['nodes'],
    members: [{ a: 0, b: 1, role: 'beam', type: 'truss' }],
    supports: [], counts, totalLengthM: 1, slopePercent: null, assumptions: [],
  };
  const s = emitModel(t, { name: '', profiles: { beam: defaultProfileSpec(profile) } }).json.sections[0]!;
  return { ...s, id };
}

/**
 * The bottom chords of a shed's trusses held along the building, as one is built: a line of struts
 * from truss to truss at panel points no more than `TIE_SPACING_M` apart, each line anchored by the
 * crosses between trusses in the braced bays. Without them a bottom chord spans the whole width out
 * of its plane, and under wind uplift it is the compressed one.
 */
export function withChordTies(input: Json, t: Topology, clearHeight: number): Json {
  const json = eaveBracesToBearing(input, t, clearHeight);
  const role = new Map(json.elements.map((e, k) => [e.id, t.members[k]?.role]));
  const at = new Map(json.nodes.map((n) => [n.id, n]));
  const purlinNodes = json.elements.filter((e) => role.get(e.id) === 'purlin').flatMap((e) => [at.get(e.nodeI)!, at.get(e.nodeJ)!]);
  if (!purlinNodes.length) return json;
  const frames = [...new Set(purlinNodes.map((n) => +n.y.toFixed(4)))].sort((a, b) => a - b);
  const stations = [...new Set(purlinNodes.map((n) => +n.x.toFixed(4)))].sort((a, b) => a - b);
  if (frames.length < 2 || stations.length < 3) return json;
  const trussNodes = new Set(json.elements.filter((e) => ['chord', 'post', 'diagonal'].includes(role.get(e.id) ?? '')).flatMap((e) => [e.nodeI, e.nodeJ]));
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-4;
  const topAt = (x: number, y: number) => purlinNodes.find((n) => near(n.x, x) && near(n.y, y));
  const bottomAt = (x: number, y: number) => {
    const top = topAt(x, y);
    if (!top) return undefined;
    const below = json.nodes.filter((n) => trussNodes.has(n.id) && near(n.x, x) && near(n.y, y) && n.z < top.z - 0.05);
    return below.length ? below.reduce((lo, n) => (n.z < lo.z ? n : lo)) : undefined;
  };
  const ends = new Set(json.elements.map((e) => `${Math.min(e.nodeI, e.nodeJ)}-${Math.max(e.nodeI, e.nodeJ)}`));
  const linked = (a: number, b: number) => ends.has(`${Math.min(a, b)}-${Math.max(a, b)}`);

  // Interior panel points with a bottom chord node on every truss, the tie lines among them.
  const usable = stations.slice(1, -1).filter((x) => frames.every((y) => bottomAt(x, y)));
  if (!usable.length) return json;
  const span = stations.at(-1)! - stations[0]!;
  const lines = Math.max(1, Math.ceil(span / TIE_SPACING_M) - 1);
  const chosen = new Set<number>();
  for (let k = 1; k <= lines; k++) {
    const target = stations[0]! + (span * k) / (lines + 1);
    chosen.add(usable.reduce((best, x) => (Math.abs(x - target) < Math.abs(best - target) ? x : best)));
  }

  // The braced bays: those whose bracing already ties a truss's top chord to the next one's bottom chord.
  const braceEnds = json.elements.filter((e) => role.get(e.id) === 'bracing').map((e) => [at.get(e.nodeI)!, at.get(e.nodeJ)!] as const);
  const bracedBays = frames.slice(1).map((_, f) => f).filter((f) => braceEnds.some(([a, b]) => {
    const ys = [a.y, b.y].sort((p, q) => p - q);
    return near(ys[0]!, frames[f]!) && near(ys[1]!, frames[f + 1]!) && near(a.x, b.x) && Math.abs(a.z - b.z) > 0.05;
  }));
  const bays = bracedBays.length ? bracedBays : [0, frames.length - 2];

  const braceSection = json.elements.find((e) => role.get(e.id) === 'bracing')?.sectionId;
  const sectionId = Math.max(0, ...json.sections.map((s) => s.id)) + 1;
  let nextId = Math.max(0, ...json.elements.map((e) => e.id)) + 1;
  const added: Json['elements'] = [];
  const add = (a: number, b: number, sid: number, tensionOnly: boolean) => {
    if (linked(a, b)) return;
    ends.add(`${Math.min(a, b)}-${Math.max(a, b)}`);
    added.push({ id: nextId++, type: 'truss', nodeI: a, nodeJ: b, materialId: 1, sectionId: sid, ...(tensionOnly ? { behaviour: 'tensionOnly' as const } : {}) });
  };
  for (const x of chosen) {
    for (let f = 0; f + 1 < frames.length; f++) {
      const a = bottomAt(x, frames[f]!)!, b = bottomAt(x, frames[f + 1]!)!;
      add(a.id, b.id, sectionId, false);
      if (braceSection === undefined || !bays.includes(f)) continue;
      const ta = topAt(x, frames[f]!)!, tb = topAt(x, frames[f + 1]!)!;
      add(ta.id, b.id, braceSection, true);
      add(a.id, tb.id, braceSection, true);
    }
  }
  if (!added.some((e) => e.sectionId === sectionId)) return json;
  const elements = [...json.elements, ...added], sections = [...json.sections, tieSection(sectionId)];
  if (frames.length > 2) return { ...json, sections, elements };
  // With one bay, the roof's weight slackens every tension-only cross at once and nothing holds the
  // tops of the trusses along the building: the middle cross is of struts.
  const middle = (stations[0]! + stations.at(-1)!) / 2, x = [...chosen].reduce((best, v) => (Math.abs(v - middle) < Math.abs(best - middle) ? v : best));
  const [y0, y1] = [frames[0]!, frames[1]!], pair = (a: number, b: number) => `${Math.min(a, b)}-${Math.max(a, b)}`;
  const stiff = new Set([pair(topAt(x, y0)!.id, bottomAt(x, y1)!.id), pair(bottomAt(x, y0)!.id, topAt(x, y1)!.id)]);
  return { ...json, sections, elements: elements.map((e) => {
    if (!stiff.has(pair(e.nodeI, e.nodeJ))) return e;
    const { behaviour: _slack, ...strut } = e;
    return { ...strut, sectionId };
  }) };
}

/**
 * The generator's brace between trusses at an eave runs from the top chord down to the lowest node
 * under the next truss's end, which over a column is its foot: a diagonal the whole wall high,
 * beside the wall's own bracing. Built, it ends at the column head, the bearing it is there to reach.
 */
export function eaveBracesToBearing(json: Json, t: Topology, clearHeight: number): Json {
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-4;
  const at = new Map(json.nodes.map((n) => [n.id, n]));
  const headAt = (x: number, y: number, below: number) => json.nodes.filter((n) => near(n.x, x) && near(n.y, y) && n.z > clearHeight - 1e-4 && n.z < below - 0.05).reduce<Json['nodes'][number] | undefined>((top, n) => (top && top.z > n.z ? top : n), undefined);
  let changed = false;
  const elements = json.elements.map((e, k) => {
    if (t.members[k]?.role !== 'bracing') return e;
    const a = at.get(e.nodeI)!, b = at.get(e.nodeJ)!;
    if (!near(a.x, b.x) || near(a.y, b.y)) return e;
    const [low, high] = a.z < b.z ? [a, b] : [b, a];
    if (low.z > 1e-4 || high.z <= clearHeight + 0.05) return e;
    const head = headAt(low.x, low.y, high.z);
    if (!head) return e;
    changed = true;
    return low === a ? { ...e, nodeI: head.id } : { ...e, nodeJ: head.id };
  });
  return changed ? { ...json, elements } : json;
}

/**
 * A latticed column's chords, posts and diagonals as sections of their own. The generator gives a
 * section per role, so a column's chord and the truss's chord were one section, sized together for
 * the worse of a column's compression and a truss's: each now goes its own way. A column member is
 * one that reaches below the truss's bearing.
 */
export function ownColumnSections(json: Json, t: Topology, clearHeight: number): Json {
  const at = new Map(json.nodes.map((n) => [n.id, n]));
  const below = (e: Json['elements'][number]) => Math.min(at.get(e.nodeI)!.z, at.get(e.nodeJ)!.z) < clearHeight - 1e-3;
  const lattice = new Set(['chord', 'post', 'diagonal']);
  const columnOf = new Map<number, number>();
  let nextId = Math.max(0, ...json.sections.map((s) => s.id)) + 1;
  const added: Json['sections'] = [];
  const elements = json.elements.map((e, k) => {
    const role = t.members[k]?.role;
    if (!role || !lattice.has(role) || !(below(e) || t.members[k]?.ofColumn)) return e;
    let id = columnOf.get(e.sectionId);
    if (id === undefined) {
      const own = json.sections.find((s) => s.id === e.sectionId)!;
      id = nextId++;
      columnOf.set(e.sectionId, id);
      added.push({ ...own, id });
    }
    return { ...e, sectionId: id };
  });
  return added.length ? { ...json, sections: [...json.sections, ...added], elements } : json;
}

/**
 * A truss's bottom chord as a section of its own, apart from the top chord: one carries the roof's
 * compression held at every purlin, the other the uplift's held only at the tie lines, and a shared
 * section is sized for the worse of both. A chord member is a bottom one where another chord of
 * its truss runs above it. It takes `profile` when given, else the top chord's.
 */
export function ownBottomChordSections(json: Json, t: Topology, clearHeight: number, profile?: string): Json {
  const bottom = bottomChords(json, t, clearHeight);
  if (!bottom.size) return json;
  let nextId = Math.max(0, ...json.sections.map((s) => s.id)) + 1;
  const own = new Map<number, number>();
  const added: Json['sections'] = [];
  const elements = json.elements.map((e) => {
    if (!bottom.has(e.id)) return e;
    let id = own.get(e.sectionId);
    if (id === undefined) {
      id = nextId++;
      own.set(e.sectionId, id);
      added.push(profile ? catalogueSection(id, profile) : { ...json.sections.find((s) => s.id === e.sectionId)!, id });
    }
    return { ...e, sectionId: id };
  });
  return { ...json, sections: [...json.sections, ...added], elements };
}

/** A lone truss's bottom chord held out of plane at every second node, or at its bearings only, as its buckling length there. */
export function heldBottomChord(json: Json, t: Topology, held?: 'every2' | 'supports'): Json {
  if (!held) return json;
  const bottom = bottomChords(json, t, 0), at = new Map(json.nodes.map((n) => [n.id, n]));
  const xs = json.nodes.map((n) => n.x), span = Math.max(...xs) - Math.min(...xs);
  return { ...json, elements: json.elements.map((e) => {
    if (!bottom.has(e.id)) return e;
    const a = at.get(e.nodeI)!, b = at.get(e.nodeJ)!, panel = Math.hypot(b.x - a.x, b.z - a.z);
    return { ...e, bracing: { ...(e as { bracing?: object }).bracing, Ly: held === 'supports' ? span : Math.min(span, 2 * panel) } };
  }) };
}

function bottomChords(json: Json, t: Topology, clearHeight: number): Set<number> {
  const at = new Map(json.nodes.map((n) => [n.id, n]));
  const chords = json.elements.flatMap((e, k) => {
    if (t.members[k]?.role !== 'chord') return [];
    const a = at.get(e.nodeI)!, b = at.get(e.nodeJ)!;
    if (Math.min(a.z, b.z) < clearHeight - 1e-3 || Math.abs(a.y - b.y) > 1e-4 || Math.abs(a.x - b.x) < 1e-4) return [];
    return [{ e, a, b }];
  });
  const zAt = (c: (typeof chords)[number], x: number) => {
    const s = (x - c.a.x) / (c.b.x - c.a.x);
    return s < -1e-6 || s > 1 + 1e-6 ? null : c.a.z + s * (c.b.z - c.a.z);
  };
  const bottom = new Set<number>();
  for (const c of chords) {
    const x = (c.a.x + c.b.x) / 2, z = (c.a.z + c.b.z) / 2;
    if (chords.some((o) => o !== c && Math.abs(o.a.y - c.a.y) < 1e-4 && (zAt(o, x) ?? -Infinity) > z + 0.05)) bottom.add(c.e.id);
  }
  return bottom;
}
