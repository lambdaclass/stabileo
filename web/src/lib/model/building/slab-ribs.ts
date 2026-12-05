/**
 * The ribs of a one-way or ribbed slab as members of the analysis, as CYPECAD models joists: the
 * slab's plate is only its topping (or, for hollow-core planks, a thin diaphragm), and under it
 * members at the real spacing and in the real direction carry what the ribs carry: joists and the
 * ribs of a composite deck one way, a waffle's ribs both ways (crossing at shared nodes, left out of
 * its drop panels), hollow-core planks one way and pinned at their ends. Each member hangs below the
 * topping by its own offset, so topping and rib work as the T they are, and the load goes along the
 * ribs to what they bear on. The slab's real weight is made up by an area load (`slab-systems.ts`).
 */
import { modelStore } from '../../store/model.svelte';
import { rectSection } from '../../store/design-resize';
import { slabOutlines, type SlabOutline } from './slab-outlines';
import { linesAcross } from './slab-lines';
import { nodeFinder, type P2 } from './draw-on-plan';
import { hollowCore, deckOf } from './slab-catalogue';
import { spanAngleOf } from './slab-span';
import { onBeforePlateAnalysis, plateEntry, plateFaceShift } from '../../store/physical-plates';

export const RIB_GROUP_KIND = 'slabRibs';
/** Deck ribs closer than this are lumped into one member every so many, m. */
const LUMP_AT = 0.6;
/** A hollow-core floor's diaphragm: the planks' top flange and joints, m. */
export const PLANK_TOPPING = 0.05;

export interface RibSystem {
  /** Degrees from X the members run; two for a waffle. */
  angles: number[];
  /** Member spacing, m, and the first member's distance past the slab's edge across them. */
  spacing: number; first: number;
  /** The member's rectangle, m. */
  b: number; h: number;
  /** Its axis below the topping's middle surface, m: where it works as a T with it; 0 for a plank, whole by itself. */
  drop: number;
  /** The plate left: the topping's thickness, m. */
  topping: number;
  /** Ends pinned: precast planks bearing simply. */
  pinned: boolean;
}

type Data = {
  typology?: string; ribs?: { h: number; c: number; spacing: number; rib: number };
  precast?: { depth: number; deck?: string; width?: number };
  surface?: { zones?: Array<{ outline: Array<[number, number]> }> };
};

/** What a slab of this typology puts under its topping; null for a solid slab. */
export function ribSystem(data: Data | undefined, angle: number): RibSystem | null {
  const ty = data?.typology;
  const r = data?.ribs;
  if ((ty === 'joist' || ty === 'waffle') && r) {
    const hw = Math.max(0.02, r.h - r.c);
    return { angles: ty === 'waffle' ? [angle, angle + 90] : [angle], spacing: r.spacing, first: r.spacing / 2, b: r.rib, h: hw, drop: (r.c + hw) / 2, topping: r.c, pinned: false };
  }
  const p = data?.precast;
  if (ty === 'hollowCore' && p) {
    const hc = hollowCore(p.depth, undefined, p.width);
    return { angles: [angle], spacing: hc.width, first: hc.width / 2, b: hc.inertiaRatio * hc.width, h: p.depth, drop: 0, topping: PLANK_TOPPING, pinned: true };
  }
  if (ty === 'composite' && p) {
    const d = deckOf(p.deck);
    const k = Math.max(1, Math.round(LUMP_AT / d.pitch));
    const hc = Math.max(0.03, p.depth - d.height);
    return { angles: [angle], spacing: k * d.pitch, first: (k * d.pitch) / 2, b: (k * (d.top + d.bottom)) / 2, h: d.height, drop: (hc + d.height) / 2, topping: hc, pinned: false };
  }
  return null;
}

/** The members' weight per m² of slab, kN/m², at unit weight `gamma`. */
export function ribWeight(s: RibSystem, gamma: number): number {
  return s.angles.length * gamma * s.b * s.h / s.spacing;
}

function every(lo: number, hi: number, step: number, first: number): number[] {
  const out: number[] = [];
  for (let c = lo + first; c < hi - 1e-6; c += step) out.push(c);
  return out;
}

/** The members' axes in plan, each piece cut where it crosses another, so a waffle's ribs meet at nodes. */
export function ribPieces(o: Pick<SlabOutline, 'pts' | 'holes'>, s: RibSystem, zones: ReadonlyArray<readonly P2[]> = []): Array<[P2, P2]> {
  const loops = [o.pts, ...(o.holes ?? []), ...zones];
  const lines = s.angles.map((deg) => linesAcross(loops, deg, (lo, hi) => every(lo, hi, s.spacing, s.first)));
  if (lines.length < 2) return lines[0] ?? [];
  const cross = (a: [P2, P2], b: [P2, P2]): number | null => {
    const d = { x: a[1].x - a[0].x, y: a[1].y - a[0].y }, e = { x: b[1].x - b[0].x, y: b[1].y - b[0].y };
    const den = d.x * e.y - d.y * e.x;
    if (Math.abs(den) < 1e-12) return null;
    const t = ((b[0].x - a[0].x) * e.y - (b[0].y - a[0].y) * e.x) / den, u = ((b[0].x - a[0].x) * d.y - (b[0].y - a[0].y) * d.x) / den;
    return t > 1e-9 && t < 1 - 1e-9 && u >= -1e-9 && u <= 1 + 1e-9 ? t : null;
  };
  const out: Array<[P2, P2]> = [];
  for (const [k, set] of lines.entries()) {
    const others = lines.flatMap((l, j) => (j === k ? [] : l));
    for (const seg of set) {
      const ts = [0, ...others.map((o2) => cross(seg, o2)).filter((t): t is number => t !== null), 1].sort((x, y) => x - y);
      const at = (t: number): P2 => ({ x: seg[0].x + (seg[1].x - seg[0].x) * t, y: seg[0].y + (seg[1].y - seg[0].y) * t });
      for (let i = 0; i + 1 < ts.length; i++) if (ts[i + 1]! - ts[i]! > 1e-6) out.push([at(ts[i]!), at(ts[i + 1]!)]);
    }
  }
  return out;
}

const r6 = (v: number) => Math.round(v * 1e6) / 1e6;

type Want = { o: SlabOutline; s: RibSystem; sig: string; zones: P2[][] };

/** What the ribs in the model differ from: the groups to remove, the slabs to give ribs, and ribs outside any slab's group. */
function ribChanges(): { stale: number[]; missing: Array<[number, Want]>; strays: number[] } {
  const want = new Map<number, Want>();
  for (const o of slabOutlines()) {
    const data = modelStore.model.groups.get(o.id)?.data as Data | undefined;
    const s = ribSystem(data, spanAngleOf(data) ?? 0);
    if (!s) continue;
    const zones = (data?.surface?.zones ?? []).map((z) => z.outline.map(([x, y]) => ({ x, y })));
    const materialId = firstMaterial(o.id);
    const sig = JSON.stringify([s, materialId, o.z, o.rise, o.pts.map((p) => [r6(p.x), r6(p.y)]), (o.holes ?? []).map((h) => h.map((p) => [r6(p.x), r6(p.y)])), zones.map((z) => z.map((p) => [r6(p.x), r6(p.y)]))]);
    want.set(o.id, { o, s, sig, zones });
  }
  const have = new Map<number, { groupId: number; sig: string }>();
  const grouped = new Set<number>();
  for (const g of modelStore.model.groups.values()) {
    if (g.kind !== RIB_GROUP_KIND) continue;
    for (const id of g.members.elements ?? []) grouped.add(id);
    const d = g.data as { slab?: number; sig?: string } | undefined;
    if (d?.slab !== undefined) have.set(d.slab, { groupId: g.id, sig: d.sig ?? '' });
  }
  const stale = [...have].filter(([slab, h]) => want.get(slab)?.sig !== h.sig);
  return {
    stale: stale.map(([, h]) => h.groupId),
    missing: [...want].filter(([slab]) => !have.has(slab) || stale.some(([s]) => s === slab)),
    strays: [...modelStore.elements.values()].filter((e) => e.slabRib !== undefined && !grouped.has(e.id)).map((e) => e.id),
  };
}

/** The slabs whose ribs the next `syncSlabRibs` makes again or places. */
export function slabsWithRibsToPlace(): number[] {
  return ribChanges().missing.map(([id]) => id);
}

/**
 * Every slab's ribs as members, made again where the slab, its system or its outline changed, and
 * removed where the slab went or became solid. Runs before the plates are meshed for an analysis, so
 * each plate's mesh follows its ribs. Returns how many slabs it changed.
 */
export function syncSlabRibs(): number {
  const { stale, missing, strays } = ribChanges();
  if (!stale.length && !missing.length && !strays.length) return 0;
  modelStore.batch(() => {
    for (const id of strays) if (modelStore.elements.has(id)) modelStore.removeElement(id);
    for (const g of stale) removeRibGroup(g);
    for (const [id, w] of missing) placeRibs(id, w.o, w.s, w.sig, w.zones);
  });
  return stale.length + missing.length;
}

function firstMaterial(slabId: number): number {
  const g = modelStore.model.groups.get(slabId);
  const surface = (g?.data as { surface?: { materialId?: number } } | undefined)?.surface;
  const q = g?.members.quads?.[0], p = g?.members.plates?.[0];
  return surface?.materialId ?? (q !== undefined ? modelStore.quads.get(q)?.materialId : undefined) ?? (p !== undefined ? modelStore.plates.get(p)?.materialId : undefined) ?? 1;
}

function placeRibs(slabId: number, o: SlabOutline, s: RibSystem, sig: string, zones: P2[][]): void {
  const pieces = ribPieces(o, s, zones);
  const name = modelStore.model.groups.get(slabId)?.name ?? `#${slabId}`;
  const materialId = firstMaterial(slabId);
  const sectionId = rectSection(s.b, s.h);
  const nodeAt = nodeFinder();
  const surface = plateEntry(slabId)?.surface;
  const dz = (surface ? plateFaceShift(surface) : o.rise - s.topping / 2) - s.drop;
  const elements: number[] = [];
  for (const [a, b] of pieces) {
    if (Math.hypot(b.x - a.x, b.y - a.y) < 0.05) continue;
    const i = nodeAt(a.x, a.y, o.z), j = nodeAt(b.x, b.y, o.z);
    if (i === j) continue;
    const id = modelStore.addElement(i, j);
    modelStore.updateElement(id, {
      sectionId, materialId, slabRib: slabId, offset: { frame: 'global', i: { x: 0, y: 0, z: dz }, j: { x: 0, y: 0, z: dz } },
      ...(s.pinned ? { releaseI: { my: true, mz: true, t: false }, releaseJ: { my: true, mz: true, t: false } } : {}),
    } as never);
    elements.push(id);
  }
  modelStore.addGroup(`${name} · ribs`, RIB_GROUP_KIND, { elements }, { origin: 'derived', data: { slab: slabId, sig } });
}

/** The ribs of these slabs taken out, as members and group; `syncSlabRibs` places them again. */
export function dropSlabRibs(slabIds: readonly number[]): void {
  const of = new Set(slabIds);
  const groups = [...modelStore.model.groups.values()].filter((g) => g.kind === RIB_GROUP_KIND && of.has((g.data as { slab?: number } | undefined)?.slab ?? -1)).map((g) => g.id);
  if (groups.length) modelStore.batch(() => { for (const id of groups) removeRibGroup(id); });
}

function removeRibGroup(groupId: number): void {
  const g = modelStore.model.groups.get(groupId);
  if (!g) return;
  const ends = new Set<number>();
  for (const id of g.members.elements ?? []) {
    const e = modelStore.elements.get(id);
    if (!e) continue;
    ends.add(e.nodeI); ends.add(e.nodeJ);
    modelStore.removeElement(id);
  }
  modelStore.removeGroup(groupId);
  const used = new Set<number>();
  for (const e of modelStore.elements.values()) { used.add(e.nodeI); used.add(e.nodeJ); }
  for (const q of modelStore.quads.values()) for (const n of q.nodes) used.add(n);
  for (const p of modelStore.plates.values()) for (const n of p.nodes) used.add(n);
  for (const s of modelStore.supports.values()) used.add(s.nodeId);
  for (const gg of modelStore.model.groups.values()) for (const n of gg.members.nodes ?? []) used.add(n);
  for (const n of ends) if (!used.has(n) && modelStore.nodes.has(n)) modelStore.removeNode(n);
}

onBeforePlateAnalysis(() => { syncSlabRibs(); });
