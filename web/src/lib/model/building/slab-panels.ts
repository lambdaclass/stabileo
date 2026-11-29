/**
 * The panels of a storey's ceiling, as CYPECAD finds them: every contour closed by the beams,
 * walls and boundaries on that level, read as the faces of the plan graph their axes make. A click inside one
 * gives the slab its exact outline.
 */
import { modelStore } from '../../store/model.svelte';
import { boundedFaces } from '../edit/construct';
import { wallsAtLevel } from './plan-supports';
import { boundariesAt } from './boundary-on-plan';
import type { P2 } from './draw-on-plan';

const onLevel = (id: number, z: number) => Math.abs((modelStore.nodes.get(id)?.z ?? NaN) - z) < 1e-6;

/** The closed panels on level `z`, each its outline of nodes, counter-clockwise. */
export function panelsAt(z: number): number[][] {
  const adj = new Map<number, number[]>();
  const link = (a: number, b: number) => {
    if (a === b) return;
    const la = adj.get(a) ?? [], lb = adj.get(b) ?? [];
    if (!la.includes(b)) la.push(b);
    if (!lb.includes(a)) lb.push(a);
    adj.set(a, la); adj.set(b, lb);
  };
  for (const e of modelStore.elements.values()) if (onLevel(e.nodeI, z) && onLevel(e.nodeJ, z)) link(e.nodeI, e.nodeJ);
  for (const b of boundariesAt(z)) link(b.nodes[0], b.nodes[1]);
  for (const w of wallsAtLevel(z)) {
    const L = Math.hypot(w.B.x - w.A.x, w.B.y - w.A.y) || 1;
    const along = (id: number) => { const n = modelStore.nodes.get(id)!; return ((n.x - w.A.x) * (w.B.x - w.A.x) + (n.y - w.A.y) * (w.B.y - w.A.y)) / L; };
    const sorted = [...w.nodes].sort((p, q) => along(p) - along(q));
    for (let i = 0; i + 1 < sorted.length; i++) link(sorted[i]!, sorted[i + 1]!);
  }
  // Leaves hanging off a contour do not bound anything: pruned so the faces are the panels.
  let pruned = true;
  while (pruned) {
    pruned = false;
    for (const [n, ns] of adj) if (ns.length < 2) {
      for (const m of ns) adj.set(m, (adj.get(m) ?? []).filter((x) => x !== n));
      adj.delete(n); pruned = true;
    }
  }
  const uv = new Map<number, [number, number]>();
  for (const n of adj.keys()) { const p = modelStore.nodes.get(n)!; uv.set(n, [p.x, p.y]); }
  return boundedFaces(adj, uv);
}

const area = (poly: readonly P2[]) => poly.reduce((s, p, i) => { const q = poly[(i + 1) % poly.length]!; return s + p.x * q.y - q.x * p.y; }, 0) / 2;

export function insidePolygon(p: P2, poly: readonly P2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!, b = poly[j]!;
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** The smallest panel on level `z` with `p` inside, as its outline in plan, or null. */
export function panelAround(p: P2, z: number, panels: number[][] = panelsAt(z)): P2[] | null {
  let best: P2[] | null = null, bestA = Infinity;
  for (const face of panels) {
    const poly = face.map((id) => { const n = modelStore.nodes.get(id)!; return { x: n.x, y: n.y }; });
    if (!insidePolygon(p, poly)) continue;
    const a = Math.abs(area(poly));
    if (a < bestA) { bestA = a; best = poly; }
  }
  return best;
}
