/**
 * Where the members stand on the lines they are modelled on, as one statement for the project:
 * the level reference of the beams and slabs (the plane their nodes lie in) and each column
 * stack's fixed point. The model holds both as the offsets it already has (`Element.offset`,
 * a plate's `surface.offset`), which the analysis, the 3D view and the sheets read; this says
 * which offsets those are.
 *
 * - `slabTop`: the nodes on the top of the floor. The slabs hang half their thickness below
 *   them and the concrete beams their whole depth, all tops on the level; a column is cast up to it.
 * - `slabAxis`: the nodes on the slabs' mid-plane. The slabs stay on it and each concrete beam
 *   drops until its top meets the top of the slabs beside it.
 * A steel beam carries its slab on its top flange in either: its top on the slab's soffit.
 * - `axes`: every member on its own axis, none moved.
 */
import { fixedSigns } from '../rc-sheets/fixed-points';
import { FIXED_POINT_KINDS, type FixedPointKind, type LevelReference } from './stored-placement';
export { LEVEL_REFERENCES, placementOf, placementWithLegacy, type LevelReference, type Placement } from './stored-placement';

/**
 * How far a beam's axis stands off its nodes, m (negative: below): `h` its depth, `slab` the
 * thickness of the slabs on it (0 where none). A concrete beam is cast with its slab, their tops
 * flush; a steel beam carries the slab on its top flange (deck and studs on it), its top on the
 * slab's soffit.
 */
export function beamDrop(ref: LevelReference, h: number, slab: number, under = false): number {
  if (ref === 'axes') return 0;
  const slabTop = ref === 'slabTop' ? 0 : slab / 2;
  const top = under ? slabTop - slab : slabTop;
  return top - h / 2;
}

/** How far a slab's mid-plane stands off its nodes, m. */
export const slabDrop = (ref: LevelReference, t: number): number => (ref === 'slabTop' ? -t / 2 : 0);

/** How far the top of the floor stands above the nodes, m: where a column is cast up to and its bars wait for the storey above. */
export const floorTopRise = (ref: LevelReference, slab: number): number => (ref === 'slabAxis' ? slab / 2 : 0);

type P2 = [number, number];
const turn = (v: P2, deg: number): P2 => { const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r); return [v[0] * c - v[1] * s, v[0] * s + v[1] * c]; };

/** A column storey's offset off its axis, m in plan, so the point `kind` of its section, `h` along the direction `rotDeg` from global X and `b` across it, stands on the axis. */
export function columnShift(kind: FixedPointKind, own: { b: number; h: number; rotDeg: number }): P2 {
  const [sx, sy] = fixedSigns(kind);
  const p = turn([(sx * own.h) / 2, (sy * own.b) / 2], own.rotDeg);
  return [Math.round(-p[0] * 1e6) / 1e6 + 0, Math.round(-p[1] * 1e6) / 1e6 + 0];
}

/** The fixed point of a section turned `rotDeg` whose outside, in plan, lies toward `out` (each −1, 0 or 1 along global X and Y): its outer face, or its corner where two sides are out. */
export function outerKind(out: P2, rotDeg: number): FixedPointKind {
  const r = (rotDeg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  const sign = (v: number) => Math.abs(v) < 8 * Number.EPSILON ? 0 : Math.sign(v);
  const sh = sign(out[0] * c + out[1] * s), sb = sign(-out[0] * s + out[1] * c);
  return FIXED_POINT_KINDS.find((k) => { const [x, y] = fixedSigns(k); return x === sh && y === sb; }) ?? 'c';
}

export function columnEdgeShift(out: P2, section: { b: number; h: number; rotDeg: number }): P2 {
  const b = turn([0, section.b / 2], section.rotDeg), h = turn([section.h / 2, 0], section.rotDeg);
  return [-out[0] * (Math.abs(b[0]) + Math.abs(h[0])) || 0, -out[1] * (Math.abs(b[1]) + Math.abs(h[1])) || 0];
}
