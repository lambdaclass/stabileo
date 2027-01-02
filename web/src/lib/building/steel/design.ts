import { jointCode, jointCombinations } from '../../store/steel-demand-basis';
import { activeResultSet3D, designCombinationsWithheld } from '../../store/active-results';
import { resolveConcreteProperties } from '../../store/concrete-properties';
import { jointDesignStore } from '../../store/joint-design.svelte';
import { modelStore } from '../../store';
import { tensionStrength } from '../../connection/connecting-elements';
import { holeOf } from '../../connection/typology/shared';
import { sizeTypology, type JointMember, type JointSection, type Typology, type TypologyContext, type TypologyDesign } from '../../connection/typology';

interface EndForces { N: number; V: number; M: number; Mw: number }
type Ends = Map<number, [EndForces, EndForces]>;
let read: { of: unknown; ends: Ends | null } | null = null;

/** The largest end forces of every member over the combinations, as the joints are designed for; null without results, and where no combination loads anything. */
export function forces(): Ends | null {
  if (designCombinationsWithheld()) return null;
  const perCombo = jointCombinations();
  if (!perCombo) return null;
  const single = perCombo.size ? null : activeResultSet3D(), of = perCombo.size ? perCombo : single;
  if (!of) return null;
  if (read?.of === of) return read.ends;
  const ends: Ends = new Map(), none = (): EndForces => ({ N: 0, V: 0, M: 0, Mw: 0 });
  for (const r of perCombo.size ? perCombo.values() : [single!]) for (const f of r.elementForces ?? []) {
    const had = ends.get(f.elementId) ?? [none(), none()] as [EndForces, EndForces];
    for (const [e, n, v, m, w] of [[had[0], f.nStart, Math.hypot(f.vyStart, f.vzStart), f.myStart, f.mzStart], [had[1], f.nEnd, Math.hypot(f.vyEnd, f.vzEnd), f.myEnd, f.mzEnd]] as const) {
      if (Math.abs(n) > Math.abs(e.N)) e.N = n;
      e.V = Math.max(e.V, v); e.M = Math.max(e.M, Math.abs(m)); e.Mw = Math.max(e.Mw, Math.abs(w));
    }
    ends.set(f.elementId, had);
  }
  const some = [...ends.values()].some((two) => two.some((e) => Math.abs(e.N) + e.V + e.M + e.Mw > 1e-9));
  read = { of, ends: some ? ends : null };
  return read.ends;
}
/** The profile a member has at one of its ends, as the typologies take it: the one at that end where it is of variable section. */
function sectionAt(id: number, atI: boolean): JointSection | null {
  const e = modelStore.elements.get(id)!, s = modelStore.sections.get(atI ? e.sectionId : e.variableSection?.sectionJ ?? e.sectionId), m = modelStore.materials.get(e.materialId), tf = s?.tf ?? s?.t, tw = s?.tw ?? s?.t;
  if (!s?.h || !s.b || !tf || !tw || !s.a) return null;
  const r = (s as { r?: number }).r;
  return { name: s.name, ...(s.shape ? { shape: s.shape } : {}), d: s.h * 1000, bf: s.b * 1000, tf: tf * 1000, tw: tw * 1000, ...(r ? { r: r * 1000 } : {}), A: s.a * 1e6, Fy: m?.fy ?? 240, Fu: m?.fu ?? 370 };
}
export const solved = (): boolean => forces() !== null;

/** How much of what a bar holds in tension across a hole of `d` mm through a wall of `t` m is used by its largest axial force, pulled or pushed; null where its section is not known. */
export function netTension(b: { elements: readonly number[] }, t: number, d: number): number | null {
  const all = forces(), each = b.elements.map((id) => {
    const s = sectionAt(id, true);
    if (!s?.A) return null;
    const N = Math.max(...(all?.get(id) ?? []).map((e) => Math.abs(e.N)), 0);
    return N / tensionStrength({ Ag: s.A / 100, An: (s.A - holeOf(d) * t * 1000) / 100, Fy: s.Fy, Fu: s.Fu, code: jointCode() }).phiRn;
  });
  return each.some((v) => v === null) ? null : Math.max(...(each as number[]));
}

/** The members of a node as the joint typologies read them; without results, with no forces. */
export function contextAt(nodeId: number, elementIds: readonly number[]): TypologyContext {
  const n = modelStore.nodes.get(nodeId)!, all = forces(), fc = resolveConcreteProperties().fc, { x: nx, y: ny, z: nz = 0 } = n;
  const members = elementIds.map((id): JointMember => {
    const e = modelStore.elements.get(id)!, atI = e.nodeI === nodeId, { x: ox, y: oy, z: oz = 0 } = modelStore.nodes.get(atI ? e.nodeJ : e.nodeI)!, d = [ox - nx, oy - ny, oz - nz] as const, L = Math.hypot(...d) || 1;
    const dir = { x: d[0] / L, y: d[1] / L, z: d[2] / L }, inclination = (Math.asin(Math.max(-1, Math.min(1, d[2] / L))) * 180) / Math.PI, f = all?.get(id)?.[atI ? 0 : 1];
    const el = e as { releaseMyStart?: boolean; releaseMyEnd?: boolean }, r = atI ? e.releaseI : e.releaseJ;
    return { id, kind: Math.abs(inclination) > 70 ? 'column' : e.type === 'truss' || Math.abs(inclination) > 20 ? 'brace' : 'beam', dir, inclination, section: sectionAt(id, atI), N: f?.N ?? 0, V: f?.V ?? 0, M: f?.M ?? 0, Mw: f?.Mw ?? 0, released: !!(r?.my || (atI ? el.releaseMyStart : el.releaseMyEnd)) };
  });
  const s = [...modelStore.supports.values()].find((q) => q.nodeId === nodeId) as { type?: string } | undefined;
  return { nodeId, origin: { x: nx, y: ny, z: nz }, members, support: s ? (/fixed/i.test(s.type ?? '') ? 'fixed' : 'pinned') : null, code: jointCode(), ...(fc > 0 ? { concreteFc: fc } : {}) };
}

/** What a joint is made of, mm: the plate and where its bolts go in it, from the design that is checked. */
export interface Layout { kind: Typology; w: number; h: number; t: number; d: number; leg: number; rows: number; bolts: Array<[number, number]>; stiffeners: boolean; plates: number; design: TypologyDesign; /** Whether forces were read for it. */ checked: boolean }

const DIAMETERS = [16, 20, 22, 24, 27];
/** The thinnest plate that holds over the bolts there are: a bigger bolt before a plate nobody would cut. */
function proposal(kind: Typology, ctx: TypologyContext, mainId: number, start: Parameters<typeof sizeTypology>[3]): TypologyDesign {
  const first = sizeTypology(kind, ctx, mainId, start);
  if (kind.startsWith('base') || first.state === 'unresolved' || first.params.plateT <= 15) return first;
  return DIAMETERS.map((boltD) => sizeTypology(kind, ctx, mainId, { ...start, boltD })).reduce((best, d) => (d.state === 'designed' && (best.state !== 'designed' || d.params.plateT < best.params.plateT) ? d : best), first);
}
const WEAK = 'joint.typ.unresolved.weakAxisMoment';
const sized = new Map<string, TypologyDesign>();
let sizedFor: unknown = null;

/** The connection of a member at a node by a typology: what the person chose there, else the first that holds. */
export function layoutFor(kind: Typology, ctx: TypologyContext, mainId: number, least?: { plateT?: number }): Layout {
  const all = forces();
  if (sizedFor !== all) { sized.clear(); sizedFor = all; }
  const choice = jointDesignStore.choicesFor(ctx.nodeId).typology, stated = choice && choice.kind === kind && (choice.mainId === undefined || choice.mainId === mainId) ? choice.params : undefined;
  const main = ctx.members.find((m) => m.id === mainId)!, r = (v: number) => Math.round(v * 10) / 10;
  const key = JSON.stringify([kind, least, stated, ctx.code, ctx.support, [main, ...ctx.members.filter((m) => m !== main)].map((m) => [m.kind, m.section?.name, r(m.N), r(m.V), r(m.M), r(m.Mw ?? 0), r(m.inclination), m.released])]);
  let d = sized.get(key);
  if (!d) {
    const start = { ...stated, ...(least?.plateT ? { plateT: Math.max(least.plateT, stated?.plateT ?? 0) } : {}) };
    d = stated ? sizeTypology(kind, ctx, mainId, start) : proposal(kind, ctx, mainId, start);
    // What the sheet leaves open for a moment about the weak axis is drawn with the size the rest asks for, and stays open.
    if (d.unresolvedKey === WEAK) d = { ...(stated ? sizeTypology : proposal)(kind, { ...ctx, members: ctx.members.map((m) => ({ ...m, Mw: 0 })) }, mainId, start), state: 'unresolved', unresolvedKey: WEAK };
    sized.set(key, d);
  }
  const first = d.parts[0], c = first?.center, rel = (p: { x: number; y: number; z: number }, a: { x: number; y: number; z: number }) => ((p.x - c!.x) * a.x + (p.y - c!.y) * a.y + (p.z - c!.z) * a.z) * 1000;
  return {
    kind, w: (first?.size[0] ?? 0) * 1000, h: (first?.size[1] ?? 0) * 1000, t: d.params.plateT, d: kind.startsWith('base') ? d.params.anchorD ?? 20 : d.params.boltD, leg: d.params.weldLeg, rows: d.params.rows,
    bolts: first ? d.parts.filter((p) => p.kind === 'bolt' || p.kind === 'anchor').map((p) => [rel(p.center, first.u), rel(p.center, first.v)]) : [], stiffeners: !!d.params.stiffeners, plates: d.parts.filter((p) => p.kind === 'plate').length, design: d, checked: all !== null,
  };
}
