/**
 * The building's slabs and stairs as they are built, to scale, for the solid and sections views: a
 * joist slab's topping and its ribs one way, a waffle's ribs both ways, a hollow-core floor's
 * planks with their cores, a composite slab's concrete over the deck's ribs with the steel sheet
 * drawn under it, and a stair's flights with their steps and its landings. The analysis keeps the equivalent plate; this
 * is only what is seen, and it is not pickable.
 */
import * as THREE from 'three';
import type { P2 } from '../model/building/draw-on-plan';
import { ink3 } from '../theme/ink';

export interface SlabDetailSpec {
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
  /** A composite slab's deck: its rib height, pitch and the rib's width at the bottom and top, m. */
  deck?: { height: number; pitch: number; bottom: number; top: number };
}

/** A stair or ramp as built: its flights, its landings with their top at their level, its waist. */
export interface StairDetailSpec {
  flights: Array<{ a: P2; b: P2; zA: number; zB: number; kind: 'stairs' | 'ramp'; risers?: number }>;
  landings: Array<{ z: number; parts: P2[][] }>;
  width: number;
  waist: number;
  /** Put on its supports as loads, so not in the analysis model: drawn see-through. */
  asLoads?: boolean;
}

/** Whether a slab of this typology is drawn as built rather than as its plate. */
export const DETAILED_SLABS: ReadonlySet<string> = new Set(['joist', 'waffle', 'hollowCore', 'composite']);

const CONCRETE = () => ink3(0x9ea7ae), STEEL = () => ink3(0x6f9bd1);

/** Triangles gathered into one geometry. */
class Soup {
  pos: number[] = [];
  tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) { this.pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); }
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) { this.tri(a, b, c); this.tri(a, c, d); }
  /** A box on the plan from `p` to `q`, `w` wide, from `z0` up to `z1`. */
  box(p: P2, q: P2, w: number, z0: number, z1: number) {
    const L = Math.hypot(q.x - p.x, q.y - p.y);
    if (L < 1e-6 || w <= 0 || z1 <= z0) return;
    const n = { x: -(q.y - p.y) / L * w / 2, y: (q.x - p.x) / L * w / 2 };
    const c = [[p, -1], [q, -1], [q, 1], [p, 1]].map(([pt, s]) => ({ x: (pt as P2).x + n.x * (s as number), y: (pt as P2).y + n.y * (s as number) }));
    const lo = c.map((v) => new THREE.Vector3(v.x, v.y, z0)), hi = c.map((v) => new THREE.Vector3(v.x, v.y, z1));
    this.quad(lo[0]!, lo[3]!, lo[2]!, lo[1]!); this.quad(hi[0]!, hi[1]!, hi[2]!, hi[3]!);
    for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; this.quad(lo[k]!, lo[j]!, hi[j]!, hi[k]!); }
  }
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

/**
 * A plank's section `shape` (across from the line at `c`, and up from `z0`) run along `along` from
 * the edge `ep` to the edge `eq`: each point of the section ends on the edge's line, so an oblique
 * side or a hole's edge cuts the plank, its cores too, as drawn.
 */
function plankBetween(s: Soup, shape: THREE.Shape, along: 'x' | 'y', c: number, ep: Edge, eq: Edge, z0: number) {
  const onLine = (e: Edge, off: number): number | null => {
    const [ac, bc, aa, ba] = along === 'x' ? [e.a.y, e.b.y, e.a.x, e.b.x] : [e.a.x, e.b.x, e.a.y, e.b.y];
    if (Math.abs(bc - ac) < 1e-9) return null;
    return aa + ((off - ac) / (bc - ac)) * (ba - aa);
  };
  const { shape: outer, holes } = shape.extractPoints(10);
  // Triangulated first: it drops each loop's repeated last point in place, which the walls must not have either.
  const tris = THREE.ShapeUtils.triangulateShape(outer, holes);
  const P = (e: Edge, v: THREE.Vector2): THREE.Vector3 | null => {
    const t = onLine(e, c + v.x);
    if (t === null) return null;
    return along === 'x' ? new THREE.Vector3(t, c + v.x, z0 + v.y) : new THREE.Vector3(c + v.x, t, z0 + v.y);
  };
  const ends = [ep, eq].map((e) => [outer, ...holes].map((loop) => loop.map((v) => P(e, v))));
  if (ends.some((loops) => loops.some((loop) => loop.some((v) => v === null)))) return;
  const [A, B] = ends as THREE.Vector3[][][];
  // The two caps, the section laid on each end's line.
  const flat = [...A[0]!, ...A.slice(1).flat()], flatB = [...B[0]!, ...B.slice(1).flat()];
  for (const [i, j, k] of tris) { s.tri(flat[i]!, flat[j]!, flat[k]!); s.tri(flatB[i]!, flatB[k]!, flatB[j]!); }
  // The sides and the cores' walls, from end to end.
  A.forEach((loop, l) => { for (let i = 0; i < loop.length; i++) { const j = (i + 1) % loop.length; s.quad(loop[i]!, loop[j]!, B[l]![j]!, B[l]![i]!); } });
}

/** A cross-section in (across, up) carried along a chord from `p` to `q`. */
function sectionAlong(s: Soup, shape: THREE.Shape, p: P2, q: P2, z0: number) {
  const L = Math.hypot(q.x - p.x, q.y - p.y);
  if (L < 1e-6) return;
  const u = { x: (q.x - p.x) / L, y: (q.y - p.y) / L }, v = { x: -u.y, y: u.x };
  const m = new THREE.Matrix4().set(v.x, 0, u.x, p.x, v.y, 0, u.y, p.y, 0, 1, 0, z0, 0, 0, 0, 1);
  s.add(new THREE.ExtrudeGeometry(shape, { depth: L, bevelEnabled: false, curveSegments: 10 }), m);
}

/** The parts of a chord along `d` at offset `c` outside the solid zones. */
function outsideZones(p: P2, q: P2, d: 'x' | 'y', c: number, zones: ReadonlyArray<{ x0: number; x1: number; y0: number; y1: number }>): Array<[P2, P2]> {
  const at = (v: number): P2 => (d === 'x' ? { x: v, y: c } : { x: c, y: v });
  let parts: Array<[number, number]> = [[d === 'x' ? Math.min(p.x, q.x) : Math.min(p.y, q.y), d === 'x' ? Math.max(p.x, q.x) : Math.max(p.y, q.y)]];
  for (const z of zones) {
    const [a0, a1, b0, b1] = d === 'x' ? [z.y0, z.y1, z.x0, z.x1] : [z.x0, z.x1, z.y0, z.y1];
    if (c < a0 || c > a1) continue;
    parts = parts.flatMap(([u, v]) => [[u, Math.min(v, b0)], [Math.max(u, b1), v]] as Array<[number, number]>).filter(([u, v]) => v - u > 1e-3);
  }
  return parts.map(([u, v]) => [at(u), at(v)]);
}

function bounds(outline: readonly P2[]) {
  const xs = outline.map((p) => p.x), ys = outline.map((p) => p.y);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

function slabDetail(spec: SlabDetailSpec, concrete: Soup, lines: number[]) {
  const b = bounds(spec.outline), top = spec.top;
  if (spec.typology === 'joist' || spec.typology === 'waffle') {
    const r = spec.ribs;
    if (!r || r.spacing < 0.05) return;
    slabOf(concrete, spec.outline, top - r.c, top, spec.holes);
    const dirs: Array<'x' | 'y'> = spec.typology === 'waffle' ? ['x', 'y'] : [r.direction ?? 'x'];
    const zones = (spec.zones ?? []).map((z) => { const xs = z.outline.map(([x]) => x), ys = z.outline.map(([, y]) => y); return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), t: z.thickness }; });
    for (const d of dirs) {
      const [lo, hi] = d === 'x' ? [b.y0, b.y1] : [b.x0, b.x1];
      for (let c = lo + r.spacing / 2; c < hi; c += r.spacing) {
        for (const [p, q] of slabChords(spec.outline, c, d, spec.holes)) for (const [pp, qq] of outsideZones(p, q, d, c, zones)) concrete.box(pp, qq, r.rib, top - r.h, top - r.c);
      }
    }
    for (const z of zones) concrete.box({ x: z.x0, y: (z.y0 + z.y1) / 2 }, { x: z.x1, y: (z.y0 + z.y1) / 2 }, z.y1 - z.y0, top - z.t, top - r.c);
    return;
  }
  if (spec.typology === 'hollowCore') {
    const h = spec.thickness, hc = spec.hollowCore ?? { width: 1.2, cores: 6, diameter: Math.min(0.7 * spec.thickness, 0.15) };
    const d = spec.ribs?.direction ?? spec.direction ?? 'x';
    const [lo, hi] = d === 'x' ? [b.y0, b.y1] : [b.x0, b.x1];
    for (let s0 = lo; s0 < hi - 0.05; s0 += hc.width) {
      const w = Math.min(hc.width, hi - s0) - 0.01, cc = s0 + w / 2 + 0.005;
      for (const ch of chordsWithEnds([spec.outline, ...(spec.holes ?? [])], cc, d)) {
        const shape = new THREE.Shape();
        shape.moveTo(-w / 2, 0); shape.lineTo(w / 2, 0); shape.lineTo(w / 2, h); shape.lineTo(-w / 2, h); shape.closePath();
        const n = Math.max(1, Math.round(hc.cores * w / hc.width)), pitch = w / n, rr = Math.min(hc.diameter, pitch * 0.8) / 2;
        for (let k = 0; k < n; k++) { const hole = new THREE.Path(); hole.absarc(-w / 2 + pitch * (k + 0.5), h / 2, rr, 0, Math.PI * 2, true); shape.holes.push(hole); }
        plankBetween(concrete, shape, d, cc, ch.ep, ch.eq, top - h);
      }
    }
    return;
  }
  if (spec.typology === 'composite') {
    const dk = spec.deck ?? { height: 0.06, pitch: 0.2, bottom: 0.06, top: 0.11 };
    const d = spec.ribs?.direction ?? spec.direction ?? 'x';
    slabOf(concrete, spec.outline, top - spec.thickness + dk.height, top, spec.holes);
    const [lo, hi] = d === 'x' ? [b.y0, b.y1] : [b.x0, b.x1];
    const base = top - spec.thickness;
    for (let c = lo + dk.pitch / 2; c < hi; c += dk.pitch) {
      for (const [p, q] of slabChords(spec.outline, c, d, spec.holes)) {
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

function stairDetail(st: StairDetailSpec, s: Soup) {
  for (const f0 of st.flights) {
    const f = f0.zB >= f0.zA ? f0 : { ...f0, a: f0.b, b: f0.a, zA: f0.zB, zB: f0.zA };
    const L = Math.hypot(f.b.x - f.a.x, f.b.y - f.a.y);
    if (L < 1e-6) continue;
    const shape = new THREE.Shape(flightProfile(L, f.zB - f.zA, f.kind, f.risers ?? 0, st.waist).map(([x, y]) => new THREE.Vector2(x, y)));
    const u = { x: (f.b.x - f.a.x) / L, y: (f.b.y - f.a.y) / L }, v = { x: -u.y, y: u.x };
    const o = { x: f.a.x - v.x * st.width / 2, y: f.a.y - v.y * st.width / 2 };
    // Shape x along the flight, y up, extruded across it.
    const m = new THREE.Matrix4().set(u.x, 0, v.x, o.x, u.y, 0, v.y, o.y, 0, 1, 0, f.zA, 0, 0, 0, 1);
    s.add(new THREE.ExtrudeGeometry(shape, { depth: st.width, bevelEnabled: false }), m);
  }
  for (const l of st.landings) for (const part of l.parts) slabOf(s, part, l.z - st.waist, l.z);
}

export function buildBuildingDetail(slabs: readonly SlabDetailSpec[], stairs: readonly StairDetailSpec[]): THREE.Group | null {
  if (!slabs.length && !stairs.length) return null;
  const concrete = new Soup(), loadsOnly = new Soup(), lines: number[] = [];
  for (const s of slabs) slabDetail(s, concrete, lines);
  for (const st of stairs) stairDetail(st, st.asLoads ? loadsOnly : concrete);
  const group = new THREE.Group();
  group.name = 'buildingDetail';
  group.userData.noPick = true;
  const c = concrete.mesh(CONCRETE());
  if (c) group.add(c);
  const g = loadsOnly.mesh(CONCRETE());
  if (g) { const mat = g.material as THREE.MeshStandardMaterial; mat.transparent = true; mat.opacity = 0.3; mat.depthWrite = false; group.add(g); }
  if (lines.length) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(lines), 3));
    const l = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: STEEL() }));
    l.raycast = () => {};
    group.add(l);
  }
  return group.children.length ? group : null;
}
