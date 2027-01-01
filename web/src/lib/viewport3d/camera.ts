/**
 * Camera / view utility functions extracted from Viewport3D.svelte.
 *
 * Every function is pure (no component-level state) — the caller passes in
 * the mutable objects (camera, controls, orthoCamera, etc.) and the function
 * operates on them directly.
 */

import * as THREE from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { setLineResolution } from '../three/create-element-mesh';
import { projectNodeToScene, setCameraUp, shouldProjectModelToXZ } from '../geometry/coordinate-system';
import { uiStore, modelStore } from '../store';

// ─── Types ──────────────────────────────────────────────────

/** Minimal node data needed for bounding-box calculation. */
export interface NodePosition {
  x: number;
  y: number;
  z?: number;
}

// ─── getModelBounds ─────────────────────────────────────────

export function getModelBounds(
  nodes: Map<number, NodePosition>,
): { center: THREE.Vector3; size: THREE.Vector3; maxDim: number } {
  const project2D = shouldProjectModelToXZ({
    analysisMode: uiStore.analysisMode,
    viewportPresentation3D: uiStore.viewportPresentation3D,
    nodes: nodes.values(),
    supports: modelStore.supports.values(),
    loads: modelStore.loads,
  });
  const box = new THREE.Box3();
  for (const [, node] of nodes) {
    const pos = projectNodeToScene(node, project2D);
    box.expandByPoint(new THREE.Vector3(pos.x, pos.y, pos.z));
  }
  if (box.isEmpty()) {
    box.expandByPoint(new THREE.Vector3(-5, 0, -5));
    box.expandByPoint(new THREE.Vector3(5, 5, 5));
  }
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  // A part a few centimetres across frames at its own size; only a lone node,
  // with no size at all, falls back to a couple of metres.
  const largest = Math.max(size.x, size.y, size.z);
  const maxDim = largest > 1e-6 ? largest : 2;
  return { center, size, maxDim };
}

// ─── syncOrthoFrustum ───────────────────────────────────────

export function syncOrthoFrustum(
  orthoCamera: THREE.OrthographicCamera,
  cameraPosition: THREE.Vector3,
  controlsTarget: THREE.Vector3,
  containerAspect: number,
  aspect?: number,
): void {
  const ar = aspect ?? containerAspect;
  const dist = cameraPosition.distanceTo(controlsTarget);
  // Use half of the distance as frustum size, clamped
  const frustumHalf = Math.max(1, dist * 0.5);
  orthoCamera.left = -frustumHalf * ar;
  orthoCamera.right = frustumHalf * ar;
  orthoCamera.top = frustumHalf;
  orthoCamera.bottom = -frustumHalf;
  orthoCamera.updateProjectionMatrix();
}

// ─── zoomToFit ──────────────────────────────────────────────

/** Where a fit looks from: towards −X and −Y, from above. */
export const FIT_DIRECTION: readonly [number, number, number] = [1, 1, 0.6];

/**
 * How far along `dir` from the box's centre a camera must stand for every corner of the box to
 * fall within `fill` of the half-screen, both ways, for a vertical field of view `fovY` (rad).
 */
export function tightFitDistance(size: { x: number; y: number; z: number }, dir: readonly [number, number, number], fovY: number, aspect: number, fill = 0.85): number {
  const d = new THREE.Vector3(...dir).normalize();
  const right = new THREE.Vector3().crossVectors(d.clone().negate(), new THREE.Vector3(0, 0, 1)).normalize();
  const up = new THREE.Vector3().crossVectors(right, d.clone().negate());
  const tanY = Math.tan(fovY / 2) * fill, tanX = tanY * Math.max(aspect, 1e-3);
  let dist = 0;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const p = new THREE.Vector3((sx * size.x) / 2, (sy * size.y) / 2, (sz * size.z) / 2);
    dist = Math.max(dist, p.dot(d) + Math.max(Math.abs(p.dot(right)) / tanX, Math.abs(p.dot(up)) / tanY));
  }
  return Math.max(dist, 1);
}

export function zoomToFit(
  camera: THREE.Camera,
  controls: OrbitControls,
  nodes: Map<number, NodePosition>,
  orthoCamera: THREE.OrthographicCamera,
  container?: HTMLElement | null,
  opts: { tight?: boolean } = {},
): void {
  if (!camera || !controls) return;
  const { center, size, maxDim } = getModelBounds(nodes);
  const dist = maxDim * 1.5;
  const project2D = shouldProjectModelToXZ({
    analysisMode: uiStore.analysisMode,
    viewportPresentation3D: uiStore.viewportPresentation3D,
    nodes: nodes.values(),
    supports: modelStore.supports.values(),
    loads: modelStore.loads,
  });
  if (project2D) {
    // Angled front view for flat 2D models in 3D: camera on -Y side looking toward +Y.
    // Screen right = +X, screen up = +Z, Y goes away from viewer.
    //
    // Toolbar-aware framing: the floating toolbar covers ~60px at the top of the viewport.
    // We compute the camera distance so the model fits in the remaining safe area, then
    // shift the orbit target downward so the model appears centered in the safe zone
    // (below the toolbar) rather than centered in the full viewport.
    const toolbarPx = 90; // generous allowance for floating toolbar + sub-tool options
    const viewH = container?.clientHeight ?? 800;
    const viewW = container?.clientWidth ?? viewH * 1.6;
    const safeRatio = 1 - toolbarPx / viewH;           // fraction of viewport below toolbar
    const fovRad = (camera as THREE.PerspectiveCamera).isPerspectiveCamera
      ? ((camera as THREE.PerspectiveCamera).fov * Math.PI / 180) : (50 * Math.PI / 180);
    const fovTan = Math.tan(fovRad / 2);
    const aspect = Math.max(viewW / viewH, 1e-3);
    const tightFill = 0.85;
    // Distance so model fills 80% of the SAFE vertical extent
    const dist2D = opts.tight
      ? Math.max(
          (size.z / 2) / (fovTan * safeRatio * tightFill),
          (size.x / 2) / (fovTan * aspect * tightFill),
          1e-3,
        )
      : (maxDim / 2) / (fovTan * safeRatio * 0.80);
    // Shift target downward by half the toolbar's world-space height
    const toolbarWorld = (toolbarPx / viewH) * 2 * dist2D * fovTan;
    camera.position.set(center.x, center.y - dist2D, center.z);
    setCameraUp(camera);
    controls.target.set(center.x, center.y, center.z + toolbarWorld * 0.5);
  } else if (opts.tight && (camera as THREE.PerspectiveCamera).isPerspectiveCamera && container && container.clientHeight > 0) {
    const fovY = ((camera as THREE.PerspectiveCamera).fov * Math.PI) / 180;
    const far = tightFitDistance(size, FIT_DIRECTION, fovY, container.clientWidth / container.clientHeight);
    const d = new THREE.Vector3(...FIT_DIRECTION).normalize().multiplyScalar(far);
    camera.position.copy(center).add(d);
    setCameraUp(camera);
    controls.target.copy(center);
  } else {
    const [dx, dy, dz] = FIT_DIRECTION;
    camera.position.set(center.x + dist * dx, center.y + dist * dy, center.z + dist * dz);
    setCameraUp(camera);
    controls.target.copy(center);
  }
  controls.update();
  // Adjust clip planes so large models (bridges, stadiums) aren't clipped
  if ((camera as THREE.PerspectiveCamera).isPerspectiveCamera) {
    const persp = camera as THREE.PerspectiveCamera;
    persp.near = nearPlaneFor(dist);
    persp.far = farPlaneFor(Math.max(dist, camera.position.distanceTo(controls.target)), uiStore.gridExtent3D);
    persp.updateProjectionMatrix();
  }
  if (camera === orthoCamera) {
    const containerAspect = container ? container.clientWidth / container.clientHeight : 1;
    syncOrthoFrustum(orthoCamera, camera.position, controls.target, containerAspect);
  }
}

/** How far down from the viewer's top edge the cards floating over it reach, in px; at most half the viewer. */
export function coveredTopPx(view: { top: number; left: number; right: number; height: number }, covers: Array<{ top: number; bottom: number; left: number; right: number }>): number {
  let reach = 0;
  for (const c of covers) {
    if (c.bottom <= c.top || c.bottom <= view.top || c.right <= view.left || c.left >= view.right) continue;
    if (c.top - view.top > view.height / 2) continue;
    reach = Math.max(reach, c.bottom - view.top);
  }
  return Math.min(Math.max(0, reach), view.height / 2);
}

const FIT_MARGIN = 0.8;

/**
 * Puts `target` where a perspective camera looking along `-dir` with screen-up `up` sees every
 * corner of the box inside the viewer below its top `coveredFraction`, and returns its distance.
 */
function fitBoxBelowCover(target: THREE.Vector3, dir: THREE.Vector3, up: THREE.Vector3, center: THREE.Vector3, size: THREE.Vector3, fovDeg: number, aspect: number, coveredFraction: number): number {
  const f = dir.clone().negate();
  const r = new THREE.Vector3().crossVectors(f, up).normalize();
  const tanHalf = Math.tan((fovDeg * Math.PI) / 360);
  const tanH = tanHalf * aspect * FIT_MARGIN;
  const top = tanHalf * (FIT_MARGIN * (1 - coveredFraction) - coveredFraction);
  const bottom = tanHalf * (FIT_MARGIN * (1 - coveredFraction) + coveredFraction);
  const half = Math.max(size.x, size.y, size.z) > 1e-6 ? size.clone().multiplyScalar(0.5) : new THREE.Vector3(1, 1, 1);
  const corners: THREE.Vector3[] = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    corners.push(new THREE.Vector3(center.x + sx * half.x, center.y + sy * half.y, center.z + sz * half.z));
  }
  const reach = (n: THREE.Vector3) => Math.max(...corners.map((p) => n.dot(p)));
  const sTop = reach(up.clone().addScaledVector(f, -top));
  const sBottom = reach(up.clone().negate().addScaledVector(f, -bottom));
  const sRight = reach(r.clone().addScaledVector(f, -tanH));
  const sLeft = reach(r.clone().negate().addScaledVector(f, -tanH));
  const z = Math.min(-(sTop + sBottom) / (top + bottom), -(sRight + sLeft) / (2 * tanH));
  const y = (sTop + top * z - sBottom - bottom * z) / 2;
  const x = (sRight + tanH * z - sLeft - tanH * z) / 2;
  const eye = r.clone().multiplyScalar(x).addScaledVector(up, y).addScaledVector(f, z);
  const dist = Math.max(f.dot(center.clone().sub(eye)), 1e-3);
  target.copy(eye).addScaledVector(f, dist);
  return dist;
}

/**
 * The whole model in view, seen from where the camera already looks. With `coveredTop` (px of
 * `viewHeight` hidden under cards at the top) the model is framed in the part left below them.
 */
export function frameKeepingView(
  camera: THREE.Camera,
  controls: OrbitControls,
  nodes: Map<number, NodePosition>,
  orthoCamera: THREE.OrthographicCamera,
  container?: HTMLElement | null,
  coveredTop = 0,
): void {
  if (!camera || !controls) return;
  const { center, size, maxDim } = getModelBounds(nodes);
  const dir = camera.position.clone().sub(controls.target);
  if (dir.lengthSq() < 1e-12) dir.set(1, 1, 0.6);
  dir.normalize();
  const viewHeight = container?.clientHeight ?? 0;
  const covered = viewHeight > 0 ? Math.min(Math.max(0, coveredTop), viewHeight / 2) : 0;
  let dist = (maxDim * 1.5) / (viewHeight > 0 ? 1 - covered / viewHeight : 1);
  controls.target.copy(center);
  if (covered > 0) {
    const up = camera.up.clone();
    if (Math.abs(up.dot(dir)) > 0.999) up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    up.addScaledVector(dir, -up.dot(dir));
    if (up.lengthSq() > 1e-12) {
      up.normalize();
      const persp = (camera as THREE.PerspectiveCamera).isPerspectiveCamera ? (camera as THREE.PerspectiveCamera) : null;
      if (persp && container && container.clientWidth > 0) {
        dist = fitBoxBelowCover(controls.target, dir, up, center, size, persp.fov, container.clientWidth / viewHeight, covered / viewHeight);
      } else {
        const viewWorldHeight = 2 * Math.max(1, dist * 0.5);
        controls.target.addScaledVector(up, (covered / 2) * (viewWorldHeight / viewHeight));
      }
    }
  }
  camera.position.copy(controls.target).addScaledVector(dir, dist);
  controls.update();
  if ((camera as THREE.PerspectiveCamera).isPerspectiveCamera) {
    const persp = camera as THREE.PerspectiveCamera;
    persp.near = nearPlaneFor(dist);
    persp.far = farPlaneFor(dist, uiStore.gridExtent3D);
    persp.updateProjectionMatrix();
  }
  if (camera === orthoCamera) {
    const containerAspect = container ? container.clientWidth / container.clientHeight : 1;
    syncOrthoFrustum(orthoCamera, camera.position, controls.target, containerAspect);
  }
}

// ─── setView ────────────────────────────────────────────────

/** The six faces of the model's bounding box, and the isometric. `side` is `right`, kept for old callers. */
export type PresetView = 'top' | 'bottom' | 'front' | 'back' | 'right' | 'left' | 'side' | 'iso';

export function setView(
  view: PresetView,
  camera: THREE.Camera,
  controls: OrbitControls,
  nodes: Map<number, NodePosition>,
): void {
  if (!camera || !controls) return;
  const { center, maxDim } = getModelBounds(nodes);
  const dist = maxDim * 1.8;

  switch (view) {
    case 'top':
      /*
       * ── A plan view that does not change the orbit axis ───────────
       *
       * This used to swap `camera.up` to Y, because a camera looking
       * straight down cannot use the vertical as its up vector. That is true
       * — and it did not do what it looked like it did. `OrbitControls`
       * derives its orbit axis from `object.up` ONCE, in its constructor
       * (`_quat`, never recomputed), so assigning `camera.up` afterwards
       * changes how the camera is oriented and nothing about how dragging
       * rotates. The result was a view whose screen-up and whose orbit axis
       * disagreed: the first drag from a plan view rolled the model onto its
       * side.
       *
       * So the camera stops short of straight down instead. Tipped one
       * degree towards −Y, the vertical is no longer parallel to the view
       * direction, Z remains a valid up, and the component of Z across the
       * screen works out to +Y — which is the orientation a plan is read in.
       * A degree costs nothing: on a 100 m model the far edge shifts under
       * two metres, and the orbit axis is the one every other view uses.
       */
      {
        const tip = 0.018; // rad ≈ 1°
        camera.position.set(
          center.x,
          center.y - dist * Math.sin(tip),
          center.z + dist * Math.cos(tip),
        );
        setCameraUp(camera);
      }
      break;
    case 'bottom':
      // From below, tipped the same degree as the plan so Z stays a valid up (see 'top').
      {
        const tip = 0.018;
        camera.position.set(center.x, center.y - dist * Math.sin(tip), center.z - dist * Math.cos(tip));
        setCameraUp(camera);
      }
      break;
    case 'front':
      camera.position.set(center.x, center.y - dist, center.z);
      setCameraUp(camera);
      break;
    case 'back':
      camera.position.set(center.x, center.y + dist, center.z);
      setCameraUp(camera);
      break;
    case 'side':
    case 'right':
      camera.position.set(center.x + dist, center.y, center.z);
      setCameraUp(camera);
      break;
    case 'left':
      camera.position.set(center.x - dist, center.y, center.z);
      setCameraUp(camera);
      break;
    case 'iso':
      camera.position.set(center.x + dist * 0.7, center.y + dist * 0.7, center.z + dist * 0.5);
      setCameraUp(camera);
      break;
  }
  controls.target.copy(center);
  controls.update();
}

/**
 * Straight down on `target`, with screen-up turned `rotationDeg` from +Y. `tip` must stay above
 * OrbitControls' pole clamp (1e-6 rad), or the clamp moves the camera and loses the rotation.
 */
export function placeOverhead(
  camera: THREE.Camera,
  controls: OrbitControls,
  target: { x: number; y: number; z: number },
  dist: number,
  rotationDeg: number,
  tip: number,
): void {
  const r = (rotationDeg * Math.PI) / 180;
  const ux = -Math.sin(r), uy = Math.cos(r);
  const off = dist * Math.sin(tip);
  camera.position.set(target.x - ux * off, target.y - uy * off, target.z + dist * Math.cos(tip));
  setCameraUp(camera);
  controls.target.set(target.x, target.y, target.z);
  controls.update();
}

// ─── handleResize ───────────────────────────────────────────

export function handleResize(
  container: HTMLElement,
  renderer: THREE.WebGLRenderer,
  perspCamera: THREE.PerspectiveCamera,
  orthoCamera: THREE.OrthographicCamera,
  camera: THREE.Camera,
  controls: OrbitControls,
): void {
  const w = container.clientWidth;
  const h = container.clientHeight;
  if (w === 0 || h === 0) return;
  renderer.setSize(w, h);
  const aspect = w / h;
  perspCamera.aspect = aspect;
  perspCamera.updateProjectionMatrix();
  // Sync ortho frustum from distance to target
  syncOrthoFrustum(orthoCamera, camera.position, controls.target, aspect, aspect);
  // Update fat-line resolution (shared by axes + element wireframes)
  setLineResolution(w, h);
}

/**
 * The perspective near plane for a camera this far from what it looks at: a
 * small fraction of the distance, never under 0.1 mm. It grows with the
 * distance too, so a bridge seen whole keeps its depth precision (the depth
 * buffer is linear) instead of spending it on the first metres.
 */
export function nearPlaneFor(distance: number): number {
  return Math.max(1e-4, distance * 0.005);
}

/**
 * The perspective far plane for a camera this far from what it looks at, over
 * a grid this wide: ten times the distance (the model a fit frames), and the
 * grid's far corner from wherever the camera is (it reaches 0.71 of its width
 * from its centre, and the camera can look at any point of it). It was 2000 m
 * or more whatever the view, so zoomed in on a part, with the near plane at
 * a tenth of a millimetre, far and near were ten million apart; following the
 * distance keeps the depth range to what is on screen.
 */
export function farPlaneFor(distance: number, gridExtent: number): number {
  return Math.max(distance * 10, distance + gridExtent * 1.5, 1);
}
