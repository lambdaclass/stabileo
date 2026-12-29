import * as THREE from 'three';
import type { PreviewSolid } from '../ai/live-preview.svelte';
import { disposeObject } from './selection-helpers';
import { createSectionShape } from './section-profiles';
import { profileByName } from '../data/steel-profiles';
import { fromCatalogue } from '../ai/capabilities/sections';
import type { Section } from '../store/model.svelte';

type V = [number, number, number];
const noRaycast = () => {};

const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V): V => { const n = Math.hypot(...a) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };

/** The eight corners of a prism along a→b with a w × h section on the axes u (across) and v (up). */
function prism(a: V, b: V, u: V, v: V, w: number, h: number, shift: V = [0, 0, 0]): V[] {
  const out: V[] = [];
  for (const p of [a, b]) for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    out.push(add(add(p, shift), add(mul(u, (su * w) / 2), mul(v, (sv * h) / 2))));
  }
  return out;
}

type Member = Extract<PreviewSolid, { kind: 'member' }>;

function memberFrame(s: Member): { u: V; v: V; shift: V } {
  const d = unit(sub(s.b, s.a));
  if (Math.abs(d[2]) > 0.99) {
    const r = ((s.angle ?? 0) * Math.PI) / 180;
    return { u: [Math.cos(r), Math.sin(r), 0], v: [-Math.sin(r), Math.cos(r), 0], shift: [0, 0, 0] };
  }
  const u = unit(cross([0, 0, 1], d));
  const v = unit(cross(d, u));
  return { u, v, shift: s.hang ? mul(v, -s.h / 2) : [0, 0, 0] };
}

function memberCorners(s: Member): V[] {
  const { u, v, shift } = memberFrame(s);
  return prism(s.a, s.b, u, v, s.w, s.h, shift);
}

/** A catalogue profile's outline in metres, x across and y up, with its cap triangulated. */
interface Outline { rings: THREE.Vector2[][]; points: THREE.Vector2[]; tris: number[][] }

const outlines = new Map<string, Outline | null>();

function outlineOf(name: string): Outline | null {
  if (outlines.has(name)) return outlines.get(name)!;
  let out: Outline | null = null;
  const p = profileByName(name);
  if (p) {
    const sec = fromCatalogue(p);
    const shape = createSectionShape({ ...sec, t: sec.tw } as unknown as Section);
    if (shape) {
      const { shape: contour, holes } = shape.extractPoints(4);
      const tris = THREE.ShapeUtils.triangulateShape(contour, holes);
      if (tris.length) out = { rings: [contour, ...holes], points: [contour, ...holes].flat(), tris };
    }
  }
  outlines.set(name, out);
  return out;
}

function pushProfile(s: Member, o: Outline, tris: number[], edges: number[]): void {
  const { u, v, shift } = memberFrame(s);
  const at = (end: V, q: THREE.Vector2): V => add(add(end, shift), add(mul(u, q.x), mul(v, q.y)));
  for (const [i, j, k] of o.tris) {
    tris.push(...at(s.a, o.points[i]!), ...at(s.a, o.points[k]!), ...at(s.a, o.points[j]!));
    tris.push(...at(s.b, o.points[i]!), ...at(s.b, o.points[j]!), ...at(s.b, o.points[k]!));
  }
  for (const ring of o.rings) {
    ring.forEach((q, i) => {
      const r = ring[(i + 1) % ring.length]!;
      const qa = at(s.a, q), ra = at(s.a, r), qb = at(s.b, q), rb = at(s.b, r);
      tris.push(...qa, ...ra, ...rb, ...qa, ...rb, ...qb);
      edges.push(...qa, ...ra, ...qb, ...rb);
    });
  }
  if (o.rings[0]!.length <= 16) for (const q of o.rings[0]!) edges.push(...at(s.a, q), ...at(s.b, q));
}

/** Box faces of a prism's eight corners (four bottom, four top), as triangles. */
const BOX_TRIS = [0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 4, 5, 0, 5, 1, 1, 5, 6, 1, 6, 2, 2, 6, 7, 2, 7, 3, 3, 7, 4, 3, 4, 0];
const BOX_EDGES = [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7];

function slabParts(s: Extract<PreviewSolid, { kind: 'slab' }>): { tris: V[]; edges: V[] } {
  const top = s.outline.map((p) => p as V), bottom = top.map((p): V => [p[0], p[1], p[2] - s.t]);
  const flat = THREE.ShapeUtils.triangulateShape(top.map((p) => new THREE.Vector2(p[0], p[1])), []);
  const tris: V[] = [];
  for (const [i, j, k] of flat) { tris.push(top[i]!, top[j]!, top[k]!, bottom[k]!, bottom[j]!, bottom[i]!); }
  const edges: V[] = [];
  top.forEach((p, i) => {
    const q = top[(i + 1) % top.length]!, pb = bottom[i]!, qb = bottom[(i + 1) % top.length]!;
    tris.push(p, pb, qb, p, qb, q);
    edges.push(p, q, pb, qb, p, pb);
  });
  return { tris, edges };
}

/**
 * The AI's model so far drawn with its sections: members as prisms, slabs and walls with their
 * thickness, translucent with their edges, built again on every update. Not pickable.
 */
export function previewSolidsGroup(solids: readonly PreviewSolid[], color: number): THREE.Group {
  const tris: number[] = [], edges: number[] = [];
  const pushBox = (c: V[]) => {
    for (const i of BOX_TRIS) tris.push(...c[i]!);
    for (const i of BOX_EDGES) edges.push(...c[i]!);
  };
  for (const s of solids) {
    if (s.kind === 'member') {
      const o = s.profile ? outlineOf(s.profile) : null;
      if (o) pushProfile(s, o, tris, edges);
      else pushBox(memberCorners(s));
    }
    else if (s.kind === 'wall') {
      const zm = (s.z0 + s.z1) / 2, a: V = [s.a[0], s.a[1], zm], b: V = [s.b[0], s.b[1], zm];
      pushBox(prism(a, b, unit(cross([0, 0, 1], unit(sub(b, a)))), [0, 0, 1], s.t, s.z1 - s.z0));
    } else {
      const p = slabParts(s);
      for (const v of p.tris) tris.push(...v);
      for (const v of p.edges) edges.push(...v);
    }
  }
  const group = new THREE.Group();
  group.name = 'aiPreviewSolids';
  group.renderOrder = 9;
  if (tris.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(tris, 3));
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide, roughness: 0.8 }));
    mesh.raycast = noRaycast;
    group.add(mesh);
  }
  if (edges.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(edges, 3));
    const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 }));
    lines.raycast = noRaycast;
    group.add(lines);
  }
  return group;
}

export function disposePreviewSolids(group: THREE.Group | null): void {
  if (!group) return;
  group.parent?.remove(group);
  disposeObject(group);
}
