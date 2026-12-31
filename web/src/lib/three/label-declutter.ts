import * as THREE from 'three';
import { labelScaleUniform } from './selection-helpers';

/** A label as it stands on the screen: its centre and size, px, and what it says. */
export interface ScreenLabel { says: string; x: number; y: number; w: number; h: number; shown: boolean }

/**
 * Which labels to draw so that no two touch: one of each thing said first, then the others, and
 * among equals those already on the screen, so a label does not blink while the view turns.
 */
export function clearLabels(labels: readonly ScreenLabel[], gap = 2): boolean[] {
  const cellW = Math.max(1, ...labels.map((l) => l.w)) + gap, cellH = Math.max(1, ...labels.map((l) => l.h)) + gap;
  const first = new Map<string, number>();
  labels.forEach((l, i) => { const k = first.get(l.says); if (k === undefined || (!labels[k]!.shown && l.shown)) first.set(l.says, i); });
  const rank = (i: number) => (first.get(labels[i]!.says) === i ? 0 : labels[i]!.shown ? 1 : 2);
  const order = labels.map((_, i) => i).sort((a, b) => rank(a) - rank(b) || a - b);
  const cells = new Map<string, number[]>(), out = labels.map(() => false);
  for (const i of order) {
    const l = labels[i]!, cx = Math.floor(l.x / cellW), cy = Math.floor(l.y / cellH);
    let free = true;
    for (let u = cx - 1; free && u <= cx + 1; u++) for (let v = cy - 1; free && v <= cy + 1; v++) {
      free = !(cells.get(`${u},${v}`) ?? []).some((j) => Math.abs(labels[j]!.x - l.x) < (labels[j]!.w + l.w) / 2 + gap && Math.abs(labels[j]!.y - l.y) < (labels[j]!.h + l.h) / 2 + gap);
    }
    if (!free) continue;
    out[i] = true;
    const key = `${cx},${cy}`, cell = cells.get(key);
    if (cell) cell.push(i); else cells.set(key, [i]);
  }
  return out;
}

const at = new THREE.Vector3();

function labelsUnder(root: THREE.Object3D): THREE.Sprite[] {
  const out: THREE.Sprite[] = [];
  root.traverse((o) => { if (o instanceof THREE.Sprite && o.material.userData.labelShape && !o.material.sizeAttenuation) out.push(o); });
  return out;
}

export function screenLabels(root: THREE.Object3D | undefined): { total: number; visible: number } {
  const all = root ? labelsUnder(root) : [];
  return { total: all.length, visible: all.filter((s) => s.visible).length };
}

/** Shows the screen-sized labels under `root` that are clear of one another from `camera`, or all of them when `on` is false. */
export function declutterLabels(root: THREE.Object3D | undefined | null, camera: THREE.Camera, width: number, height: number, on: boolean): void {
  if (!root) return;
  const sprites = labelsUnder(root);
  if (!sprites.length) return;
  if (!on) { for (const s of sprites) s.visible = true; return; }
  root.updateWorldMatrix(true, true);
  camera.updateMatrixWorld();
  const p = camera.projectionMatrix.elements, inFront: THREE.Sprite[] = [], labels: ScreenLabel[] = [];
  for (const s of sprites) {
    at.setFromMatrixPosition(s.matrixWorld).project(camera);
    if (Math.abs(at.x) > 1.2 || Math.abs(at.y) > 1.2 || Math.abs(at.z) > 1) { s.visible = true; continue; }
    const [sw, sh] = s.material.userData.labelShape as [number, number], k = labelScaleUniform.value;
    inFront.push(s);
    labels.push({
      says: s.material.map?.uuid ?? '', shown: s.visible, x: ((at.x + 1) * width) / 2, y: ((1 - at.y) * height) / 2,
      w: (s.scale.x * sw * k * p[0]! * width) / 2, h: (s.scale.y * sh * k * p[5]! * height) / 2,
    });
  }
  const keep = clearLabels(labels);
  inFront.forEach((s, i) => { s.visible = keep[i]!; });
}
