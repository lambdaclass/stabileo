/**
 * The building's slabs and stairs as they are built, to scale, for the solid and sections views: a
 * joist slab's topping and its ribs one way, a waffle's ribs both ways, a hollow-core floor's
 * planks with their cores, a composite slab's concrete over the deck's ribs with the steel sheet
 * drawn under it, and a stair's flights with their steps and its landings. The analysis keeps the equivalent plate; this
 * is only what is seen, and it is not pickable.
 */
import * as THREE from 'three';
import polygonClipping, { type Polygon, type Ring } from 'polygon-clipping';
import type { P2 } from '../model/building/draw-on-plan';
import { fromSpanFrame, toSpanFrame } from '../model/building/slab-span';
import { ink3 } from '../theme/ink';

export interface SlabDetailSpec {
  /** The group it draws. */
  id?: number;
  outline: P2[];
  /** Its holes, each a loop in plan: left out of the topping, the ribs and the planks. */
  holes?: P2[][];
  /** The slab's top, m. */
  top: number;
  typology: string;
  thickness: number;
  ribs?: { h: number; c: number; spacing: number; rib: number; direction?: 'x' | 'y' };
  /** A hollow-core plank's width and its cores, m. */
  hollowCore?: { width: number; cores: number; diameter: number };
  /** Solid parts of the full depth, as a waffle's drop panels: rectangles in plan. */
  zones?: Array<{ outline: Array<[number, number]>; thickness: number }>;
  /** The direction a one-way slab spans, when it has no ribs to say it. */
  direction?: 'x' | 'y';
  /** The direction its joists, planks or deck ribs run, degrees from X (a waffle's first ribs); over `direction` when given. */
  angle?: number;
  /** A composite slab's deck: its rib height, pitch and the rib's width at the bottom and top, m. */
  deck?: { height: number; pitch: number; bottom: number; top: number };
  color?: number;
}

/** A stair or ramp as built: its flights, its landings with their top at their level, its waist. */
export interface StairDetailSpec {
  id?: number;
  /** Every group it is made of, when PRO keeps its flights and landings apart. */
  parts?: readonly number[];
  flights: Array<{ a: P2; b: P2; zA: number; zB: number; kind: 'stairs' | 'ramp'; risers?: number }>;
  landings: Array<{ z: number; parts: P2[][] }>;
  width: number;
  waist: number;
  /** Put on its supports as loads, so not in the analysis model: drawn see-through. */
  asLoads?: boolean;
  color?: number;
}

/** A wall carried as a load (an infill, a partition): its line, floor, top and thickness; drawn see-through. */
export interface WallDetailSpec { id?: number; a: P2; b: P2; z0: number; z1: number; thickness: number; color?: number }

export const BUILDING_DETAIL = 'buildingDetail';

type Look = { opacity: number; transparent: boolean; depthWrite: boolean };

export function dimBuildingDetail(group: THREE.Object3D | null, dim: boolean): void {
  group?.traverse((c) => {
    const mat = (c as THREE.Mesh).material as THREE.Material | undefined;
    if (!mat || Array.isArray(mat)) return;
    const base = (c.userData.baseLook ??= { opacity: mat.opacity, transparent: mat.transparent, depthWrite: mat.depthWrite }) as Look;
    if (dim) { mat.transparent = true; mat.opacity = Math.min(base.opacity, 0.2); mat.depthWrite = false; }
    else { mat.transparent = base.transparent; mat.opacity = base.opacity; mat.depthWrite = base.depthWrite; }
  });
}

/** Whether a slab of this typology is drawn as built rather than as its plate. */
export const DETAILED_SLABS: ReadonlySet<string> = new Set(['joist', 'waffle', 'hollowCore', 'composite']);

const CONCRETE = () => ink3(0x9ea7ae), STEEL = () => ink3(0x6f9bd1);

/** Triangles gathered into one geometry. */
class Soup {
  pos: number[] = [];
  tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) { this.pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); }
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) { this.tri(a, b, c); this.tri(a, c, d); }
  /** Any geometry, moved by `m`, added as triangles. */
  add(geo: THREE.BufferGeometry, m: THREE.Matrix4) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const p = g.getAttribute('position');
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); this.pos.push(v.x, v.y, v.z); }
    if (g !== geo) g.dispose();
    geo.dispose();
  }
  mesh(color: number): THREE.Mesh | null {
    if (!this.pos.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.85, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
    m.userData.noPick = true;
    m.raycast = () => {};
    return m;
  }
}

/** The chords of a polygon along lines parallel to `along`, at offset `c` across it, its holes left out. */
export function slabChords(outline: readonly P2[], c: number, along: 'x' | 'y', holes: readonly (readonly P2[])[] = []): Array<[P2, P2]> {
  return chordsWithEnds([outline, ...holes], c, along).map((h) => [h.p, h.q]);
}

type Edge = { a: P2; b: P2 };
/** The chords at offset `c` across `along`, each with the edge of the outline or hole it ends on at either end. */
function chordsWithEnds(loops: ReadonlyArray<readonly P2[]>, c: number, along: 'x' | 'y'): Array<{ p: P2; q: P2; ep: Edge; eq: Edge }> {
  const hits: Array<{ t: number; e: Edge }> = [];
  for (const loop of loops) for (let i = 0; i < loop.length; i++) {
    const a = loop[i]!, b = loop[(i + 1) % loop.length]!;
    const [ac, bc, aa, ba] = along === 'x' ? [a.y, b.y, a.x, b.x] : [a.x, b.x, a.y, b.y];
    if ((ac > c) === (bc > c)) continue;
    hits.push({ t: aa + ((c - ac) / (bc - ac)) * (ba - aa), e: { a, b } });
  }
  hits.sort((p, q) => p.t - q.t);
  const at = (t: number): P2 => (along === 'x' ? { x: t, y: c } : { x: c, y: t });
  const out: Array<{ p: P2; q: P2; ep: Edge; eq: Edge }> = [];
  for (let i = 0; i + 1 < hits.length; i += 2) out.push({ p: at(hits[i]!.t), q: at(hits[i + 1]!.t), ep: hits[i]!.e, eq: hits[i + 1]!.e });
  return out;
}

/** A solid slab of the outline, its holes left out, from `z0` up to `z1`. */
function slabOf(s: Soup, outline: readonly P2[], z0: number, z1: number, holes: readonly (readonly P2[])[] = []) {
  const shape = new THREE.Shape(outline.map((p) => new THREE.Vector2(p.x, p.y)));
  for (const h of holes) shape.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p.x, p.y))));
  s.add(new THREE.ExtrudeGeometry(shape, { depth: z1 - z0, bevelEnabled: false }), new THREE.Matrix4().makeTranslation(0, 0, z0));
}

type V2 = THREE.Vector2;

/**
 * A plank's section, its outer loop and its cores' loops (across from the line at `c`, and up from
 * `z0`), run along `along` from the edge `ep` to the edge `eq`: each point of the section ends on the
 * edge's line, so an oblique side or a hole's edge cuts the plank, its cores too, as drawn. A wall
 * whose points all lie across at an offset `inner` says is left out: the next piece of the plank goes on from it.
 */
function plankBetween(s: Soup, outer: V2[], holes: V2[][], along: 'x' | 'y', c: number, ep: Edge, eq: Edge, z0: number, inner: (off: number) => boolean) {
  const onLine = (e: Edge, off: number): number | null => {
    const [ac, bc, aa, ba] = along === 'x' ? [e.a.y, e.b.y, e.a.x, e.b.x] : [e.a.x, e.b.x, e.a.y, e.b.y];
    if (Math.abs(bc - ac) < 1e-9) return null;
    return aa + ((off - ac) / (bc - ac)) * (ba - aa);
  };
  const tris = THREE.ShapeUtils.triangulateShape(outer, holes);
  const P = (e: Edge, v: V2): THREE.Vector3 | null => {
    const t = onLine(e, c + v.x);
    if (t === null) return null;
    return along === 'x' ? new THREE.Vector3(t, c + v.x, z0 + v.y) : new THREE.Vector3(c + v.x, t, z0 + v.y);
  };
  const loops = [outer, ...holes];
  const ends = [ep, eq].map((e) => loops.map((loop) => loop.map((v) => P(e, v))));
  if (ends.some((ls) => ls.some((loop) => loop.some((v) => v === null)))) return;
  const [A, B] = ends as THREE.Vector3[][][];
  const flat = A.flat(), flatB = B.flat();
  for (const [i, j, k] of tris) { s.tri(flat[i]!, flat[j]!, flat[k]!); s.tri(flatB[i]!, flatB[k]!, flatB[j]!); }
  loops.forEach((loop, l) => {
    for (let i = 0; i < loop.length; i++) {
      const j = (i + 1) % loop.length;
      if (Math.abs(loop[i]!.x - loop[j]!.x) < 1e-7 && inner(c + loop[i]!.x)) continue;
      s.quad(A[l]![i]!, A[l]![j]!, B[l]![j]!, B[l]![i]!);
    }
  });
}

const ring = (pts: readonly P2[]): Ring => pts.map((p) => [p.x, p.y] as [number, number]);
const open = (r: Ring): Array<[number, number]> => {
  const out = r.map(([x, y]) => [x, y] as [number, number]);
  const a = out[0], b = out[out.length - 1];
  if (out.length > 1 && a && b && a[0] === b[0] && a[1] === b[1]) out.pop();
  return out;
};

/**
 * A hollow-core plank of section `section` (a polygon in across, up, its cores as holes, centred on
 * 0), laid between `s0` and `s1` across the span `along`, over the part of the slab `region` that
 * strip holds. The strip is cut where the region's boundary turns, so between two cuts every piece of
 * the plank runs from one straight edge to another, and its ends follow the outline, the holes and
 * their corners exactly.
 */
function plankOver(s: Soup, region: Polygon[], section: Polygon, along: 'x' | 'y', s0: number, s1: number, z0: number) {
  const strip: Polygon = along === 'x'
    ? [[[-1e6, s0], [1e6, s0], [1e6, s1], [-1e6, s1], [-1e6, s0]]]
    : [[[s0, -1e6], [s1, -1e6], [s1, 1e6], [s0, 1e6], [s0, -1e6]]];
  const pieces = polygonClipping.intersection(region, strip);
  for (const piece of pieces) {
    const loops = piece.map((r) => open(r).map(([x, y]) => ({ x, y })));
    const cuts = [...new Set(loops.flat().map((p) => (along === 'x' ? p.y : p.x)))].sort((a, b) => a - b);
    // A wall of a piece lies inside the plank unless an edge of the plank runs along it there.
    const edgeAt = (off: number) => loops.some((l) => l.some((p, i) => { const q = l[(i + 1) % l.length]!; const [pa, qa] = along === 'x' ? [p.y, q.y] : [p.x, q.x]; return Math.abs(pa - off) < 1e-7 && Math.abs(qa - off) < 1e-7; }));
    const inner = (off: number) => off > cuts[0]! + 1e-7 && off < cuts[cuts.length - 1]! - 1e-7 && !edgeAt(off);
    for (let k = 0; k + 1 < cuts.length; k++) {
      const lo = cuts[k]!, hi = cuts[k + 1]!;
      if (hi - lo < 1e-6) continue;
      const mid = (lo + hi) / 2;
      const band: Polygon = [[[lo - mid, -1], [hi - mid, -1], [hi - mid, 1e3], [lo - mid, 1e3], [lo - mid, -1]]];
      const shifted: Polygon = section.map((r) => r.map(([u, v]) => [u + (s0 + s1) / 2 - mid, v] as [number, number]));
      const cut = polygonClipping.intersection(shifted, band);
      for (const ch of chordsWithEnds(loops, mid, along)) {
        for (const part of cut) {
          const [o, ...hs] = part.map((r) => open(r).map(([u, v]) => new THREE.Vector2(u, v)));
          if (o && o.length >= 3) plankBetween(s, o, hs, along, mid, ch.ep, ch.eq, z0, inner);
        }
      }
    }
  }
}

/** A cross-section in (across, up) carried along a chord from `p` to `q`. */
function sectionAlong(s: Soup, shape: THREE.Shape, p: P2, q: P2, z0: number) {
  const L = Math.hypot(q.x - p.x, q.y - p.y);
  if (L < 1e-6) return;
  const u = { x: (q.x - p.x) / L, y: (q.y - p.y) / L }, v = { x: -u.y, y: u.x };
  const m = new THREE.Matrix4().set(v.x, 0, u.x, p.x, v.y, 0, u.y, p.y, 0, 1, 0, z0, 0, 0, 0, 1);
  s.add(new THREE.ExtrudeGeometry(shape, { depth: L, bevelEnabled: false, curveSegments: 10 }), m);
}

function bounds(outline: readonly P2[]) {
  const xs = outline.map((p) => p.x), ys = outline.map((p) => p.y);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

/** The angle a slab's system runs at, degrees from X. */
const angleOf = (spec: SlabDetailSpec) => spec.angle ?? ((spec.ribs?.direction ?? spec.direction) === 'y' ? 90 : 0);

/**
 * A slab drawn as built. Its system is laid out in the frame whose x runs along the slab's angle (the
 * joists, the planks, the deck's ribs; a waffle's ribs along both of that frame's axes) and turned
 * back into plan, so a slab at any angle is built as one along X.
 */
function slabDetail(spec: SlabDetailSpec, concrete: Soup, lines: number[]) {
  const deg = angleOf(spec);
  const into = (ps: readonly P2[]) => ps.map((p) => toSpanFrame(p, deg));
  const local = new Soup(), localLines: number[] = [];
  slabAlongX({
    ...spec, outline: into(spec.outline), holes: (spec.holes ?? []).map(into),
    zones: (spec.zones ?? []).map((z) => ({ ...z, outline: into(z.outline.map(([x, y]) => ({ x, y }))).map((p) => [p.x, p.y] as [number, number]) })),
  }, local, localLines);
  const back = (arr: number[], out: number[]) => {
    for (let i = 0; i + 2 < arr.length; i += 3) { const p = fromSpanFrame({ x: arr[i]!, y: arr[i + 1]! }, deg); out.push(p.x, p.y, arr[i + 2]!); }
  };
  back(local.pos, concrete.pos);
  back(localLines, lines);
}

function slabAlongX(spec: SlabDetailSpec, concrete: Soup, lines: number[]) {
  const b = bounds(spec.outline), top = spec.top;
  if (spec.typology === 'joist' || spec.typology === 'waffle') {
    const r = spec.ribs;
    if (!r || r.spacing < 0.05) return;
    slabOf(concrete, spec.outline, top - r.c, top, spec.holes);
    const dirs: Array<'x' | 'y'> = spec.typology === 'waffle' ? ['x', 'y'] : ['x'];
    const zones = (spec.zones ?? []).map((z) => ({ pts: z.outline.map(([x, y]) => ({ x, y })), t: z.thickness }));
    const region = polygonClipping.difference([ring(spec.outline)], ...[...(spec.holes ?? []), ...zones.map((z) => z.pts)].map((h) => [ring(h)] as Polygon));
    const depth = r.h - r.c;
    for (const d of dirs) {
      const [lo, hi] = d === 'x' ? [b.y0, b.y1] : [b.x0, b.x1];
      for (let c = lo + r.spacing / 2; c < hi; c += r.spacing) {
        const section: Polygon = [[[-r.rib / 2, 0], [r.rib / 2, 0], [r.rib / 2, depth], [-r.rib / 2, depth]]];
        plankOver(concrete, region, section, d, c - r.rib / 2, c + r.rib / 2, top - r.h);
      }
    }
    for (const z of zones) slabOf(concrete, z.pts, top - z.t, top - r.c);
    return;
  }
  if (spec.typology === 'hollowCore') {
    const h = spec.thickness, hc = spec.hollowCore ?? { width: 1.2, cores: 6, diameter: Math.min(0.7 * spec.thickness, 0.15) };
    const [lo, hi] = [b.y0, b.y1];
    const region = polygonClipping.difference([ring(spec.outline)], ...(spec.holes ?? []).map((hole) => [ring(hole)] as Polygon));
    for (let s0 = lo; s0 < hi - 0.05; s0 += hc.width) {
      const w = Math.min(hc.width, hi - s0) - 0.01;
      const n = Math.max(1, Math.round(hc.cores * w / hc.width)), pitch = w / n, rr = Math.min(hc.diameter, pitch * 0.8) / 2;
      const cores: Ring[] = Array.from({ length: n }, (_, k) => Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * Math.PI * 2; return [-w / 2 + pitch * (k + 0.5) + rr * Math.cos(a), h / 2 + rr * Math.sin(a)] as [number, number]; }));
      const section: Polygon = [[[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]], ...cores];
      plankOver(concrete, region, section, 'x', s0 + 0.005, s0 + 0.005 + w, top - h);
    }
    return;
  }
  if (spec.typology === 'composite') {
    const dk = spec.deck ?? { height: 0.06, pitch: 0.2, bottom: 0.06, top: 0.11 };
    slabOf(concrete, spec.outline, top - spec.thickness + dk.height, top, spec.holes);
    const [lo, hi] = [b.y0, b.y1];
    const base = top - spec.thickness;
    for (let c = lo + dk.pitch / 2; c < hi; c += dk.pitch) {
      for (const [p, q] of slabChords(spec.outline, c, 'x', spec.holes)) {
        const rib = new THREE.Shape();
        rib.moveTo(-dk.bottom / 2, 0); rib.lineTo(dk.bottom / 2, 0); rib.lineTo(dk.top / 2, dk.height); rib.lineTo(-dk.top / 2, dk.height); rib.closePath();
        sectionAlong(concrete, rib, p, q, base);
        // The sheet under the rib: its bottom and its two webs, as lines along the chord.
        const L = Math.hypot(q.x - p.x, q.y - p.y), u = { x: (q.x - p.x) / L, y: (q.y - p.y) / L }, v = { x: -u.y, y: u.x };
        for (const [x0, z0, x1, z1] of [[-dk.bottom / 2, 0, dk.bottom / 2, 0], [-dk.bottom / 2, 0, -dk.top / 2, dk.height], [dk.bottom / 2, 0, dk.top / 2, dk.height]] as const) {
          for (const pt of [p, q]) lines.push(pt.x + v.x * x0, pt.y + v.y * x0, base + z0 - 0.002, pt.x + v.x * x1, pt.y + v.y * x1, base + z1 - 0.002);
        }
      }
    }
  }
}

/**
 * A flight in section, along it and up from its foot: the steps from the first riser at the foot
 * to the last one onto the landing at its head, the soffit parallel to the line of the nosings a
 * waist below the steps' inner corners; a ramp, the waist under its walking surface.
 */
export function flightProfile(L: number, H: number, kind: 'stairs' | 'ramp', risers: number, waist: number): Array<[number, number]> {
  if (kind === 'ramp' || risers < 1) {
    const c = waist * Math.hypot(1, H / L);
    return [[0, 0], [L, H], [L, H - c], [0, -c]];
  }
  const r = H / risers;
  if (risers === 1) { const lo = Math.min(0, r - waist); return [[0, lo], [L, lo], [L, r], [0, r]]; }
  const t = L / (risers - 1), c = waist * Math.hypot(1, r / t);
  const pts: Array<[number, number]> = [[0, 0]];
  for (let i = 0; i < risers; i++) {
    pts.push([i * t, (i + 1) * r]);
    if (i < risers - 1) pts.push([(i + 1) * t, (i + 1) * r]);
  }
  pts.push([L, H - r - c], [0, -c]);
  return pts;
}

type P3 = { x: number; y: number; z: number };

/** One slab, stair part or wall of the building's detail, as triangles and lines in place. */
export interface DetailPiece {
  /** The groups it draws. */
  of: readonly number[];
  triangles: number[];
  lines: number[];
  color: number;
  /** Nothing in the analysis model carries it: it is a load, drawn see-through. */
  load: boolean;
  /** For a load, the two points it stands between at `p`, the second one's share, and how near, m, the structure must be to one of them to be what holds it. */
  between?: (p: P3) => { from: P3; to: P3; share: number; within?: number };
}

function flightSolid(s: Soup, f0: StairDetailSpec['flights'][number], st: StairDetailSpec): DetailPiece['between'] | null {
  const f = f0.zB >= f0.zA ? f0 : { ...f0, a: f0.b, b: f0.a, zA: f0.zB, zB: f0.zA };
  const L = Math.hypot(f.b.x - f.a.x, f.b.y - f.a.y);
  if (L < 1e-6) return null;
  const shape = new THREE.Shape(flightProfile(L, f.zB - f.zA, f.kind, f.risers ?? 0, st.waist).map(([x, y]) => new THREE.Vector2(x, y)));
  const u = { x: (f.b.x - f.a.x) / L, y: (f.b.y - f.a.y) / L }, v = { x: -u.y, y: u.x };
  const o = { x: f.a.x - v.x * st.width / 2, y: f.a.y - v.y * st.width / 2 };
  // Shape x along the flight, y up, extruded across it.
  const m = new THREE.Matrix4().set(u.x, 0, v.x, o.x, u.y, 0, v.y, o.y, 0, 1, 0, f.zA, 0, 0, 0, 1);
  s.add(new THREE.ExtrudeGeometry(shape, { depth: st.width, bevelEnabled: false }), m);
  return (p) => ({ from: { ...f.a, z: f.zA }, to: { ...f.b, z: f.zB }, share: Math.min(1, Math.max(0, ((p.x - f.a.x) * u.x + (p.y - f.a.y) * u.y) / L)) });
}

/** From a wall's foot or head to the axis of what holds it there, m, at most: a deep beam's whole depth. */
const WALL_REACH = 1;

const only = (id: number | undefined): readonly number[] => (id === undefined ? [] : [id]);

/** Everything `buildBuildingDetail` draws, piece by piece. */
export function detailPieces(slabs: readonly SlabDetailSpec[], stairs: readonly StairDetailSpec[], walls: readonly WallDetailSpec[] = []): DetailPiece[] {
  const out: DetailPiece[] = [];
  for (const s of slabs) {
    const soup = new Soup(), lines: number[] = [];
    slabDetail(s, soup, lines);
    out.push({ of: only(s.id), triangles: soup.pos, lines, color: s.color ?? CONCRETE(), load: false });
  }
  for (const st of stairs) {
    const base = { of: st.parts ?? only(st.id), lines: [], color: st.color ?? CONCRETE(), load: !!st.asLoads };
    for (const f of st.flights) {
      const soup = new Soup(), between = flightSolid(soup, f, st);
      if (between) out.push({ ...base, triangles: soup.pos, between });
    }
    for (const l of st.landings) for (const part of l.parts) {
      const soup = new Soup();
      slabOf(soup, part, l.z - st.waist, l.z);
      out.push({ ...base, triangles: soup.pos });
    }
  }
  for (const w of walls) {
    const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);
    if (L < 1e-6) continue;
    const soup = new Soup(), n = { x: -(w.b.y - w.a.y) / L * w.thickness / 2, y: (w.b.x - w.a.x) / L * w.thickness / 2 };
    slabOf(soup, [{ x: w.a.x - n.x, y: w.a.y - n.y }, { x: w.b.x - n.x, y: w.b.y - n.y }, { x: w.b.x + n.x, y: w.b.y + n.y }, { x: w.a.x + n.x, y: w.a.y + n.y }], w.z0, w.z1);
    out.push({
      of: only(w.id), triangles: soup.pos, lines: [], color: w.color ?? CONCRETE(), load: true,
      between: (p) => ({ within: WALL_REACH, from: { x: p.x, y: p.y, z: w.z0 }, to: { x: p.x, y: p.y, z: w.z1 }, share: Math.min(1, Math.max(0, (p.z - w.z0) / Math.max(1e-9, w.z1 - w.z0))) }),
    });
  }
  return out;
}

export function buildBuildingDetail(slabs: readonly SlabDetailSpec[], stairs: readonly StairDetailSpec[], walls: readonly WallDetailSpec[] = []): THREE.Group | null {
  const solid = new Map<number, Soup>(), loadsOnly = new Map<number, Soup>(), lines: number[] = [];
  for (const p of detailPieces(slabs, stairs, walls)) {
    const m = p.load ? loadsOnly : solid;
    if (!m.has(p.color)) m.set(p.color, new Soup());
    const into = m.get(p.color)!.pos;
    for (const v of p.triangles) into.push(v);
    for (const v of p.lines) lines.push(v);
  }
  const group = new THREE.Group();
  group.name = BUILDING_DETAIL;
  group.userData.noPick = true;
  for (const [color, s] of solid) { const c = s.mesh(color); if (c) group.add(c); }
  for (const [color, s] of loadsOnly) {
    const g = s.mesh(color);
    if (g) { const mat = g.material as THREE.MeshStandardMaterial; mat.transparent = true; mat.opacity = 0.3; mat.depthWrite = false; group.add(g); }
  }
  if (lines.length) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(lines), 3));
    const l = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: STEEL() }));
    l.raycast = () => {};
    group.add(l);
  }
  return group.children.length ? group : null;
}
