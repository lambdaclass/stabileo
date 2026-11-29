/**
 * Which beams act with a slab, and how wide their flange is: the horizontal shells along a beam
 * (sharing its two end nodes), on one side or both, with their thickness and the clear distance
 * across their panel to the next web, over the beam's span (its physical element when it has one).
 *
 * ── Where the slab is, against the beam ────────────────────────────
 *
 * A flange is the slab in the beam's compression zone, cast with its TOP: that is what the
 * capacity reads it as (`station-design-forces` `topInCompression`). Sharing nodes says the two
 * are connected, not where either is. The model says where through their insertions — the beam's
 * `Element.offset`, the slab's `offset` — and the slab is taken as the flange where the beam's top
 * face lies within the slab's thickness (`datum: 'insertion'`): a top-flush beam under a slab on
 * the node line, or one whose top meets a slab offset down to it. Where neither declares one, both are on the node line,
 * which would put the slab at mid-depth of the beam; the ordinary intent of such a model is a
 * slab cast with the beam's top, and that is taken and SAID (`datum: 'assumed'`). Where the
 * insertions put the slab elsewhere (a beam hanging above it, an upturned beam), it is not taken.
 */
import { effectiveFlange, type Flange, type FlangeSide } from '../../codes/cirsoc201/effective-flange';
import { computeLocalAxes3D, memberRoll } from '../local-axes-3d';
import { hasMemberOffset, memberReferenceLine, type OffsetCarrier } from '../member-offsets';
import { hasShellOffset, resolveShellOffsetGlobal } from '../shell-offsets';
import type { ShellOffset } from '../../model/element-3d-metadata';

type Node = { id: number; x: number; y: number; z?: number };
/** How far outside the slab's thickness the beam's top face may still be read as within it, m. */
const FLUSH_TOLERANCE = 0.005;
export interface FlangeModel {
  nodes: ReadonlyMap<number, Node>;
  elements: ReadonlyMap<number, { id: number; nodeI: number; nodeJ: number; sectionId: number } & OffsetCarrier>;
  sections: ReadonlyMap<number, { b?: number; h?: number; rotation?: number }>;
  quads: ReadonlyMap<number, { id: number; nodes: number[]; thickness: number; offset?: ShellOffset }>;
  /** The span of a beam: its physical element's bars, when it has one. */
  spanOf?: (elementId: number) => number[] | undefined;
}

/** A flange, and whether the model placed the slab at the beam's top or that was assumed. */
export type PlacedFlange = Flange & { datum: 'insertion' | 'assumed' };

export const FLANGE_LEVEL_TOLERANCE = 1e-3;
type FlangeGeometry = { bw: number; planLength: number; sides: FlangeSide[]; datum: PlacedFlange['datum'] };

type SlabContact = { kind: 'edge'; side: 1 | -1 } | { kind: 'crossing' };

function slabContact(a: Node, b: Node, pts: Node[]): SlabContact | undefined {
  const i = pts.findIndex(p => p.id === a.id), j = pts.findIndex(p => p.id === b.id);
  if (i < 0 || j < 0 || i === j) return undefined;
  const forward = (i + 1) % pts.length === j;
  if (forward || (j + 1) % pts.length === i) {
    let area = 0;
    for (let k = 0; k < pts.length; k++) {
      const p = pts[k]!, q = pts[(k + 1) % pts.length]!;
      area += (p.x - a.x) * (q.y - a.y) - (p.y - a.y) * (q.x - a.x);
    }
    return area === 0 ? undefined : { kind: 'edge', side: (area > 0) === forward ? 1 : -1 };
  }
  const offsets = pts.map(p => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x));
  return Math.min(...offsets) < 0 && Math.max(...offsets) > 0 ? { kind: 'crossing' } : undefined;
}

export function beamFlanges(m: FlangeModel): Map<number, PlacedFlange> {
  const out = new Map<number, PlacedFlange>();
  const P = (id: number) => m.nodes.get(id)!;
  const len = (id: number) => { const e = m.elements.get(id)!; const a = P(e.nodeI), b = P(e.nodeJ); return Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0)); };
  for (const [id, { bw, planLength, sides, datum }] of beamFlangeSides(m)) {
    const span = m.spanOf?.(id);
    const ln = span && span.length ? span.reduce((s, x) => s + len(x), 0) : planLength;
    const f = effectiveFlange(bw, ln, sides);
    if (f && f.bf > bw + 1e-6) out.set(id, { ...f, datum });
  }
  return out;
}

/** Each horizontal beam's flange sides (slab thickness and clear distance to the next web), before §6.3.2.1's span term. */
export function beamFlangeSides(m: FlangeModel): Map<number, FlangeGeometry> {
  const out = new Map<number, FlangeGeometry>();
  const byNode = new Map<number, number[]>();
  for (const q of m.quads.values()) for (const n of q.nodes) (byNode.get(n) ?? byNode.set(n, []).get(n)!).push(q.id);
  const P = (id: number) => m.nodes.get(id)!;
  for (const e of m.elements.values()) {
    const a = m.nodes.get(e.nodeI), b = m.nodes.get(e.nodeJ);
    const bw = m.sections.get(e.sectionId)?.b;
    if (!a || !b || !bw || Math.abs((a.z ?? 0) - (b.z ?? 0)) > FLANGE_LEVEL_TOLERANCE) continue;
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    if (L < 1e-6) continue;
    const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
    const shared = (byNode.get(e.nodeI) ?? []).filter((q) => (byNode.get(e.nodeJ) ?? []).includes(q));
    const sides = new Map<1 | -1, FlangeSide>();
    // The beam's top face, on its own axis: the nodes plus its declared insertion.
    const h = m.sections.get(e.sectionId)?.h;
    const line = memberReferenceLine(e, a, b, m.sections);
    const beamTop = h ? Math.max(line.i.z, line.j.z) + h / 2 : undefined;
    let datum: PlacedFlange['datum'] = hasMemberOffset(e) ? 'insertion' : 'assumed';
    for (const qid of shared) {
      const q = m.quads.get(qid)!;
      const pts = q.nodes.map(P);
      if (pts.some((p) => Math.abs((p.z ?? 0) - (a.z ?? 0)) > 1e-3)) continue; // a horizontal slab at the beam's level
      const contact = slabContact(a, b, pts);
      if (contact?.kind !== 'edge') continue;
      if (hasShellOffset(q) || hasMemberOffset(e)) {
        // Placed by the model: a flange only where the slab's top is the beam's.
        const so = hasShellOffset(q) ? resolveShellOffsetGlobal(q.offset!, pts.map((p) => ({ x: p.x, y: p.y, z: p.z ?? 0 }))) : { x: 0, y: 0, z: 0 };
        if (!so || beamTop === undefined) continue;
        const slabMid = (a.z ?? 0) + so.z;
        if (Math.abs(beamTop - slabMid) > q.thickness / 2 + FLUSH_TOLERANCE) continue;
        datum = 'insertion';
      }
      const side = contact.side;
      // The clear distance to the next web: the nearest parallel beam on that side at the same
      // level; with none (a slab edge, a cantilever), the farthest node of the slab on that side.
      let next = Infinity;
      for (const o of m.elements.values()) {
        if (o.id === e.id) continue;
        const p = m.nodes.get(o.nodeI), r = m.nodes.get(o.nodeJ);
        if (!p || !r || Math.abs((p.z ?? 0) - (a.z ?? 0)) > 1e-3 || Math.abs((r.z ?? 0) - (a.z ?? 0)) > 1e-3) continue;
        const ol = Math.hypot(r.x - p.x, r.y - p.y);
        if (ol < 1e-6 || Math.abs(ux * (r.y - p.y) - uy * (r.x - p.x)) / ol > 1e-3) continue; // not parallel
        const off = ux * (p.y - a.y) - uy * (p.x - a.x);
        if (side * off > 1e-3) next = Math.min(next, side * off);
      }
      let far = next;
      if (!Number.isFinite(far)) {
        far = 0;
        for (const id of byNode.keys()) {
          const pp = P(id);
          if (Math.abs((pp.z ?? 0) - (a.z ?? 0)) > 1e-3) continue;
          const off = side * (ux * (pp.y - a.y) - uy * (pp.x - a.x));
          if (off > far) far = off;
        }
      }
      const prev = sides.get(side);
      const clear = Math.max(0, far - (Number.isFinite(next) ? bw : bw / 2));
      if (!prev || q.thickness < prev.hf) sides.set(side, { hf: q.thickness, clear });
    }
    if (sides.size === 0) continue;
    out.set(e.id, { bw, planLength: L, sides: [...sides.values()], datum });
  }
  return out;
}

/**
 * The beams that lie in the plane of a slab cast with their top, whether or not the slab's mesh
 * shares both their end nodes: the slab's diaphragm then carries their in-plane bending
 * (`withSlabDiaphragm`). A flange is a narrower question (the slab in the compression zone, which
 * needs the slab along the beam's edges); a beam embedded in a slab meshed past it, or joined to it
 * at its ends by rigid links, has no flange the model can measure, and still has the slab around it.
 *
 * Read in plan: the beam's midpoint inside a horizontal shell at its level or within half its width
 * of one (an edge beam whose axis lies past the slab's edge, the slab cast against its face), or an
 * end node shared with one, where the insertions put the slab's top at the beam's (as
 * `beamFlanges` reads them).
 */
export function beamsInSlabPlane(m: FlangeModel): Set<number> {
  const out = new Set<number>();
  type Q = { q: { id: number; nodes: number[]; thickness: number; offset?: ShellOffset }; pts: Node[]; x0: number; x1: number; y0: number; y1: number };
  const byLevel = new Map<number, Q[]>();
  const key = (z: number) => Math.round(z * 1000);
  for (const q of m.quads.values()) {
    const pts = q.nodes.map((id) => m.nodes.get(id)).filter((p): p is Node => !!p);
    if (pts.length < 3 || pts.some((p) => Math.abs((p.z ?? 0) - (pts[0]!.z ?? 0)) > 1e-3)) continue;
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const e = { q, pts, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    const k = key(pts[0]!.z ?? 0);
    (byLevel.get(k) ?? byLevel.set(k, []).get(k)!).push(e);
  }
  const near = (x: number, y: number, pts: readonly Node[], r: number) => {
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[j]!, b = pts[i]!, dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l2)) : 0;
      if (Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy)) <= r) return true;
    }
    return false;
  };
  const inside = (x: number, y: number, pts: readonly Node[]) => {
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i]!, b = pts[j]!;
      if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) c = !c;
    }
    return c;
  };
  for (const e of m.elements.values()) {
    const a = m.nodes.get(e.nodeI), b = m.nodes.get(e.nodeJ);
    const h = m.sections.get(e.sectionId)?.h, r = (m.sections.get(e.sectionId)?.b ?? 0) / 2 + FLUSH_TOLERANCE;
    if (!a || !b || !h || Math.abs((a.z ?? 0) - (b.z ?? 0)) > 1e-3) continue;
    const line = memberReferenceLine(e, a, b, m.sections);
    const beamTop = Math.max(line.i.z, line.j.z) + h / 2;
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    for (const s of byLevel.get(key(a.z ?? 0)) ?? []) {
      const touches = s.q.nodes.includes(e.nodeI) || s.q.nodes.includes(e.nodeJ)
        || (mx >= s.x0 - r && mx <= s.x1 + r && my >= s.y0 - r && my <= s.y1 + r && (inside(mx, my, s.pts) || near(mx, my, s.pts, r)));
      if (!touches) continue;
      if (hasShellOffset(s.q) || hasMemberOffset(e)) {
        const so = hasShellOffset(s.q) ? resolveShellOffsetGlobal(s.q.offset!, s.pts.map((p) => ({ x: p.x, y: p.y, z: p.z ?? 0 }))) : { x: 0, y: 0, z: 0 };
        if (!so || Math.abs(beamTop - ((a.z ?? 0) + so.z)) > s.q.thickness / 2 + FLUSH_TOLERANCE) continue;
      }
      out.add(e.id);
      break;
    }
  }
  return out;
}

function sectionTop(m: FlangeModel, e: OffsetCarrier & { sectionId: number }, a: Node, b: Node): number | undefined {
  const section = m.sections.get(e.sectionId);
  if (!section?.h || !section.b) return undefined;
  const localY = e.localYx !== undefined && e.localYy !== undefined && e.localYz !== undefined
    ? { x: e.localYx, y: e.localYy, z: e.localYz } : undefined;
  const line = memberReferenceLine(e, a, b, m.sections);
  try {
    const axes = computeLocalAxes3D({ ...a, z: a.z ?? 0 }, { ...b, z: b.z ?? 0 }, localY, memberRoll(e, m.sections));
    return Math.max(line.i.z, line.j.z) + (Math.abs(axes.ey[2]) * section.b + Math.abs(axes.ez[2]) * section.h) / 2;
  } catch {
    return undefined;
  }
}

/** A slab beside a beam: on which side of its run (+1 to its left, from its node I towards J), its thickness and its top against the beam's top (negative below it, 0 flush), m; `placed` where the model's offsets put it rather than it being taken flush. */
export interface SlabBeside { side: 1 | -1; hf: number; top: number; placed?: true }

/**
 * The slabs along each horizontal beam, for its drawing: every horizontal shell sharing its two end
 * nodes, the thinnest on each side, at the level the insertions put it (a slab and a beam both on the
 * node line are taken cast with the beam's top, as `beamFlangeSides` takes them).
 */
export function beamSlabsBeside(m: FlangeModel): Map<number, SlabBeside[]> {
  const out = new Map<number, SlabBeside[]>();
  const byNode = new Map<number, number[]>();
  for (const q of m.quads.values()) for (const n of q.nodes) (byNode.get(n) ?? byNode.set(n, []).get(n)!).push(q.id);
  for (const e of m.elements.values()) {
    const a = m.nodes.get(e.nodeI), b = m.nodes.get(e.nodeJ), h = m.sections.get(e.sectionId)?.h;
    if (!a || !b || !h || Math.abs((a.z ?? 0) - (b.z ?? 0)) > 1e-3) continue;
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    if (L < 1e-6) continue;
    const beamTop = sectionTop(m, e, a, b);
    const sides = new Map<1 | -1, SlabBeside>();
    for (const qid of (byNode.get(e.nodeI) ?? []).filter((q) => (byNode.get(e.nodeJ) ?? []).includes(q))) {
      const q = m.quads.get(qid)!, pts = q.nodes.map((id) => m.nodes.get(id)!);
      if (pts.some((p) => Math.abs((p.z ?? 0) - (a.z ?? 0)) > 1e-3)) continue;
      const placed = hasShellOffset(q) || hasMemberOffset(e);
      const so = hasShellOffset(q) ? resolveShellOffsetGlobal(q.offset!, pts.map((p) => ({ x: p.x, y: p.y, z: p.z ?? 0 }))) : { x: 0, y: 0, z: 0 };
      if (placed && (!so || beamTop === undefined)) continue;
      const top = placed ? (a.z ?? 0) + so!.z + q.thickness / 2 - beamTop! : 0;
      const contact = slabContact(a, b, pts);
      if (!contact) continue;
      for (const side of contact.kind === 'edge' ? [contact.side] : [1, -1] as const) {
        const prev = sides.get(side);
        if (!prev || q.thickness < prev.hf) sides.set(side, { side, hf: q.thickness, top: Math.round(top * 1e6) / 1e6, ...(placed ? { placed: true as const } : {}) });
      }
    }
    if (sides.size) out.set(e.id, [...sides.values()].sort((x, y) => y.side - x.side));
  }
  return out;
}
