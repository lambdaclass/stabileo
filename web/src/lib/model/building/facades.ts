/**
 * Facades and partitions read off a template's wall layer, as line loads on the slab under them.
 * A wall is drawn in a plan as its two faces, so the lines of the layer are paired: two parallel
 * lines a wall's thickness apart (5 to 60 cm) that run along each other give one wall on the axis
 * between them, as long as they overlap, as thick as they are apart; a line left with no pair is a
 * wall of its own, of the thickness given. Each wall becomes a line load (`load-on-plan.ts`).
 */
import type { Underlay } from '../underlay';
import { laidPoint } from '../underlay';
import type { P2 } from './draw-on-plan';
import { placePlanLoad } from './load-on-plan';
import { modelStore } from '../../store/model.svelte';

export interface WallLine { a: P2; b: P2; width: number }

/** The segments of a template on one layer, laid on the model. */
export function layerSegments(u: Underlay, layer: string): Array<[P2, P2]> {
  const idx = u.layers?.indexOf(layer) ?? -1;
  const out: Array<[P2, P2]> = [];
  for (let k = 0; 4 * k + 3 < u.segments.length; k++) {
    if (u.segLayer && u.layers && u.segLayer[k] !== idx) continue;
    const [x1, y1] = laidPoint(u, u.segments[4 * k]!, u.segments[4 * k + 1]!), [x2, y2] = laidPoint(u, u.segments[4 * k + 2]!, u.segments[4 * k + 3]!);
    if (Math.hypot(x2 - x1, y2 - y1) > 1e-6) out.push([{ x: x1, y: y1 }, { x: x2, y: y2 }]);
  }
  return out;
}

/** The walls a set of face lines draws: pairs on their axis, lines with no pair on their own. */
export function wallLines(segs: ReadonlyArray<[P2, P2]>, single: number): WallLine[] {
  const used = new Set<number>();
  const out: WallLine[] = [];
  const dir = (s: [P2, P2]) => { const L = Math.hypot(s[1].x - s[0].x, s[1].y - s[0].y); return { u: { x: (s[1].x - s[0].x) / L, y: (s[1].y - s[0].y) / L }, L }; };
  for (let i = 0; i < segs.length; i++) {
    if (used.has(i)) continue;
    const s = segs[i]!, { u, L } = dir(s);
    if (L < 0.3) continue;
    let best: { j: number; gap: number; t0: number; t1: number } | null = null;
    for (let j = 0; j < segs.length; j++) {
      if (j === i || used.has(j)) continue;
      const o = segs[j]!, d = dir(o);
      if (Math.abs(u.x * d.u.y - u.y * d.u.x) > 0.05) continue;
      const off = (p: P2) => (p.x - s[0].x) * -u.y + (p.y - s[0].y) * u.x;
      const g0 = off(o[0]), g1 = off(o[1]);
      if (Math.abs(g0 - g1) > 0.02) continue;
      const gap = (g0 + g1) / 2;
      if (Math.abs(gap) < 0.05 || Math.abs(gap) > 0.6) continue;
      const t = (p: P2) => (p.x - s[0].x) * u.x + (p.y - s[0].y) * u.y;
      const t0 = Math.max(0, Math.min(t(o[0]), t(o[1]))), t1 = Math.min(L, Math.max(t(o[0]), t(o[1])));
      if (t1 - t0 < 0.3) continue;
      if (!best || Math.abs(gap) < Math.abs(best.gap)) best = { j, gap, t0, t1 };
    }
    if (best) {
      used.add(i); used.add(best.j);
      const n = { x: -u.y * best.gap / 2, y: u.x * best.gap / 2 };
      const at = (t: number): P2 => ({ x: s[0].x + u.x * t + n.x, y: s[0].y + u.y * t + n.y });
      out.push({ a: at(best.t0), b: at(best.t1), width: Math.abs(best.gap) });
    }
  }
  for (let i = 0; i < segs.length; i++) if (!used.has(i) && dir(segs[i]!).L >= 0.3) out.push({ a: segs[i]![0], b: segs[i]![1], width: single });
  return out;
}

/** The walls placed as line loads `w` (kN/m) on the slab at `z`, for a case; how many went and how many found no slab. */
export function placeFacades(walls: readonly WallLine[], z: number, w: number, caseId: number): { placed: number; noSlab: number } {
  let placed = 0, noSlab = 0;
  modelStore.batch(() => {
    let k = [...modelStore.model.groups.values()].filter((g) => g.kind === 'loadZone' && /^F\d+$/.test(g.name)).length;
    for (const wl of walls) {
      const r = placePlanLoad({ kind: 'line', points: [wl.a, wl.b], value: w, caseId, z, width: wl.width, size: 0.2 }, `F${++k}`);
      if (r.refused === 'noSlab') noSlab++; else if (!r.refused) placed++;
    }
  });
  return { placed, noSlab };
}
