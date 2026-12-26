import { readBlockName, type OpeningKind } from '../cad/block-names';
import type { Flattened } from '../cad/flatten';
import type { CadDocument, CadEntity } from '../cad/types';
import type { GapOpening } from './dxf-walls';
import type { Certainty, Pt } from './types';

/** One door or window placed as a block: where its pieces lie, in metres, and what its name says. */
export interface OpeningInstance {
  instance: string;
  block: string;
  kind: OpeningKind;
  min: Pt;
  max: Pt;
  /** Quarter arcs among its pieces: a swing's hinge and radius. */
  swings: Array<{ c: Pt; r: number }>;
}

/**
 * The door and window blocks a drawing places, one per instance, nested ones included: each piece
 * drawn out of a block belongs to the innermost block of its chain whose name, or the attributes
 * of a model-space insert, say door or window (`readBlockName`). `pieces` maps each such piece to
 * its instance, so a wall reader can leave a leaf drawn on a wall layer out of the walls.
 */
export function openingInstances(doc: CadDocument, flat: Flattened, k: number): { instances: OpeningInstance[]; pieces: Map<CadEntity, string> } {
  const byInstance = new Map<string, OpeningInstance>();
  const pieces = new Map<CadEntity, string>();
  const named = new Map<string, ReturnType<typeof readBlockName>>();
  const readName = (name: string, attrs?: ReadonlyArray<{ tag: string; value: string }>) => {
    const key = attrs?.length ? `${name}\u0000${JSON.stringify(attrs)}` : name;
    if (!named.has(key)) named.set(key, readBlockName(name, attrs));
    return named.get(key) ?? null;
  };
  for (const e of flat.entities) {
    const o = flat.origin.get(e);
    if (!o) continue;
    let depth = -1, reading: ReturnType<typeof readBlockName> = null;
    for (let j = o.blocks.length - 1; j >= 0 && !reading; j--) {
      const top = doc.entities[o.top];
      reading = readName(o.blocks[j]!, j === 0 && top?.kind === 'insert' ? top.attributes : undefined);
      if (reading) depth = j;
    }
    if (!reading) continue;
    const id = o.instance.split('/').slice(0, depth + 1).join('/');
    pieces.set(e, id);
    const inst = byInstance.get(id) ?? { instance: id, block: o.blocks[depth]!, kind: reading.kind, min: [Infinity, Infinity] as Pt, max: [-Infinity, -Infinity] as Pt, swings: [] };
    byInstance.set(id, inst);
    const grow = (x: number, y: number) => { inst.min = [Math.min(inst.min[0], x * k), Math.min(inst.min[1], y * k)]; inst.max = [Math.max(inst.max[0], x * k), Math.max(inst.max[1], y * k)]; };
    if (e.kind === 'line') { grow(e.a.x, e.a.y); grow(e.b.x, e.b.y); }
    else if (e.kind === 'polyline') for (const p of e.pts) grow(p.x, p.y);
    else if (e.kind === 'arc' || e.kind === 'circle') {
      if (e.kind === 'arc') {
        const sweep = ((((e.endAngle - e.startAngle) * 180) / Math.PI) % 360 + 360) % 360;
        if (Math.abs(sweep - 90) <= SWING_TOL_DEG) inst.swings.push({ c: [e.center.x * k, e.center.y * k], r: e.r * k });
        for (const a of [e.startAngle, e.endAngle]) grow(e.center.x + e.r * Math.cos(a), e.center.y + e.r * Math.sin(a));
        grow(e.center.x, e.center.y);
      } else { grow(e.center.x - e.r, e.center.y - e.r); grow(e.center.x + e.r, e.center.y + e.r); }
    }
  }
  return { instances: [...byInstance.values()].filter((i) => Number.isFinite(i.min[0])), pieces };
}

const SWING_TOL_DEG = 25;
/** How far across a wall's line a block may lie and still be the opening in it, m. */
const BAND_M = 0.35;
/** Two openings whose middles are this close are one. */
const SAME_M = 0.6;
const OPENING_MIN_M = 0.5;

export interface ReadOpening extends GapOpening { note?: string; block?: string }

const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const dot = (a: Pt, b: Pt) => a[0] * b[0] + a[1] * b[1];
const len = (a: Pt) => Math.hypot(a[0], a[1]);

/** The part of an instance's box that lies along the line a→b, as parameters from a, and its distance across it. */
function along(inst: OpeningInstance, a: Pt, u: Pt): { lo: number; hi: number; across: number } {
  const n: Pt = [-u[1], u[0]];
  const corners: Pt[] = [inst.min, [inst.max[0], inst.min[1]], inst.max, [inst.min[0], inst.max[1]]];
  const ts = corners.map((p) => dot(sub(p, a), u)), ds = corners.map((p) => dot(sub(p, a), n));
  const lo = Math.min(...ds), hi = Math.max(...ds);
  return { lo: Math.min(...ts), hi: Math.max(...ts), across: lo > 0 ? lo : hi < 0 ? -hi : 0 };
}

/**
 * The openings read from the gaps in the walls, weighed against the door and window blocks drawn
 * in them. A block lying in a gap names its kind: agreeing with the gap's own evidence, or filling
 * in where the gap had none (a façade door without a swing, an interior window), it makes the
 * opening read; contradicting a swing arc, or two blocks of different kinds in one gap, it leaves
 * the opening uncertain and says why. A block over a wall with no gap in it is an opening inferred
 * there, never read; one away from every wall (a legend, a stray symbol) is no opening. The width
 * is always the gap's or the block's own extent along the wall, never a number in its name.
 */
export function withBlockEvidence(gaps: readonly GapOpening[], instances: readonly OpeningInstance[], walls: ReadonlyArray<{ a: Pt; b: Pt; thicknessM?: number }>): ReadOpening[] {
  const used = new Set<string>();
  const out: ReadOpening[] = gaps.map((g) => {
    const w = len(sub(g.b, g.a));
    if (!(w > 0)) return { ...g };
    const u: Pt = [(g.b[0] - g.a[0]) / w, (g.b[1] - g.a[1]) / w];
    const hits = instances.filter((i) => {
      const s = along(i, g.a, u);
      const overlap = Math.min(w, s.hi) - Math.max(0, s.lo);
      return s.across <= BAND_M && overlap >= 0.5 * Math.min(w, s.hi - s.lo);
    });
    if (!hits.length) return { ...g };
    for (const h of hits) used.add(h.instance);
    const kinds = new Set(hits.map((h) => h.kind));
    const names = [...new Set(hits.map((h) => h.block))].join(', ');
    if (kinds.size > 1) return { ...g, certainty: 'uncertain', note: `planRead.note.blocksDisagree|${names}`, block: names };
    const kind = hits[0]!.kind;
    const swung = g.kind === 'door' && g.certainty === 'read';
    if (kind === 'window' && swung) return { ...g, certainty: 'uncertain', note: `planRead.note.blockVsSwing|${names}`, block: names };
    return { ...g, kind, certainty: 'read' as Certainty, block: names };
  });
  for (const inst of instances) {
    if (used.has(inst.instance)) continue;
    let best: { a: Pt; b: Pt; d: number } | null = null;
    for (const wall of walls) {
      const L = len(sub(wall.b, wall.a));
      if (!(L > 0)) continue;
      const u: Pt = [(wall.b[0] - wall.a[0]) / L, (wall.b[1] - wall.a[1]) / L];
      const s = along(inst, wall.a, u);
      const band = (wall.thicknessM ?? 0) / 2 + 0.15;
      const lo = Math.max(0, s.lo), hi = Math.min(L, s.hi);
      const hinge = inst.swings.some((sw) => Math.abs(dot(sub(sw.c, wall.a), [-u[1], u[0]])) <= band);
      if ((s.across > band && !hinge) || hi - lo < OPENING_MIN_M) continue;
      if (!best || s.across < best.d) best = { a: [wall.a[0] + u[0] * lo, wall.a[1] + u[1] * lo], b: [wall.a[0] + u[0] * hi, wall.a[1] + u[1] * hi], d: s.across };
    }
    if (!best) continue;
    const mid: Pt = [(best.a[0] + best.b[0]) / 2, (best.a[1] + best.b[1]) / 2];
    if (out.some((o) => len(sub([(o.a[0] + o.b[0]) / 2, (o.a[1] + o.b[1]) / 2], mid)) < SAME_M)) continue;
    out.push({ a: best.a, b: best.b, kind: inst.kind, certainty: 'inferred', note: `planRead.note.blockOverWall|${inst.block}`, block: inst.block });
  }
  return out;
}
