/** A view of a plan on screen: pixels per metre, and where the plan's origin falls, px. The plan's y runs up. */
export interface PlanView { k: number; x: number; y: number }
export interface PlanBox { x0: number; y0: number; x1: number; y1: number }

export function fitView(b: PlanBox, w: number, h: number, pad = 40): PlanView {
  const dx = Math.max(b.x1 - b.x0, 1e-3), dy = Math.max(b.y1 - b.y0, 1e-3);
  const k = Math.max(1e-3, Math.min(Math.max(w - 2 * pad, 1) / dx, Math.max(h - 2 * pad, 1) / dy));
  return { k, x: w / 2 - ((b.x0 + b.x1) / 2) * k, y: h / 2 + ((b.y0 + b.y1) / 2) * k };
}

/** Scaled by `factor` with the plan's point under (px, py) held there. */
export function zoomAt(v: PlanView, px: number, py: number, factor: number, limits: readonly [number, number]): PlanView {
  const k = Math.min(limits[1], Math.max(limits[0], v.k * factor)), f = k / v.k;
  return { k, x: px - (px - v.x) * f, y: py - (py - v.y) * f };
}

export const panBy = (v: PlanView, dx: number, dy: number): PlanView => ({ k: v.k, x: v.x + dx, y: v.y + dy });
export const toPlan = (v: PlanView, px: number, py: number): [number, number] => [(px - v.x) / v.k, (v.y - py) / v.k];
export const toScreen = (v: PlanView, x: number, y: number): [number, number] => [v.x + x * v.k, v.y - y * v.k];

/** A wheel turn as a zoom factor: a trackpad's small steps and a mouse's notches alike, never past a doubling. */
export const wheelFactor = (deltaY: number, deltaMode = 0): number =>
  Math.min(2, Math.max(0.5, Math.exp(-deltaY * (deltaMode === 1 ? 16 : deltaMode === 2 ? 400 : 1) * 0.0022)));
