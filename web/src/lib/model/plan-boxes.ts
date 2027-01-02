/**
 * The plan boxes of a mesh's elements put together into as few boxes as cover the same ground: a
 * drop meshed in many elements is one box, and a ring of them round a slab is its sides, never the
 * panel it goes round.
 */
export interface PlanRect { x0: number; x1: number; y0: number; y1: number }
/** A box and which of the given ones it covers. */
export interface CoverBox extends PlanRect { from: number[] }

/** How much of a group's whole box its boxes must fill to be drawn as that one box. */
const FILLED = 0.98;

const area = (b: PlanRect) => (b.x1 - b.x0) * (b.y1 - b.y0);
const around = (a: CoverBox, b: CoverBox): CoverBox => ({ x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), y0: Math.min(a.y0, b.y0), y1: Math.max(a.y1, b.y1), from: [...a.from, ...b.from] });

/** Boxes side by side along one axis with the same extent across it, joined. */
function joined(boxes: readonly CoverBox[], axis: 'x' | 'y', tol: number): CoverBox[] {
  const [s, e, lo, hi] = axis === 'x' ? (['x0', 'x1', 'y0', 'y1'] as const) : (['y0', 'y1', 'x0', 'x1'] as const);
  const lanes = new Map<string, CoverBox[]>(), key = (v: number) => Math.round(v / tol);
  for (const b of boxes) { const k = `${key(b[lo])}|${key(b[hi])}`; lanes.set(k, [...(lanes.get(k) ?? []), b]); }
  return [...lanes.values()].flatMap((lane) => lane.sort((p, q) => p[s] - q[s]).reduce<CoverBox[]>((out, b) => {
    const last = out[out.length - 1];
    if (last && b[s] <= last[e] + tol) out[out.length - 1] = around(last, b); else out.push(b);
    return out;
  }, []));
}

export function coverBoxes(boxes: readonly PlanRect[], tol = 1e-3): CoverBox[] {
  const parts = joined(joined(boxes.map(({ x0, x1, y0, y1 }, i) => ({ x0, x1, y0, y1, from: [i] })), 'x', tol), 'y', tol);
  const groups: CoverBox[][] = [];
  for (const p of parts) {
    const touching = groups.filter((g) => g.some((z) => z.x0 <= p.x1 + tol && z.x1 >= p.x0 - tol && z.y0 <= p.y1 + tol && z.y1 >= p.y0 - tol));
    for (const g of touching) groups.splice(groups.indexOf(g), 1);
    groups.push([...touching.flat(), p]);
  }
  return groups.flatMap((g) => { const whole = g.reduce(around); return g.reduce((t, b) => t + area(b), 0) >= FILLED * area(whole) ? [whole] : g; });
}
