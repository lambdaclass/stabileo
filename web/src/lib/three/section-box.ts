import * as THREE from 'three';
import type { Box3, Ray } from '../rc-sheets/rebar-view';

export const boxPlanes = (): THREE.Plane[] => [0, 1, 2].flatMap((i) => [1, -1].map((s) => new THREE.Plane(new THREE.Vector3().setComponent(i, s), 0)));

/** Moves the six planes to a box; what they cut follows without being built again. */
export function setBoxPlanes(planes: readonly THREE.Plane[], box: Box3): void {
  for (let i = 0; i < 3; i++) { planes[2 * i]!.constant = -box.min[i]!; planes[2 * i + 1]!.constant = box.max[i]!; }
}

export interface Eye { camera: THREE.Camera; canvas: HTMLElement }

/** The ray under a point of the window, and how far a few pixels reach at a depth along it, m. */
export function pointerRay({ camera, canvas }: Eye, clientX: number, clientY: number, pixels = 8): { ray: Ray; reach: (along: number) => number } | null {
  const r = canvas.getBoundingClientRect();
  if (!(r.width > 0 && r.height > 0)) return null;
  const caster = new THREE.Raycaster();
  camera.updateMatrixWorld();
  caster.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, 1 - ((clientY - r.top) / r.height) * 2), camera);
  const { origin: o, direction: d } = caster.ray;
  const persp = camera as THREE.PerspectiveCamera, ortho = camera as THREE.OrthographicCamera;
  const reach = persp.isPerspectiveCamera
    ? (along: number) => (pixels * 2 * Math.max(along, persp.near) * Math.tan((persp.getEffectiveFOV() * Math.PI) / 360)) / r.height
    : () => (pixels * (ortho.top - ortho.bottom)) / ortho.zoom / r.height;
  return { ray: { o: [o.x, o.y, o.z], d: [d.x, d.y, d.z] }, reach };
}
