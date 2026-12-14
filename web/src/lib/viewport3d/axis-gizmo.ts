import type * as THREE from 'three';
import { Vector3 } from 'three';
import { quantityTransform } from '../axes/quantity-transform';
import { axesStore } from '../axes/axes.svelte';
import { AXIS_NAMES } from '../axes/frame';
import { themedContext } from '../theme/ink';

/** The X/Y/Z triad in the viewport's corner, drawn from the camera's current orientation. */
export function drawAxisGizmoOn(canvas: HTMLCanvasElement, camera: THREE.Camera): void {
  const gc = themedContext(canvas);
  if (!gc) return;
  const s = canvas.width;
  gc.clearRect(0, 0, s, s);
  camera.updateMatrixWorld();
  const viewMat = camera.matrixWorldInverse;
  const colors = ['#ff4444', '#44ff44', '#4488ff'];
  const axes = AXIS_NAMES.map((label, i) => ({ label, color: colors[i], dir: new Vector3(...quantityTransform(axesStore.frame, 'toModel').triple({ kind: 'vector', values: [i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0] })) }));
  const cx = s / 2, cy = s / 2, len = s * 0.35;
  const projected = axes
    .map((a) => {
      const d = a.dir.clone().transformDirection(viewMat);
      return { ...a, sx: d.x * len, sy: -d.y * len, depth: d.z };
    })
    .sort((a, b) => a.depth - b.depth);
  for (const ax of projected) {
    gc.strokeStyle = ax.color;
    gc.lineWidth = 2;
    gc.globalAlpha = ax.depth > 0 ? 1 : 0.3;
    gc.beginPath();
    gc.moveTo(cx, cy);
    gc.lineTo(cx + ax.sx, cy + ax.sy);
    gc.stroke();
    gc.globalAlpha = 1;
    gc.fillStyle = ax.color;
    gc.font = 'bold 12px sans-serif';
    gc.fillText(ax.label, cx + ax.sx * 1.2 - 4, cy + ax.sy * 1.2 + 4);
  }
}
