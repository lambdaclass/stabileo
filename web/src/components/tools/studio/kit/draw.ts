export type Pt = readonly [x: number, y: number];

const p = (v: number) => v.toFixed(1);

export const linePath = (points: readonly Pt[]) => points.map(([x, y], k) => `${k ? 'L' : 'M'}${p(x)} ${p(y)}`).join('');

/** The stretches of `points` that `keep`, each on its own. */
export function stretches<P>(points: readonly P[], keep: (p: P) => boolean): P[][] {
  const out: P[][] = [];
  let open = false;
  for (const p of points) {
    if (!keep(p)) { open = false; continue; }
    if (!open) out.push([]);
    open = true;
    out[out.length - 1].push(p);
  }
  return out;
}

/** The area between a curve and the horizontal at `base`. */
export const areaPath = (points: readonly Pt[], base: number) =>
  points.length ? `M${p(points[0][0])} ${p(base)}${points.map(([x, y]) => `L${p(x)} ${p(y)}`).join('')}L${p(points[points.length - 1][0])} ${p(base)}Z` : '';

/** A shaft and its head, which ends at (x1, y1). */
export function arrowPath(x0: number, y0: number, x1: number, y1: number, head = 7): string {
  const length = Math.hypot(x1 - x0, y1 - y0) || 1, ux = (x1 - x0) / length, uy = (y1 - y0) / length, w = head * 0.45;
  const bx = x1 - head * ux, by = y1 - head * uy;
  return `M${p(x0)} ${p(y0)}L${p(bx)} ${p(by)}M${p(x1)} ${p(y1)}L${p(bx - w * uy)} ${p(by + w * ux)}L${p(bx + w * uy)} ${p(by - w * ux)}Z`;
}

/** Arrows of a load of even strength from x0 to x1, resting on `y`, with the line that joins them. */
export function loadPath(x0: number, x1: number, y: number, height: number, gap = 26): string {
  const count = Math.max(1, Math.round((x1 - x0) / gap));
  const arrows = Array.from({ length: count + 1 }, (_, k) => { const x = x0 + (x1 - x0) * k / count; return arrowPath(x, y - height, x, y, 6); });
  return `M${p(x0)} ${p(y - height)}L${p(x1)} ${p(y - height)}${arrows.join('')}`;
}

export type SupportKind = 'pinned' | 'roller' | 'fixedLeft' | 'fixedRight' | 'fixedBottom';

/** A support whose contact is at (x, y): the outline, and the hatching of the ground. */
export function supportPath(kind: SupportKind, x: number, y: number, size = 15): { outline: string; ground: string } {
  const h = size, w = size * 0.62;
  if (kind === 'fixedLeft' || kind === 'fixedRight') {
    const side = kind === 'fixedLeft' ? -1 : 1, r = size * 1.1;
    const hatch = [-1, -0.5, 0, 0.5, 1].map(k => `M${p(x)} ${p(y + k * r)}l${p(side * 7)} 7`).join('');
    return { outline: `M${p(x)} ${p(y - r)}V${p(y + r)}`, ground: hatch };
  }
  const top = kind === 'fixedBottom' ? y : y + h, half = size * 0.95;
  const base = kind === 'roller' ? top + 5 : top;
  const hatch = [-0.8, -0.35, 0.1, 0.55, 1].map(k => `M${p(x + k * half)} ${p(base)}l-6 6`).join('');
  const triangle = kind === 'fixedBottom' ? '' : `M${p(x)} ${p(y)}L${p(x - w)} ${p(y + h)}L${p(x + w)} ${p(y + h)}Z`;
  return { outline: `${triangle}M${p(x - half)} ${p(base)}H${p(x + half)}`, ground: hatch };
}

/** A dimension line with its end ticks. */
export const dimensionPath = (x0: number, y0: number, x1: number, y1: number) => {
  const vertical = Math.abs(x1 - x0) < Math.abs(y1 - y0), t = 5;
  const tick = (x: number, y: number) => (vertical ? `M${p(x - t)} ${p(y)}h${2 * t}` : `M${p(x)} ${p(y - t)}v${2 * t}`);
  return `M${p(x0)} ${p(y0)}L${p(x1)} ${p(y1)}${tick(x0, y0)}${tick(x1, y1)}`;
};

/** A smooth curve through the points, for shapes the engine gives at a few places. */
export function curvePath(points: readonly Pt[]): string {
  if (points.length < 3) return linePath(points);
  const n = (v: number) => v.toFixed(1), slope = (k: number): Pt => {
    const a = points[Math.max(0, k - 1)], b = points[Math.min(points.length - 1, k + 1)], share = k === 0 || k === points.length - 1 ? 1 : 2;
    return [(b[0] - a[0]) / share, (b[1] - a[1]) / share];
  };
  return points.slice(1).reduce((path, p, k) => {
    const from = points[k], out = slope(k), into = slope(k + 1);
    return `${path}C${n(from[0] + out[0] / 3)} ${n(from[1] + out[1] / 3)} ${n(p[0] - into[0] / 3)} ${n(p[1] - into[1] / 3)} ${n(p[0])} ${n(p[1])}`;
  }, `M${n(points[0][0])} ${n(points[0][1])}`);
}
