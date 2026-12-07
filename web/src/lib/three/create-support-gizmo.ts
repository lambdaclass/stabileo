// Create Three.js gizmos for structural supports.
// All gizmos are authored in Z-up convention (camera.up = (0,0,1)):
//   Z = vertical (up), XY = ground plane.
//   Gizmo extends downward from the node in the -Z direction.
//   Three.js ConeGeometry has its axis along Y by default.
//   To point the cone along Z: rotate -π/2 around X.

import * as THREE from 'three';
import { COLORS, markShared } from './selection-helpers';
import { addRestraintGizmo, type SupportSprings } from './create-restraint-gizmo';

export type SupportGizmoType =
  | 'fixed' | 'fixed3d'
  | 'pinned' | 'pinned3d'
  | 'rollerX' | 'rollerY' | 'rollerZ' | 'rollerXZ' | 'rollerXY' | 'rollerYZ'
  | 'spring' | 'spring3d'
  | 'custom3d';

export interface CreateSupportOpts {
  supportId: number;
  supportType: SupportGizmoType;
  selected?: boolean;
  dofRestraints?: { tx: boolean; ty: boolean; tz: boolean; rx: boolean; ry: boolean; rz: boolean };
  /**
   * The support's spring constants. A custom or 3D spring support is drawn as what it
   * restrains, from the node out (`create-restraint-gizmo.ts`), in PRO and Basic 3D alike.
   */
  springs?: SupportSprings;
}

export function createSupportGizmo(
  pos: { x: number; y: number; z: number },
  opts: CreateSupportOpts,
): THREE.Group {
  const group = new THREE.Group();
  group.userData = { type: 'support', id: opts.supportId };
  group.position.set(pos.x, pos.y, pos.z);

  const color = opts.selected ? COLORS.elementSelected : COLORS.support;

  switch (opts.supportType) {
    case 'fixed':
    case 'fixed3d':
      addFixedGizmo(group, color);
      break;
    case 'pinned':
    case 'pinned3d':
      addPinnedGizmo(group, color);
      break;
    case 'rollerX':
    case 'rollerXZ':
      // Free to slide along X; rollers sit on XZ plane, aligned with X axis
      addRollerGizmo(group, color, 'X');
      break;
    case 'rollerZ':
    case 'rollerY':
      // Free to slide along Y; rollers sit on XY plane, aligned with Y axis
      addRollerGizmo(group, color, 'Y');
      break;
    case 'rollerXY':
      // Restrain Z, free in XY; rollers on XY ground plane
      addRollerGizmo(group, color, 'XY');
      break;
    case 'rollerYZ':
      // Restrain X, free in YZ; rollers aligned along Y axis
      addRollerGizmo(group, color, 'Y');
      break;
    case 'spring':
    case 'spring3d':
    case 'custom3d':
      if (opts.supportType !== 'spring') {
        addRestraintGizmo(group, {
          geo: sharedGeo, mat: sharedStandardMat, ground: GROUND_COLOR,
          pinned: (g) => addPinnedGizmo(g, color), rollerPlane: (g) => addRollerGizmo(g, color, 'XY'),
        },
          opts.dofRestraints ?? { tx: false, ty: false, tz: false, rx: false, ry: false, rz: false }, opts.springs ?? {});
      } else {
        addSpringGizmo(group, color);
      }
      break;
    default:
      addPinnedGizmo(group, color);
  }

  return group;
}


// ─── Shared resources ───────────────────────────────────────
//
// Gizmo geometry is fixed per shape (position lives on the Group) and colour
// only ever takes a handful of values, so both are module-level singletons
// instead of a fresh allocation per support. La Bombonera has 205 supports, all
// `fixed3d`: that was ~1400 BufferGeometry and ~400 Material objects to draw
// one shape 205 times.
//
// Everything handed out here is marked shared, so `disposeObject` skips it —
// deleting one support must not blank the rest.

const geoCache = new Map<string, THREE.BufferGeometry>();
const matCache = new Map<string, THREE.Material>();

function sharedGeo(key: string, build: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = geoCache.get(key);
  if (!g) {
    g = markShared(build());
    geoCache.set(key, g);
  }
  return g;
}

function sharedStandardMat(color: number, roughness: number): THREE.Material {
  const key = `std:${color}:${roughness}`;
  let m = matCache.get(key);
  if (!m) {
    m = markShared(new THREE.MeshStandardMaterial({ color, roughness }));
    matCache.set(key, m);
  }
  return m;
}

function sharedLineMat(color: number, linewidth = 1): THREE.Material {
  const key = `line:${color}:${linewidth}`;
  let m = matCache.get(key);
  if (!m) {
    m = markShared(new THREE.LineBasicMaterial({ color, linewidth }));
    matCache.set(key, m);
  }
  return m;
}

function sharedLineGeo(key: string, points: [number, number, number][]): THREE.BufferGeometry {
  return sharedGeo(key, () => new THREE.BufferGeometry().setFromPoints(
    points.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
  ));
}

const GROUND_COLOR = 0x556677;

// ─── Helpers ────────────────────────────────────────────────

/** Create a square-base pyramid with vertex at (0,0,0) and base at Z=-height.
 *  Built directly in Z-up coordinates — NO rotations needed.
 *  Vertex = apex = node contact point at Z=0.
 *  Base = 4 corners at Z=-height, radius away from center. */
function createPyramid(radius: number, height: number, color: number): THREE.Mesh {
  const r = radius;
  const h = -height; // base Z position (negative = below node)
  // 4 base corners at 45° diagonals for a square base
  const d = r * Math.SQRT1_2; // r / √2
  const apex = [0, 0, 0];
  const b0 = [ d,  d, h]; // +X +Y
  const b1 = [-d,  d, h]; // -X +Y
  const b2 = [-d, -d, h]; // -X -Y
  const b3 = [ d, -d, h]; // +X -Y

  // 4 triangular faces: apex → base edge → next base edge
  const verts = new Float32Array([
    ...apex, ...b0, ...b1,  // face 0
    ...apex, ...b1, ...b2,  // face 1
    ...apex, ...b2, ...b3,  // face 2
    ...apex, ...b3, ...b0,  // face 3
    // base (2 triangles)
    ...b0, ...b2, ...b1,
    ...b0, ...b3, ...b2,
  ]);

  const geo = sharedGeo(`pyramid:${radius}:${height}`, () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    g.computeVertexNormals();
    return g;
  });

  return new THREE.Mesh(geo, sharedStandardMat(color, 0.5));
}

/** Ground line cross at a given Z level in the XY plane */
function addGroundCross(group: THREE.Group, z: number = -0.35): void {
  const mat = sharedLineMat(GROUND_COLOR);
  const half = 0.25;
  group.add(new THREE.Line(sharedLineGeo(`cross-x:${z}`, [[-half, 0, z], [half, 0, z]]), mat));
  group.add(new THREE.Line(sharedLineGeo(`cross-y:${z}`, [[0, -half, z], [0, half, z]]), mat));
}

/** Single ground line at a given Z level */
function addGroundLine(group: THREE.Group, z: number = -0.35): void {
  group.add(new THREE.Line(
    sharedLineGeo(`ground:${z}`, [[-0.25, 0, z], [0.25, 0, z]]),
    sharedLineMat(GROUND_COLOR),
  ));
}

// ─── Support types ──────────────────────────────────────────

/** The fixed support's block: its plan side and depth, m, its top at the node. */
const FIXED_SIDE = 0.5, FIXED_DEPTH = 0.16, FIXED_HATCH = 0.07;

/**
 * The hatching of the fixed support's block, on its four side faces: 45° strokes clipped to each face
 * and set a hair outside it, so from any side they lie on the block, as a drawn fixed end does.
 */
function fixedHatch(): THREE.BufferGeometry {
  const w = FIXED_SIDE / 2, h = FIXED_DEPTH, out = 0.002;
  const pts: number[] = [];
  // Strokes u − v = k on a face of [−w, w] × [−h, 0], u along it, v up.
  const strokes: Array<[number, number, number, number]> = [];
  for (let k = -w + FIXED_HATCH / 2; k < w + h; k += FIXED_HATCH) {
    const u0 = Math.max(-w, k - h), u1 = Math.min(w, k);
    if (u1 - u0 < 1e-6) continue;
    strokes.push([u0, u0 - k, u1, u1 - k]);
  }
  const faces: Array<(u: number, v: number) => [number, number, number]> = [
    (u, v) => [u, -w - out, v], (u, v) => [w + out, u, v], (u, v) => [-u, w + out, v], (u, v) => [-w - out, -u, v],
  ];
  for (const f of faces) for (const [u0, v0, u1, v1] of strokes) pts.push(...f(u0, v0), ...f(u1, v1));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
  return g;
}

/** Fixed support: a block under the node, its top at the node, its sides hatched and its edges drawn. */
function addFixedGizmo(group: THREE.Group, color: number): void {
  const box = new THREE.Mesh(
    sharedGeo('fixed-block-v2', () => new THREE.BoxGeometry(FIXED_SIDE, FIXED_SIDE, FIXED_DEPTH).translate(0, 0, -FIXED_DEPTH / 2)),
    sharedStandardMat(color, 0.6),
  );
  group.add(box);
  group.add(new THREE.LineSegments(sharedGeo('fixed-edges-v2', () => new THREE.EdgesGeometry(new THREE.BoxGeometry(FIXED_SIDE, FIXED_SIDE, FIXED_DEPTH).translate(0, 0, -FIXED_DEPTH / 2))), sharedLineMat(GROUND_COLOR)));
  group.add(new THREE.LineSegments(sharedGeo('fixed-hatch-v2', fixedHatch), sharedLineMat(GROUND_COLOR)));
}

/** Pinned support: pyramid vertex at node, base below, ground cross at base */
function addPinnedGizmo(group: THREE.Group, color: number): void {
  group.add(createPyramid(0.18, 0.35, color));
  addGroundCross(group, -0.35);
}

/** Roller support: pyramid + spheres below, all extending downward in -Z.
 *  The `rollAxis` param controls which direction the rollers are arranged:
 *  - 'X': 2 rollers along X (rolls in X direction)
 *  - 'Y': 2 rollers along Y (rolls in Y direction)
 *  - 'XY': 4 rollers in XY grid (rolls in any horizontal direction) */
function addRollerGizmo(group: THREE.Group, color: number, rollAxis: 'X' | 'Y' | 'XY'): void {
  // Pyramid
  group.add(createPyramid(0.16, 0.3, color));

  // Roller spheres below pyramid base
  const sphereGeo = sharedGeo('roller-sphere', () => new THREE.SphereGeometry(0.04, 8, 8));
  const sphereMat = sharedStandardMat(color, 0.4);
  const baseZ = -0.34;
  const s = 0.1;

  let positions: [number, number, number][];
  if (rollAxis === 'X') {
    positions = [[-s, 0, baseZ], [s, 0, baseZ]];
  } else if (rollAxis === 'Y') {
    positions = [[0, -s, baseZ], [0, s, baseZ]];
  } else {
    positions = [[-s, -s, baseZ], [s, -s, baseZ], [-s, s, baseZ], [s, s, baseZ]];
  }

  for (const [px, py, pz] of positions) {
    const sphere = new THREE.Mesh(sphereGeo, sphereMat);
    sphere.position.set(px, py, pz);
    group.add(sphere);
  }

  addGroundCross(group, -0.42);
}

/** Spring support: zigzag line extending downward in -Z */
function addSpringGizmo(group: THREE.Group, color: number): void {
  const points: THREE.Vector3[] = [];
  const coils = 4;
  const width = 0.15;
  const height = 0.4;

  points.push(new THREE.Vector3(0, 0, 0));
  for (let i = 0; i < coils; i++) {
    const z0 = -(i / coils) * height - 0.05;
    const z1 = -((i + 0.5) / coils) * height - 0.05;
    const sign = i % 2 === 0 ? 1 : -1;
    points.push(new THREE.Vector3(sign * width, 0, z0));
    points.push(new THREE.Vector3(-sign * width, 0, z1));
  }
  points.push(new THREE.Vector3(0, 0, -height - 0.05));

  const geo = sharedGeo('spring-coil', () => new THREE.BufferGeometry().setFromPoints(points));
  group.add(new THREE.Line(geo, sharedLineMat(color, 2)));

  addGroundLine(group, -height - 0.1);
}

