const tidy = (v: number) => Number(v.toPrecision(6)) + 0;

/** Colour range of the viewer for a set of nodal values, always including zero and never empty. */
export function valueRange(values: number[]): { min: number; max: number } {
  const min = tidy(Math.min(0, ...values));
  const max = tidy(Math.max(0, ...values));
  return max > min ? { min, max } : { min, max: min + 1 };
}

/**
 * Camera region [xmin, ymin, xmax, ymax] that keeps the model, swayed by up to `sway` = [dx, dy],
 * clear of the legend: in the left part of the viewer, or in its upper part when `below` (phones,
 * where the legend spans the bottom).
 */
export function frame(xy: number[], [dx, dy]: [number, number] = [0, 0], below = false, share = 0.6): [number, number, number, number] {
  const xs = xy.filter((_, i) => i % 2 === 0);
  const ys = xy.filter((_, i) => i % 2 === 1);
  const [x0, x1] = [Math.min(...xs) - dx, Math.max(...xs) + dx];
  const [y0, y1] = [Math.min(...ys) - dy, Math.max(...ys) + dy];
  const pad = 0.06 * Math.max(x1 - x0, y1 - y0, 1e-9);
  if (below) {
    const top = y1 + pad;
    return [x0 - pad, top - (y1 - y0 + 2 * pad) / share, x1 + pad, top];
  }
  const left = x0 - pad;
  return [left, y0 - pad, left + (x1 - x0 + 2 * pad) / share, y1 + pad];
}
