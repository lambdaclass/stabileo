import { planIntersection, polygonArea, type PlanPolygon } from '../engine/physical/physical-frame';
import { modelStore } from '../store/model.svelte';
import { planPolygon } from './building';
import { cross, length, solidVolume, sub, type Solid } from './solids';
import type { P2 } from './wall-bodies';

interface Bar { id: number; a: P2; u: P2; length: number }
export interface RoofLoad { beams: Array<{ id: number; a: number; b: number; q: number }>; areas: Array<{ outline: P2[]; q: number }> }

/** A roof's own beams are loaded in stretches of about this, m. */
const STRETCH = 1;
const CELLS = 20_000;

/** The level bars at a height. */
function barsAt(z: number): Bar[] {
  const out: Bar[] = [];
  for (const e of modelStore.elements.values()) {
    const i = modelStore.nodes.get(e.nodeI), j = modelStore.nodes.get(e.nodeJ);
    if (e.slabRib !== undefined || !i || !j || Math.abs((i.z ?? 0) - z) > 1e-3 || Math.abs((j.z ?? 0) - z) > 1e-3) continue;
    const l = Math.hypot(j.x - i.x, j.y - i.y);
    if (l > 1e-6) out.push({ id: e.id, a: { x: i.x, y: i.y }, u: { x: (j.x - i.x) / l, y: (j.y - i.y) / l }, length: l });
  }
  return out;
}

function hull(points: readonly P2[]): P2[] {
  const p = [...points].sort((a, b) => a.x - b.x || a.y - b.y), turn = (o: P2, a: P2, b: P2) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const half = (l: readonly P2[]) => { const h: P2[] = []; for (const q of l) { while (h.length > 1 && turn(h[h.length - 2]!, h[h.length - 1]!, q) <= 1e-9) h.pop(); h.push(q); } return h.slice(0, -1); };
  return p.length < 3 ? [] : [...half(p), ...half([...p].reverse())];
}
const inside = (x: number, y: number, r: PlanPolygon['outer']): boolean => { let on = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i]!, [c, d] = r[j]!; if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) on = !on; } return on; };
const within = (x: number, y: number, p: PlanPolygon): boolean => inside(x, y, p.outer) && !p.holes.some((h) => inside(x, y, h));
const total = (l: readonly PlanPolygon[]): number => l.reduce((s, p) => s + polygonArea(p), 0);

/** An outline with the corners a cut leaves twice taken once: a zone with two nodes in one place is refused. */
export const ring = (p: PlanPolygon): P2[] => p.outer.map(([x, y]) => ({ x, y })).filter((a, i, l) => { const b = l[(i + 1) % l.length]!; return Math.hypot(a.x - b.x, a.y - b.y) > 1e-3; });

/**
 * What a roof leaves on the level it stands on: each part of it, seen from above, on the slab under
 * it, and where there is none on the beam nearest to it. All its weight arrives, the eaves with the
 * beam they fly past. Null when less than `least` of it is between what would hold it.
 */
export function underRoof(outline: readonly P2[], solids: readonly Solid[], unit: number, z: number, slabs: readonly PlanPolygon[], least: number): RoofLoad | null {
  const planes = solids.flatMap((s) => {
    const plan = planPolygon(s.base.map((p) => ({ x: p[0], y: p[1] }))), area = polygonArea(plan), weight = unit * solidVolume(s);
    return area > 1e-6 && length(cross(sub(s.base[1]!, s.base[0]!), sub(s.base[2]!, s.base[0]!))) > 1e-9 ? [{ plan, area, weight }] : [];
  });
  const weight = planes.reduce((s, p) => s + p.weight, 0), area = planes.reduce((s, p) => s + p.area, 0), bars = barsAt(z);
  if (!(weight > 0)) return null;
  // One weight for all its planes over a slab: cut plane by plane, the zones would leave slivers on the mesh.
  const areas = planIntersection([planPolygon(outline)], slabs as PlanPolygon[]).filter((p) => polygonArea(p) > 0.01).map((polygon) => ({ polygon, q: weight / area })), onSlabs = areas.reduce((s, a) => s + a.q * polygonArea(a.polygon), 0);
  const bins = new Map<number, number[]>(), used = new Map<number, Bar>();
  let loose = 0;
  if (bars.length) for (const p of planes) {
    const xs = p.plan.outer.map((v) => v[0]), ys = p.plan.outer.map((v) => v[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const step = Math.max(0.1, Math.sqrt(((x1 - x0) * (y1 - y0) * planes.length) / CELLS)), nx = Math.ceil((x1 - x0) / step), ny = Math.ceil((y1 - y0) / step), dx = (x1 - x0) / nx, dy = (y1 - y0) / ny;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const x = x0 + (i + 0.5) * dx, y = y0 + (j + 0.5) * dy;
      if (!within(x, y, p.plan) || slabs.some((s) => within(x, y, s))) continue;
      let best: Bar | null = null, far = Infinity, at = 0;
      for (const b of bars) {
        const s = Math.min(b.length, Math.max(0, (x - b.a.x) * b.u.x + (y - b.a.y) * b.u.y)), d = Math.hypot(x - b.a.x - b.u.x * s, y - b.a.y - b.u.y * s);
        if (d < far - 1e-9) { best = b; far = d; at = s; }
      }
      const n = Math.max(1, Math.round(best!.length / STRETCH)), bin = bins.get(best!.id) ?? Array.from({ length: n }, () => 0), w = (p.weight / p.area) * dx * dy;
      bin[Math.min(n - 1, Math.floor((at / best!.length) * n))]! += w; loose += w;
      bins.set(best!.id, bin); used.set(best!.id, best!);
    }
  }
  const ends = [...used.values()].flatMap((b) => [b.a, { x: b.a.x + b.u.x * b.length, y: b.a.y + b.u.y * b.length }]), held = hull([...ends, ...areas.flatMap((a) => a.polygon.outer.map(([x, y]) => ({ x, y })))]);
  if (held.length < 3 || total(planIntersection(planes.map((p) => p.plan), [planPolygon(held)])) < area * least) return null;
  const toBeams = loose > 0 ? (weight - onSlabs) / loose : 0, toSlabs = loose > 0 ? 1 : weight / onSlabs;
  return {
    beams: [...bins].flatMap(([id, bin]) => { const l = used.get(id)!.length / bin.length; return bin.flatMap((w, i) => (w > 1e-9 ? [{ id, a: i * l, b: (i + 1) * l, q: (w * toBeams) / l }] : [])); }),
    areas: areas.map((a) => ({ outline: ring(a.polygon), q: a.q * toSlabs })),
  };
}
