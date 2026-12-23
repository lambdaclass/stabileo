/**
 * A joint's finite element model as three.js objects. Before the analysis, the plates are solids
 * cut from their outlines; after it, they are their meshes given thickness, displaced by the
 * deformation and painted with a field. Bolts are shanks with a head and a nut, welds are the
 * beads and collars they are laid as (`weld-shape`). Store-free: the viewer owns the scene.
 */
import * as THREE from 'three';
import { colourFor, type ColourMap } from './colour-maps';
import { COLORS } from './selection-helpers';
import { ink3 } from '../theme/ink';
import { CONCRETE_FIELDS, blockPreview, blockRange, blockResult, isConcreteField } from './joint-fe-block';
import type { FeAnalysis, FeBoltGeometry, FeBoltResult, FeCaseResult, FeFilletGeometry, FeJointGeometry, FePlateGeometry, FePlateResult, FeWeldResult, Vec3 } from '../connection/fe/types';
import { weldSolids, type WeldSolid } from '../connection/fe/weld-shape';

export const JOINT_FE_FIELDS = ['stress', 'principalStress', 'plasticStrain', 'averagedStrain', 'utilization', 'displacement', 'contactPressure', ...CONCRETE_FIELDS] as const;
export type JointFeField = (typeof JOINT_FE_FIELDS)[number];

export const JOINT_FE_UNITS: Record<JointFeField, string> = { stress: 'MPa', principalStress: 'MPa', plasticStrain: '%', averagedStrain: '%', utilization: '', displacement: 'mm', contactPressure: 'MPa', concreteCompression: 'MPa', concreteCracking: '' };

/** The fields an analysis can show: those of the concrete only when it has a block, the principal stress when the engine gave it. */
export const fieldsOf = (analysis: FeAnalysis | null | undefined): JointFeField[] => JOINT_FE_FIELDS.filter((f) => (!isConcreteField(f) || !!analysis?.block) && (f !== 'principalStress' || !!analysis?.plates[0]?.principalStress));

/** The colours a field is painted in: a signed one from compression blue to tension vermillion, the others from low to high. */
export const fieldMap = (field: JointFeField): ColourMap => (field === 'principalStress' ? 'diverging' : 'shell');

/** The larger in magnitude of two values, with its sign. */
const larger = (a: number, b: number) => (Math.abs(b) > Math.abs(a) ? b : a);

const KPA_TO_MPA = 1e-3;
const M_TO_MM = 1e3;

/** The principal stress at each node of a plate on each face, MPa: behind its normal and in front of it. */
export function plateFaces(plate: FePlateResult): [number[], number[]] | null {
  const p = plate.principalStress;
  return p ? [p.map((f) => f[0] * KPA_TO_MPA), p.map((f) => f[1] * KPA_TO_MPA)] : null;
}

/** The field at each node of a plate, in the unit it is shown in; for the principal stress, the face where it is larger. */
export function plateField(plate: FePlateResult, field: JointFeField, strainLimit: number): number[] {
  switch (field) {
    case 'concreteCompression': case 'concreteCracking': return plate.nodes.map(() => 0);
    case 'stress': return plate.stress.map((s) => s * KPA_TO_MPA);
    case 'principalStress': return (plate.principalStress ?? plate.stress.map(() => [0, 0] as [number, number])).map(([a, b]) => larger(a, b) * KPA_TO_MPA);
    case 'plasticStrain': return plate.plasticStrain.map((e) => e * 100);
    case 'averagedStrain': return (plate.regularizedStrain ?? plate.plasticStrain).map((e) => e * 100);
    case 'utilization': return (plate.regularizedStrain ?? plate.plasticStrain).map((e) => e / strainLimit);
    case 'displacement': return plate.displacement.map((d) => Math.hypot(d[0], d[1], d[2]) * M_TO_MM);
    case 'contactPressure': return plate.contactPressure.map((p) => p * KPA_TO_MPA);
  }
}

/** A bolt's stress on its shank, combining its pull and its shear (von Mises), kPa. */
const boltStress = (bolt: FeBoltResult, shape: FeBoltGeometry) => {
  const area = (Math.PI * shape.diameter * shape.diameter) / 4;
  return Math.hypot(bolt.tension / area, Math.sqrt(3) * (bolt.shear / area));
};

/** A bolt's value of a field in the unit it is shown in, or null for a field it has none of; `ratio` is its worst check. */
export function boltField(bolt: FeBoltResult, shape: FeBoltGeometry, field: JointFeField, ratio: number): number | null {
  switch (field) {
    case 'stress': return boltStress(bolt, shape) * KPA_TO_MPA;
    case 'principalStress': return (bolt.tension / ((Math.PI * shape.diameter * shape.diameter) / 4)) * KPA_TO_MPA;
    case 'plasticStrain': case 'averagedStrain': {
      const grip = Math.hypot(shape.end[0] - shape.head[0], shape.end[1] - shape.head[1], shape.end[2] - shape.head[2]);
      return grip > 0 ? (bolt.plasticElongation / grip) * 100 : 0;
    }
    case 'utilization': return ratio;
    default: return null;
  }
}

/** A weld's value of a field at one of its points along the seam, or null for a field it has none of. */
export function weldPointField(point: FeWeldResult['points'][number], field: JointFeField): number | null {
  switch (field) {
    case 'stress': return point.equivalentStress * KPA_TO_MPA;
    case 'principalStress': return point.stress[0] * KPA_TO_MPA;
    case 'plasticStrain': case 'averagedStrain': return point.plasticStrain * 100;
    case 'utilization': return point.utilization;
    default: return null;
  }
}

/**
 * The scale a field is painted on. The principal stress, signed, runs as far below zero as above
 * it, so zero sits in its middle. Stress and plastic strain stop at the largest value outside the
 * rings around the bolt holes, which stay elastic and would otherwise take the whole scale; the
 * welds and, given the joint's geometry, the bolts, which are painted on the same scale, take part.
 * A field that is zero everywhere keeps a nominal span, so it paints as the bottom of the scale.
 */
export function fieldRange(analysis: FeAnalysis, field: JointFeField, strainLimit: number, geometry?: FeJointGeometry | null): { min: number; max: number } {
  if (field === 'utilization') return { min: 0, max: 1 };
  if (isConcreteField(field)) return analysis.block ? blockRange(analysis.block, field) : { min: 0, max: 1 };
  if (field === 'principalStress') {
    let most = 0;
    for (const p of analysis.plates) {
      const faces = plateFaces(p);
      if (!faces) continue;
      const outside = new Set<number>();
      p.quads.forEach((q, k) => { if (!p.bearingZone[k]) for (const i of q) outside.add(i); });
      for (const i of outside) most = Math.max(most, Math.abs(faces[0][i]!), Math.abs(faces[1][i]!));
    }
    for (const w of analysis.welds) for (const point of w.points) most = Math.max(most, Math.abs(weldPointField(point, field) ?? 0));
    const shapes = new Map((geometry?.bolts ?? []).map((b) => [b.id, b]));
    for (const b of analysis.bolts) { const shape = shapes.get(b.id); if (shape) most = Math.max(most, Math.abs(boltField(b, shape, field, 0) ?? 0)); }
    const m = most > 0 ? most : 1;
    return { min: -m, max: m };
  }
  let max = 0;
  for (const p of analysis.plates) {
    if (field === 'stress') max = Math.max(max, p.maxStress * KPA_TO_MPA);
    else if (field === 'plasticStrain') max = Math.max(max, p.maxPlasticStrain * 100);
    else if (field === 'averagedStrain') max = Math.max(max, (p.maxRegularizedStrain ?? p.maxPlasticStrain) * 100);
    else for (const v of plateField(p, field, strainLimit)) max = Math.max(max, v);
  }
  for (const w of analysis.welds) for (const point of w.points) max = Math.max(max, weldPointField(point, field) ?? 0);
  const shapes = new Map((geometry?.bolts ?? []).map((b) => [b.id, b]));
  for (const b of analysis.bolts) { const shape = shapes.get(b.id); if (shape) max = Math.max(max, boltField(b, shape, field, 0) ?? 0); }
  return { min: 0, max: max > 0 ? max : field === 'plasticStrain' || field === 'averagedStrain' ? strainLimit * 100 : 1 };
}

/** The largest ratio of a part's checks that decide: a plate or a weld by its id, a bolt with its bearing on every plate. */
export function partRatio(result: FeCaseResult, id: string): number {
  let worst = 0;
  for (const c of result.checks) if (c.decides && (c.part === id || c.part.startsWith(`${id}@`))) worst = Math.max(worst, c.ratio);
  return worst;
}

/** The scale that draws the largest displacement as a twentieth of the joint's size. */
export function deformationScale(analysis: FeAnalysis): number {
  const box = new THREE.Box3();
  let largest = 0;
  for (const p of analysis.plates) {
    for (const n of p.nodes) box.expandByPoint(new THREE.Vector3(n[0], n[1], n[2]));
    for (const d of p.displacement) largest = Math.max(largest, Math.hypot(d[0], d[1], d[2]));
  }
  if (box.isEmpty() || largest <= 0) return 1;
  const raw = (0.05 * box.getSize(new THREE.Vector3()).length()) / largest;
  if (raw <= 1) return 1;
  const decade = 10 ** Math.floor(Math.log10(raw));
  const lead = raw / decade;
  return (lead >= 5 ? 5 : lead >= 2 ? 2 : 1) * decade;
}

const v3 = (a: Vec3) => new THREE.Vector3(a[0], a[1], a[2]);
const steel = () => COLORS.frame;
const connectionSteel = () => ink3(0x8fb4d9);
const fastener = () => ink3(0x5d6b78);
const weldMetal = () => ink3(0xe0a030);
const buttMetal = () => ink3(0xc2702e);
const edge = () => ink3(0x1d2731);
const failing = () => COLORS.nodeSelected;

/**
 * A plate's outline as drawn: a wall of a member carried past the edges where it meets another
 * wall at a square corner, to that wall's outside face, so the corner of an angle, a channel or a
 * tube is drawn whole. The analysis keeps the walls on their mid-lines.
 */
export function drawnOutline(plate: FePlateGeometry): [number, number][] {
  const [low, high] = plate.reach ?? [0, 0];
  if (!low && !high) return plate.outline;
  const vs = plate.outline.map((p) => p[1]), lo = Math.min(...vs), hi = Math.max(...vs);
  return plate.outline.map(([x, y]) => [x, Math.abs(y - lo) < 1e-9 ? y - low : Math.abs(y - hi) < 1e-9 ? y + high : y]);
}

function plateSolid(plate: FePlateGeometry, colour: number): THREE.Object3D {
  const shape = new THREE.Shape(drawnOutline(plate).map(([x, y]) => new THREE.Vector2(x, y)));
  for (const hole of plate.openings) shape.holes.push(new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, y))));
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: plate.thickness, bevelEnabled: false, curveSegments: 1 });
  geometry.translate(0, 0, -plate.thickness / 2);
  const u = v3(plate.u), v = v3(plate.v), n = new THREE.Vector3().crossVectors(u, v);
  geometry.applyMatrix4(new THREE.Matrix4().makeBasis(u, v, n).setPosition(v3(plate.origin)));
  const group = new THREE.Group();
  group.name = plate.id;
  group.add(new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color: colour, side: THREE.DoubleSide })));
  group.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 30), new THREE.LineBasicMaterial({ color: edge() })));
  return group;
}

/**
 * The root fillet of a rolled member: the quarter round filling the corner where the faces of two
 * of its walls meet, along the stretch where both are laid. Named after the member's walls, so it
 * is shown and faded with them.
 */
function filletSolid(fillet: FeFilletGeometry, colour: number): THREE.Object3D {
  const SEGMENTS = 8;
  const [a, b] = fillet.faces.map(v3) as [THREE.Vector3, THREE.Vector3];
  const r = fillet.radius;
  const profile: THREE.Vector3[] = [new THREE.Vector3(), a.clone().multiplyScalar(r)];
  const centre = a.clone().add(b).multiplyScalar(r);
  for (let k = 1; k < SEGMENTS; k++) {
    const t = (k / SEGMENTS) * Math.PI / 2;
    profile.push(centre.clone().sub(b.clone().multiplyScalar(r * Math.cos(t))).sub(a.clone().multiplyScalar(r * Math.sin(t))));
  }
  profile.push(b.clone().multiplyScalar(r));
  const ends = [v3(fillet.from), v3(fillet.until)];
  const positions: number[] = [];
  for (const end of ends) for (const p of profile) positions.push(end.x + p.x, end.y + p.y, end.z + p.z);
  const n = profile.length, index: number[] = [];
  for (let k = 1; k < n - 1; k++) index.push(0, k, k + 1, n, n + k + 1, n + k);
  for (let k = 0; k < n; k++) {
    const next = (k + 1) % n;
    index.push(k, n + k, n + next, k, n + next, next);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const group = new THREE.Group();
  group.name = `${fillet.member}/root`;
  group.add(new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color: colour, side: THREE.DoubleSide })));
  return group;
}

function nearestDisplacement(plate: FePlateResult | undefined, point: THREE.Vector3): THREE.Vector3 {
  if (!plate) return new THREE.Vector3();
  let best = Infinity, at = -1;
  for (let i = 0; i < plate.nodes.length; i++) {
    const n = plate.nodes[i]!;
    const d = (n[0] - point.x) ** 2 + (n[1] - point.y) ** 2 + (n[2] - point.z) ** 2;
    if (d < best) { best = d; at = i; }
  }
  return at < 0 ? new THREE.Vector3() : v3(plate.displacement[at]!);
}

function bar(from: THREE.Vector3, until: THREE.Vector3, radius: number, sides: number, colour: number): THREE.Mesh | null {
  const axis = new THREE.Vector3().subVectors(until, from), length = axis.length();
  if (length < 1e-9) return null;
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, sides), new THREE.MeshLambertMaterial({ color: colour }));
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.clone().divideScalar(length));
  mesh.position.copy(from).addScaledVector(axis, 0.5);
  return mesh;
}

function boltSolid(bolt: FeBoltGeometry, head: THREE.Vector3, end: THREE.Vector3, colour: number): THREE.Object3D {
  const group = new THREE.Group();
  group.name = bolt.id;
  const axis = new THREE.Vector3().subVectors(end, head).normalize();
  const cap = 0.6 * bolt.diameter;
  const add = (m: THREE.Mesh | null) => { if (m) group.add(m); };
  add(bar(head, end, bolt.diameter / 2, 16, colour));
  add(bar(head.clone().addScaledVector(axis, -cap), head, bolt.headDiameter / 2, 6, colour));
  if (!bolt.anchored) add(bar(end, end.clone().addScaledVector(axis, cap), bolt.headDiameter / 2, 6, colour));
  return group;
}

/** Stations along a seam its colour is taken at, when it is painted with a field. */
const WELD_STATIONS = 24;
/** Faces of a weld's section meeting at less than this are shaded as one smooth face. */
const SMOOTH = Math.cos(Math.PI / 5);

/**
 * A weld solid swept from one end of its seam to the other: one strip per side of its section, its
 * convex face shaded smooth and its legs flat, and both ends closed. `tint` colours it at each
 * station along the seam (0 at its start, 1 at its end); none paints it in one colour.
 */
function sweptWeld(ends: [THREE.Vector3[], THREE.Vector3[]], tint: ((t: number) => THREE.Color) | null): THREE.BufferGeometry {
  const [p, q] = ends, n = p.length, steps = tint ? WELD_STATIONS : 1;
  const along = new THREE.Vector3().subVectors(q.reduce((m, x) => m.add(x), new THREE.Vector3()), p.reduce((m, x) => m.add(x), new THREE.Vector3())).normalize();
  const middle = p.reduce((m, x) => m.add(x), new THREE.Vector3()).divideScalar(n);
  const sideNormal = (k: number) => {
    const e = new THREE.Vector3().subVectors(p[(k + 1) % n]!, p[k]!), m = new THREE.Vector3().crossVectors(e, along).normalize();
    const out = new THREE.Vector3().addVectors(p[k]!, p[(k + 1) % n]!).multiplyScalar(0.5).sub(middle);
    return m.dot(out) < 0 ? m.negate() : m;
  };
  const sides = Array.from({ length: n }, (_, k) => sideNormal(k));
  /** The normal at corner `k` of the section on the side that runs from `side`: smooth with the other side meeting there when they are nearly in line. */
  const at = (k: number, side: number) => {
    const own = sides[side]!, other = sides[side === k ? (k + n - 1) % n : k]!;
    return own.dot(other) > SMOOTH ? own.clone().add(other).normalize() : own;
  };
  const ring = (t: number) => p.map((a, k) => a.clone().lerp(q[k]!, t));
  const rings = Array.from({ length: steps + 1 }, (_, s) => ring(s / steps));
  const tints = tint ? rings.map((_, s) => tint(s / steps)) : null;
  const positions: number[] = [], normals: number[] = [], colours: number[] = [];
  const put = (x: THREE.Vector3, normal: THREE.Vector3, station: number) => {
    positions.push(x.x, x.y, x.z); normals.push(normal.x, normal.y, normal.z);
    if (tints) { const c = tints[station]!; colours.push(c.r, c.g, c.b); }
  };
  const back = along.clone().negate();
  for (let k = 1; k < n - 1; k++) {
    put(rings[0]![0]!, back, 0); put(rings[0]![k + 1]!, back, 0); put(rings[0]![k]!, back, 0);
    put(rings[steps]![0]!, along, steps); put(rings[steps]![k]!, along, steps); put(rings[steps]![k + 1]!, along, steps);
  }
  for (let s = 0; s < steps; s++) for (let k = 0; k < n; k++) {
    const j = (k + 1) % n, a = rings[s]!, b = rings[s + 1]!, nk = at(k, k), nj = at(j, k);
    put(a[k]!, nk, s); put(a[j]!, nj, s); put(b[j]!, nj, s + 1);
    put(a[k]!, nk, s); put(b[j]!, nj, s + 1); put(b[k]!, nk, s + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  if (tints) geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  return geometry;
}

/**
 * The welds as solids, one group per weld named after it: both fillets of a seam welded on both
 * sides together. `shift` moves each end of a seam, for the deformed shape; `colour` paints a weld
 * in one colour, or `paint` along its seam, where it gives one.
 */
function weldGroups(geometry: FeJointGeometry, colour: (solid: WeldSolid) => number, shift?: (point: Vec3, plate: string) => THREE.Vector3, paint?: (solid: WeldSolid, t: number) => number | null): THREE.Object3D[] {
  const seams = new Map([...geometry.welds, ...(geometry.butts ?? [])].map((w) => [w.id, w]));
  const groups = new Map<string, THREE.Group>();
  for (const solid of weldSolids(geometry)) {
    const seam = seams.get(solid.id)!;
    const moves = shift ? [shift(seam.from, seam.plate), shift(seam.until, seam.plate)] : null;
    const ends = solid.sections.map((section, end) => section.map((x) => (moves ? v3(x).add(moves[end]!) : v3(x)))) as [THREE.Vector3[], THREE.Vector3[]];
    const painted = !!paint && paint(solid, 0) !== null;
    const shape = sweptWeld(ends, painted ? (t) => new THREE.Color(paint!(solid, t) ?? colour(solid)) : null);
    let group = groups.get(solid.id);
    if (!group) { group = new THREE.Group(); group.name = solid.id; group.userData.weld = solid.kind; groups.set(solid.id, group); }
    group.add(new THREE.Mesh(shape, painted ? new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }) : new THREE.MeshLambertMaterial({ color: colour(solid), side: THREE.DoubleSide })));
    group.add(new THREE.LineSegments(new THREE.EdgesGeometry(shape, 40), new THREE.LineBasicMaterial({ color: edge(), transparent: true, opacity: 0.55 })));
  }
  return [...groups.values()];
}

/** The joint as assembled, before any analysis. */
export function buildJointPreview(geometry: FeJointGeometry): THREE.Group {
  const group = new THREE.Group();
  for (const plate of geometry.plates) group.add(plateSolid(plate, plate.part === plate.id ? connectionSteel() : steel()));
  for (const fillet of geometry.fillets ?? []) group.add(filletSolid(fillet, steel()));
  for (const bolt of geometry.bolts) group.add(boltSolid(bolt, v3(bolt.head), v3(bolt.end), fastener()));
  for (const weld of weldGroups(geometry, (w) => (w.kind === 'butt' ? buttMetal() : weldMetal()))) group.add(weld);
  if (geometry.block) group.add(blockPreview(geometry.block));
  return group;
}

export interface JointResultView {
  field: JointFeField;
  range: { min: number; max: number };
  /** Factor on the displacements drawn. */
  deformation: number;
  mesh: boolean;
  strainLimit: number;
}

/**
 * How far a node of a wall on its first or last edge across is drawn past it, to close the outside
 * of a square corner with the wall it meets there, as `drawnOutline` does for the plate's outline.
 */
export function cornerReach(shape: FePlateGeometry | undefined): (node: Vec3) => Vec3 {
  const [low, high] = shape?.reach ?? [0, 0];
  if (!shape || (!low && !high)) return () => [0, 0, 0];
  const vs = shape.outline.map((p) => p[1]), lo = Math.min(...vs), hi = Math.max(...vs), v = shape.v, o = shape.origin;
  return (n) => {
    const y = (n[0] - o[0]) * v[0] + (n[1] - o[1]) * v[1] + (n[2] - o[2]) * v[2];
    const k = Math.abs(y - lo) < 1e-6 ? -low : Math.abs(y - hi) < 1e-6 ? high : 0;
    return [v[0] * k, v[1] * k, v[2] * k];
  };
}

function plateResultMesh(plate: FePlateResult, shape: FePlateGeometry | undefined, view: JointResultView): THREE.Object3D {
  const count = plate.nodes.length;
  const reach = cornerReach(shape);
  const normal = shape ? new THREE.Vector3().crossVectors(v3(shape.u), v3(shape.v)).normalize() : new THREE.Vector3(0, 0, 1);
  const half = (shape?.thickness ?? 0) / 2;
  const values = plateField(plate, view.field, view.strainLimit);
  const faces = view.field === 'principalStress' ? plateFaces(plate) : null;
  const map = fieldMap(view.field);
  const positions = new Float32Array(count * 6), colours = new Float32Array(count * 6);
  const colour = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const n = plate.nodes[i]!, d = plate.displacement[i]!, r = reach(n);
    for (const [side, at] of [[1, i], [-1, i + count]] as const) {
      const value = faces ? faces[side > 0 ? 1 : 0][i]! : values[i]!;
      colour.setHex(isConcreteField(view.field) ? steel() : colourFor(map, value, view.range.min, view.range.max));
      for (let k = 0; k < 3; k++) positions[3 * at + k] = n[k]! + r[k]! + view.deformation * d[k]! + side * half * normal.getComponent(k);
      colours[3 * at] = colour.r; colours[3 * at + 1] = colour.g; colours[3 * at + 2] = colour.b;
    }
  }
  const index: number[] = [];
  const edges = new Map<string, { a: number; b: number; uses: number }>();
  const mark = (a: number, b: number) => {
    const key = a < b ? `${a}:${b}` : `${b}:${a}`, seen = edges.get(key);
    if (seen) seen.uses += 1; else edges.set(key, { a, b, uses: 1 });
  };
  for (const [a, b, c, d] of plate.quads) {
    index.push(a, b, c, a, c, d, a + count, c + count, b + count, a + count, d + count, c + count);
    mark(a, b); mark(b, c); mark(c, d); mark(d, a);
  }
  const lines: number[] = [];
  for (const e of edges.values()) {
    if (view.mesh || e.uses === 1) lines.push(e.a, e.b, e.a + count, e.b + count);
    if (e.uses === 1) { index.push(e.a, e.a + count, e.b + count, e.a, e.b + count, e.b); lines.push(e.a, e.a + count); }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  geometry.setIndex(index);
  const wire = new THREE.BufferGeometry();
  wire.setAttribute('position', geometry.getAttribute('position'));
  wire.setIndex(lines);
  const group = new THREE.Group();
  group.name = plate.id;
  group.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })));
  group.add(new THREE.LineSegments(wire, new THREE.LineBasicMaterial({ color: edge(), transparent: true, opacity: view.mesh ? 0.35 : 0.8 })));
  return group;
}

/**
 * The plates' edges where they stand before the analysis, faint: the reference a deformed shape
 * drawn many times larger than it is is read against.
 */
function undeformedOutline(geometry: FeJointGeometry): THREE.Object3D {
  const group = new THREE.Group();
  group.name = 'undeformed';
  const material = new THREE.LineBasicMaterial({ color: edge(), transparent: true, opacity: 0.3, depthWrite: false });
  for (const plate of geometry.plates) {
    const solid = plateSolid(plate, 0);
    const lines = solid.children.find((c) => (c as THREE.LineSegments).isLineSegments) as THREE.LineSegments;
    for (const c of solid.children) if (c !== lines) { const m = c as THREE.Mesh; m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    (lines.material as THREE.Material).dispose();
    lines.material = material;
    group.add(lines);
  }
  return group;
}

/** The joint under one combination: the plates' meshes with the field, and the bolts and welds moved with them. */
export function buildJointResult(geometry: FeJointGeometry, result: FeCaseResult, view: JointResultView): THREE.Group {
  const group = new THREE.Group();
  const shapes = new Map(geometry.plates.map((p) => [p.id, p]));
  const plates = new Map(result.analysis.plates.map((p) => [p.id, p]));
  const moved = (point: Vec3, plateId: string | undefined) => {
    const p = v3(point);
    return p.addScaledVector(nearestDisplacement(plateId ? plates.get(plateId) : undefined, p), view.deformation);
  };
  const rated = (id: string, idle: number) => {
    const ratio = partRatio(result, id);
    return view.field === 'utilization' ? colourFor('shell', ratio, 0, 1) : ratio > 1 ? failing() : idle;
  };
  for (const plate of result.analysis.plates) group.add(plateResultMesh(plate, shapes.get(plate.id), view));
  if (view.deformation > 1) group.add(undeformedOutline(geometry));
  const painted = (value: number | null, idle: number) => (value === null ? idle : colourFor(fieldMap(view.field), value, view.range.min, view.range.max));
  const travel = (point: Vec3, plateId: string | undefined) => nearestDisplacement(plateId ? plates.get(plateId) : undefined, v3(point)).length() * M_TO_MM;
  const boltResults = new Map(result.analysis.bolts.map((b) => [b.id, b]));
  for (const bolt of geometry.bolts) {
    const own = boltResults.get(bolt.id);
    const value = view.field === 'displacement' ? (travel(bolt.head, bolt.plates[0]) + travel(bolt.end, bolt.plates.at(-1))) / 2 : own ? boltField(own, bolt, view.field, partRatio(result, bolt.id)) : null;
    const solid = boltSolid(bolt, moved(bolt.head, bolt.plates[0]), moved(bolt.end, bolt.plates.at(-1)), value === null ? rated(bolt.id, fastener()) : painted(value, fastener()));
    group.add(value === null ? solid : glowing(solid));
  }
  const shift = (point: Vec3, plate: string) => moved(point, plate).sub(v3(point));
  const seams = new Map([...geometry.welds, ...(geometry.butts ?? [])].map((w) => [w.id, w]));
  const along = new Map<string, { t: number; value: number }[]>(result.analysis.welds.map((w): [string, { t: number; value: number }[]] => {
    const seam = seams.get(w.id);
    if (!seam) return [w.id, []];
    const axis = v3(seam.until).sub(v3(seam.from)), span = axis.lengthSq() || 1;
    return [w.id, w.points.map((p) => ({ t: v3(p.position).sub(v3(seam.from)).dot(axis) / span, value: weldPointField(p, view.field) })).filter((p): p is { t: number; value: number } => p.value !== null).sort((a, b) => a.t - b.t)];
  }));
  /** A weld's value at `t` along its seam: between the two points of the seam either side of it, the largest where two stand at one place. */
  const weldAt = (solid: WeldSolid, t: number): number | null => {
    if (view.field === 'displacement') {
      const seam = seams.get(solid.id)!;
      return (1 - t) * travel(seam.from, seam.plate) + t * travel(seam.until, seam.plate);
    }
    const points = along.get(solid.id);
    if (!points?.length) return null;
    const next = points.findIndex((p) => p.t >= t);
    if (next <= 0) return Math.max(...points.filter((p) => Math.abs(p.t - points[next < 0 ? points.length - 1 : 0]!.t) < 1e-6).map((p) => p.value));
    const a = points[next - 1]!, b = points[next]!;
    return b.t - a.t < 1e-9 ? Math.max(a.value, b.value) : a.value + ((t - a.t) / (b.t - a.t)) * (b.value - a.value);
  };
  const paint = isConcreteField(view.field) || view.field === 'contactPressure' ? undefined : (solid: WeldSolid, t: number) => { const v = weldAt(solid, t); return v === null ? null : painted(v, 0); };
  for (const weld of weldGroups(geometry, (w) => rated(w.id, w.kind === 'butt' ? buttMetal() : weldMetal()), shift, paint)) group.add(weld);
  if (result.analysis.block && geometry.block) group.add(blockResult(result.analysis.block, geometry.block, view.field, view.range, view.deformation));
  return group;
}

/** A bolt painted with a field glows with half its colour, so it reads on the legend's scale as the unlit plates do and keeps its shading. */
function glowing(part: THREE.Object3D): THREE.Object3D {
  part.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshLambertMaterial | undefined;
    if (m && (o as THREE.Mesh).isMesh && 'emissive' in m && !m.vertexColors) m.emissive.copy(m.color).multiplyScalar(0.5);
  });
  return part;
}

export function disposeJointGroup(group: THREE.Object3D): void {
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    const material = m.material as THREE.Material | THREE.Material[] | undefined;
    for (const x of Array.isArray(material) ? material : material ? [material] : []) if (!x.userData.shared) x.dispose();
  });
}

/** Draw the parts `focus` picks as they are and the rest faint; with no focus, all as they are. */
export function focusJointGroup(group: THREE.Object3D, focus: ((id: string) => boolean) | null): void {
  for (const part of group.children) {
    const faint = !!focus && !focus(part.name);
    part.traverse((o) => {
      const material = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      for (const m of Array.isArray(material) ? material : material ? [material] : []) {
        const own = (m.userData.opacity ??= { opacity: m.opacity, transparent: m.transparent, depthWrite: m.depthWrite }) as { opacity: number; transparent: boolean; depthWrite: boolean };
        m.opacity = faint ? Math.min(own.opacity, 0.12) : own.opacity;
        m.transparent = faint || own.transparent;
        m.depthWrite = faint ? false : own.depthWrite;
        m.needsUpdate = true;
      }
    });
  }
}
