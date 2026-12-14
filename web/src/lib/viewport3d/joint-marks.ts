import * as THREE from 'three';
import { projectNodeToScene } from '../geometry/coordinate-system';
import { disposeObject } from '../three/selection-helpers';
import { ink3, plainContext } from '../theme/ink';
import type { JointFinding } from '../model/joints/find';

export const JOINT_MARKS = 'jointMarks';
const RING_PX = 0.032;

const ringTextures = new Map<number, THREE.Texture>();
function ringTexture(color: number): THREE.Texture {
  const hit = ringTextures.get(color);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = plainContext(c)!;
  const css = `#${color.toString(16).padStart(6, '0')}`;
  g.lineWidth = 7;
  g.strokeStyle = css;
  g.beginPath(); g.arc(32, 32, 24, 0, Math.PI * 2); g.stroke();
  g.fillStyle = css;
  g.beginPath(); g.arc(32, 32, 6, 0, Math.PI * 2); g.fill();
  const tex = new THREE.CanvasTexture(c);
  ringTextures.set(color, tex);
  return tex;
}

function ring(at: THREE.Vector3, color: number, scale: number, opacity: number): THREE.Sprite {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTexture(color), depthTest: false, depthWrite: false, transparent: true, opacity, sizeAttenuation: false }));
  s.position.copy(at);
  s.scale.setScalar(RING_PX * scale);
  s.renderOrder = 20;
  s.userData.sharedTexture = true;
  return s;
}

export interface JointMarksState {
  findings: readonly JointFinding[];
  dismissed: readonly string[];
  hovered: string | null;
  fixed: ReadonlyArray<{ key: string; at: { x: number; y: number; z: number } }>;
  /** 0 to 1 while a pass sweeps the view: only the joints behind the sweep are marked, and the sweep is drawn. */
  sweep: number | null;
}

/**
 * The joints a review found, marked where they are: a ring each, warm when Stabileo recommends the
 * fix, red when the joint stops the analysis, grey when it is optional; green a moment for the ones
 * just fixed. While a pass runs, a band crosses the model in plan and the rings appear behind it.
 */
export function buildJointMarks(s: JointMarksState, project2D: boolean): THREE.Group | null {
  const pending = s.findings.filter((f) => !s.dismissed.includes(f.key));
  if (!pending.length && !s.fixed.length && s.sweep === null) return null;
  const group = new THREE.Group();
  group.name = JOINT_MARKS;
  const scene = (p: { x: number; y: number; z: number }) => { const v = projectNodeToScene(p, project2D); return new THREE.Vector3(v.x, v.y, v.z); };
  const xs = pending.map((f) => f.at.x);
  const x0 = Math.min(...xs, 0), x1 = Math.max(...xs, 1);
  const reach = s.sweep === null ? Infinity : x0 + (x1 - x0 + 1e-9) * s.sweep;
  for (const f of pending) {
    if (f.at.x > reach) continue;
    const color = f.blocking ? ink3(0xe5482a) : f.recommended ? ink3(0xf4a261) : ink3(0x8fa3b8);
    group.add(ring(scene(f.at), color, s.hovered === f.key ? 1.6 : 1, 0.95));
  }
  for (const f of s.fixed) group.add(ring(scene(f.at), ink3(0x3fbf7f), 1.3, 0.9));
  if (s.sweep !== null && pending.length) group.add(sweepBand(pending, reach, scene));
  return group;
}

/** A thin vertical band across the model's extent at `x`, the pass's front. */
function sweepBand(found: readonly JointFinding[], x: number, scene: (p: { x: number; y: number; z: number }) => THREE.Vector3): THREE.Mesh {
  const ys = found.map((f) => f.at.y), zs = found.map((f) => f.at.z);
  const y0 = Math.min(...ys) - 1, y1 = Math.max(...ys) + 1, z0 = Math.min(...zs) - 1, z1 = Math.max(...zs) + 1;
  const corners = [scene({ x, y: y0, z: z0 }), scene({ x, y: y1, z: z0 }), scene({ x, y: y1, z: z1 }), scene({ x, y: y0, z: z1 })];
  const geo = new THREE.BufferGeometry().setFromPoints([corners[0]!, corners[1]!, corners[2]!, corners[0]!, corners[2]!, corners[3]!]);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: ink3(0xf4a261), transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }));
  mesh.renderOrder = 19;
  return mesh;
}

/** The marks put again in `parent`: the previous group goes, with its geometry. */
export function syncJointMarks(parent: THREE.Object3D, previous: THREE.Group | null, s: JointMarksState, project2D: boolean): THREE.Group | null {
  if (previous) { parent.remove(previous); disposeObject(previous); }
  const next = buildJointMarks(s, project2D);
  if (next) parent.add(next);
  return next;
}
