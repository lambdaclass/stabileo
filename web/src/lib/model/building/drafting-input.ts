/**
 * What a point drawn on the plan is, from what is typed and from the drafting aids, as AutoCAD
 * reads them:
 *
 *   5          5 m from the last point towards the pointer
 *   @3;-1.5    3 m along x and −1.5 m along y from the last point
 *   5<30       5 m from the last point at 30°
 *   12;4       the point (12, 4)
 *
 * `read` turns the two coordinates typed into a point of the model's plan. An angle is measured on
 * the plan as drawn, counterclockwise from the model's x.
 *
 * Decimals take a point or a comma; coordinates are separated by a semicolon. Lengths are in
 * metres, or in the unit `metres` reads. Pure.
 */
export type P2 = { x: number; y: number };

const num = (s: string): number | null => {
  const v = Number(s.trim().replace(',', '.'));
  return s.trim() !== '' && Number.isFinite(v) ? v : null;
};

/** The point typed, or null when the text is not one (or needs a last point it does not have). */
export function typedPoint(text: string, last: P2 | null, toward: P2 | null, metres = (v: number) => v, read = (a: number, b: number): P2 => ({ x: a, y: b })): P2 | null {
  const s = text.trim();
  const len = (part: string) => { const v = num(part); return v === null ? null : metres(v); };
  if (!s) return null;
  if (s.startsWith('@')) {
    const [a, b] = s.slice(1).split(';');
    const dx = len(a ?? ''), dy = len(b ?? '0');
    if (dx === null || dy === null) return null;
    const o = last ?? { x: 0, y: 0 }, d = read(dx, dy);
    return { x: o.x + d.x, y: o.y + d.y };
  }
  if (s.includes('<')) {
    const [a, b] = s.split('<');
    const L = len(a ?? ''), deg = num(b ?? '');
    if (L === null || deg === null || !last) return null;
    const r = deg * Math.PI / 180;
    return { x: last.x + L * Math.cos(r), y: last.y + L * Math.sin(r) };
  }
  if (s.includes(';')) {
    const [a, b] = s.split(';');
    const x = len(a ?? ''), y = len(b ?? '');
    return x === null || y === null ? null : read(x, y);
  }
  const L = len(s);
  if (L === null || L <= 0 || !last || !toward) return null;
  const d = Math.hypot(toward.x - last.x, toward.y - last.y);
  if (d < 1e-9) return null;
  return { x: last.x + (toward.x - last.x) / d * L, y: last.y + (toward.y - last.y) / d * L };
}

/** The keys that build a typed point. */
export const TYPED_KEY = /^[0-9.,;@<-]$/;

export interface Aids {
  /** Square to the nearer of x and y. */
  ortho: boolean;
  /** Snap the angle to multiples of `polarStep`, degrees, when within `POLAR_TOL` of one. */
  polar: boolean;
  polarStep: number;
  /** Lines drawn along x only, y only, or any way. */
  direction: 'free' | 'x' | 'y';
}

export const POLAR_TOL_DEG = 4;

/** The point `p` drawn from `last`, squared, kept on a direction or turned to a polar angle. */
export function aided(p: P2, last: P2 | null, a: Aids): P2 {
  if (!last) return p;
  const dx = p.x - last.x, dy = p.y - last.y;
  if (a.direction === 'x') return { x: p.x, y: last.y };
  if (a.direction === 'y') return { x: last.x, y: p.y };
  if (a.ortho) return Math.abs(dx) >= Math.abs(dy) ? { x: p.x, y: last.y } : { x: last.x, y: p.y };
  if (a.polar && a.polarStep > 0) {
    const L = Math.hypot(dx, dy);
    if (L < 1e-9) return p;
    const deg = Math.atan2(dy, dx) * 180 / Math.PI;
    const near = Math.round(deg / a.polarStep) * a.polarStep;
    if (Math.abs(deg - near) <= POLAR_TOL_DEG) {
      const r = near * Math.PI / 180;
      return { x: last.x + L * Math.cos(r), y: last.y + L * Math.sin(r) };
    }
  }
  return p;
}

/**
 * The pointer aligned with points picked up before (AutoCAD's object tracking): onto the vertical
 * or horizontal through one of them when within `tol`, both when both are. Returns the point and
 * the lines it lies on, to draw them.
 */
export function tracked(p: P2, acquired: readonly P2[], tol: number): { p: P2; lines: Array<{ from: P2; axis: 'x' | 'y' }> } {
  let x = p.x, y = p.y;
  const lines: Array<{ from: P2; axis: 'x' | 'y' }> = [];
  let bx = tol, by = tol;
  for (const q of acquired) {
    const ex = Math.abs(p.x - q.x), ey = Math.abs(p.y - q.y);
    if (ex < bx) { bx = ex; x = q.x; lines[0] = { from: q, axis: 'x' }; }
    if (ey < by) { by = ey; y = q.y; lines[1] = { from: q, axis: 'y' }; }
  }
  return { p: { x, y }, lines: lines.filter(Boolean) };
}
