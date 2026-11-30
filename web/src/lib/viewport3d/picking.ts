// Pure picking / intersection utilities extracted from Viewport3D.svelte
import { shellOfMemberHit } from './shell-members';
import * as THREE from 'three';
import { findUserData } from '../three/selection-helpers';
import { underPlanFloor } from './plan-cut';
import { planeNormal, type WorkingPlane3D } from '../geometry/coordinate-system';

// ─── 2D segment intersection (Crossing select) ──────────────────

/**
 * Test whether two 2D line segments intersect.
 * Returns true when the segments (ax1,ay1)-(ax2,ay2) and (bx1,by1)-(bx2,by2)
 * share a point, using a parametric t/u approach.
 */
export function segmentsIntersect2D(
  ax1: number, ay1: number, ax2: number, ay2: number,
  bx1: number, by1: number, bx2: number, by2: number,
): boolean {
  const dx = ax2 - ax1, dy = ay2 - ay1;
  const ex = bx2 - bx1, ey = by2 - by1;
  const denom = dx * ey - dy * ex;
  if (Math.abs(denom) < 1e-10) return false;
  const t = ((bx1 - ax1) * ey - (by1 - ay1) * ex) / denom;
  const u = ((bx1 - ax1) * dy - (by1 - ay1) * dx) / denom;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}

/**
 * Test whether a 2D line segment intersects an axis-aligned rectangle.
 * The rectangle is defined by its top-left (rx1,ry1) and bottom-right (rx2,ry2).
 */
export function segmentIntersectsRect2D(
  px1: number, py1: number, px2: number, py2: number,
  rx1: number, ry1: number, rx2: number, ry2: number,
): boolean {
  // Either endpoint inside the rect
  if (px1 >= rx1 && px1 <= rx2 && py1 >= ry1 && py1 <= ry2) return true;
  if (px2 >= rx1 && px2 <= rx2 && py2 >= ry1 && py2 <= ry2) return true;
  // Check intersection with each rect edge
  const edges: [number, number, number, number][] = [
    [rx1, ry1, rx2, ry1], [rx2, ry1, rx2, ry2],
    [rx1, ry2, rx2, ry2], [rx1, ry1, rx1, ry2],
  ];
  for (const [ex1, ey1, ex2, ey2] of edges) {
    if (segmentsIntersect2D(px1, py1, px2, py2, ex1, ey1, ex2, ey2)) return true;
  }
  return false;
}

// ─── 3D raycast picking ──────────────────────────────────────────

/**
 * Intersect the raycaster's ray with a ground plane determined by the working
 * plane setting.  Returns the intersection point, or null.
 *
 * The raycaster is set up from the given `mouse` NDC and `camera` inside this
 * function so callers only need to pass already-updated mouse coordinates.
 */
export function getGroundIntersection(
  raycaster: THREE.Raycaster,
  mouse: THREE.Vector2,
  camera: THREE.Camera,
  workingPlane: WorkingPlane3D,
  nodeCreateZ: number,
): THREE.Vector3 | null {
  raycaster.setFromCamera(mouse, camera);
  raycaster.camera = camera;

  // Choose plane based on working plane setting
  const plane = new THREE.Plane(planeNormal(workingPlane), -nodeCreateZ);

  const target = new THREE.Vector3();
  const hit = raycaster.ray.intersectPlane(plane, target);
  return hit ? target : null;
}

/**
 * Resolve a raycaster Intersection to { type, id } covering:
 *   - legacy per-mesh userData (element Group, support Group)
 *   - batched InstancedMesh nodes (userData.type === 'nodeBatch')
 *   - batched InstancedMesh element picking surface (userData.type === 'elementPick')
 * For the batched types we dereference hit.instanceId via indexToId.
 */
export function resolveHitUserData(hit: THREE.Intersection): { type: string; id: number } | null {
  const r = resolveHit(hit);
  return underPlanFloor(r) ? null : r;
}

function resolveHit(hit: THREE.Intersection): { type: string; id: number } | null {
  const ud = findUserData(hit.object);
  if (ud?.type === 'nodeBatch') {
    if (hit.instanceId === undefined) return null;
    const indexToId = (hit.object.userData as { indexToId?: number[] }).indexToId;
    const id = indexToId?.[hit.instanceId];
    return id === undefined ? null : { type: 'node', id };
  }
  if (ud?.type === 'shellMember') return shellOfMemberHit(hit);
  if (ud?.type === 'elementPick') {
    if (hit.instanceId === undefined) return null;
    const indexToId = (hit.object.userData as { indexToId?: number[] }).indexToId;
    const id = indexToId?.[hit.instanceId];
    return id === undefined ? null : { type: 'element', id };
  }
  return ud;
}

/**
 * The `selectedShells` key ("p{id}" / "q{id}") of a hit on a plate or a quad, or null for
 * anything else. Plates and quads number from 1 like the frame members, so the bare id handed
 * to `selectElement` named a member: the click highlighted nothing the reader aimed at, and
 * Delete removed the frame member that shared the number.
 */
export function shellSelectionKey(ud: { type: string; id: number } | null | undefined): string | null {
  if (ud?.type === 'plate') return `p${ud.id}`;
  if (ud?.type === 'quad') return `q${ud.id}`;
  return null;
}

/**
 * Raycast into `nodesParent` and return the id of the first node hit,
 * or null if nothing was hit.
 */
export function findNodeHit(
  raycaster: THREE.Raycaster,
  mouse: THREE.Vector2,
  camera: THREE.Camera,
  nodesParent: THREE.Group,
  keep?: (point: THREE.Vector3) => boolean,
): number | null {
  raycaster.setFromCamera(mouse, camera);
  raycaster.camera = camera;
  const nodeHits = raycaster.intersectObjects(nodesParent.children, true);
  for (const hit of nodeHits) {
    if (keep && !keep(hit.point)) continue;
    const ud = resolveHitUserData(hit);
    if (ud?.type === 'node') return ud.id;
  }
  return null;
}

/**
 * Raycast into `elementsParent` and return the id of the first element hit,
 * or null if nothing was hit.
 */
export function findElementHit(
  raycaster: THREE.Raycaster,
  mouse: THREE.Vector2,
  camera: THREE.Camera,
  elementsParent: THREE.Group,
  keep?: (point: THREE.Vector3) => boolean,
): number | null {
  raycaster.setFromCamera(mouse, camera);
  raycaster.camera = camera;
  const elemHits = raycaster.intersectObjects(elementsParent.children, true);
  for (const hit of elemHits) {
    if (keep && !keep(hit.point)) continue;
    const ud = resolveHitUserData(hit);
    if (ud?.type === 'element') return ud.id;
  }
  return null;
}

/**
 * How many world units one screen pixel spans at `point`: the tolerance a snap needs to be the
 * same few pixels at every zoom.
 */
export function worldPerPixel(camera: THREE.Camera, point: THREE.Vector3, heightPx: number): number {
  if ((camera as THREE.OrthographicCamera).isOrthographicCamera) {
    const c = camera as THREE.OrthographicCamera;
    return (c.top - c.bottom) / c.zoom / Math.max(heightPx, 1);
  }
  const c = camera as THREE.PerspectiveCamera;
  const d = c.position.distanceTo(point);
  return (2 * d * Math.tan((c.fov * Math.PI) / 360)) / Math.max(heightPx, 1);
}

/** Whether `o` and every parent of it are drawn: a ray meets hidden objects as well. */
export function shownInScene(o: THREE.Object3D | null): boolean {
  for (let x = o; x; x = x.parent) if (!x.visible) return false;
  return true;
}
