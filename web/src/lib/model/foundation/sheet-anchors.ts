import { memberReferenceLine } from '../../engine/member-offsets';
import { modelStore } from '../../store/model.svelte';
import { planHalf } from '../building/build-on-grid';
import { anchorsOf, type PropertyLines } from './edges';

export function anchorsFor(nodeIds: number[], lines: PropertyLines) {
  const points = [];
  for (const id of nodeIds) {
    const n = modelStore.nodes.get(id);
    if (!n) continue;
    let faces: { x: [number, number]; y: [number, number] } | undefined;
    for (const e of modelStore.elements.values()) {
      if (e.nodeI !== id && e.nodeJ !== id) continue;
      const a = modelStore.nodes.get(e.nodeI), b = modelStore.nodes.get(e.nodeJ);
      if (a && b && Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6) {
        const half = planHalf(e.id);
        if (!half || a.z === b.z) continue;
        const line = memberReferenceLine(e, a, b, modelStore.sections);
        const centre = e.nodeI === id ? line.i : line.j;
        faces ??= { x: [Infinity, -Infinity], y: [Infinity, -Infinity] };
        for (const axis of ['x', 'y'] as const) {
          const width = half[axis === 'x' ? 0 : 1];
          faces[axis][0] = Math.min(faces[axis][0], centre[axis] - width);
          faces[axis][1] = Math.max(faces[axis][1], centre[axis] + width);
        }
      }
    }
    points.push({ id, x: n.x, y: n.y, faces });
  }
  return anchorsOf(points, lines);
}
