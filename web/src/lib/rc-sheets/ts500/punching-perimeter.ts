import { criticalGeometry } from '../../engine/detailing/punching-moment';
import type { ColumnPosition } from '../../engine/detailing/punching-shear';

export interface CriticalPerimeter {
  /** Length d/2 from the loaded area, m. */
  up: number;
  /** What the moments (kN·m, about y and about x) add to the punching force over their 0.4, kN: the denominator of γ less one, times Vpd/0.4. */
  share: (my: number, mx: number) => number;
  /** γ as the sheet writes it, with its equation. */
  gamma: string;
}

/** 8.3.1: a loaded area longer than this many times its width counts as one that long. */
const LONGEST = 3;

/** Section modulus of the perimeter over its thickness d, m²: the Wm of eq. 8.22 that gives eq. 8.24 back for a square column inside a slab. */
function modulus(g: ReturnType<typeof criticalGeometry>, along: 'x' | 'y'): number {
  const [c, far] = along === 'x' ? [g.cx, g.cMaxX] : [g.cy, g.cMaxY];
  const inertia = g.sides.reduce((sum, s) => {
    const L = Math.hypot(s.x1 - s.x0, s.y1 - s.y0), [p, q] = along === 'x' ? [s.x0, s.x1] : [s.y0, s.y1];
    return sum + (L * (q - p) ** 2) / 12 + L * ((p + q) / 2 - c) ** 2;
  }, 0);
  return inertia / far;
}

/** Eq. 8.23, `b1` along the eccentricity. */
const eta = (b1: number, b2: number): number => 1 / (1 + Math.sqrt(b2 / b1));

/** The punching perimeter of 8.3.1 and its γ: eq. 8.24 or 8.25 inside a slab, 8.22 with 8.23 at an edge or a corner, whose free side faces `openBearing` degrees from +x. */
export function criticalPerimeter(column: { b: number; h: number; round?: true }, d: number, position: ColumnPosition, openBearing: number | null): CriticalPerimeter {
  const round = column.round ? (4 * column.b) / Math.PI : 0, b = Math.min(column.b, LONGEST * column.h), h = Math.min(column.h, LONGEST * column.b);
  if (round && position === 'interior') {
    const across = round + d;
    return { up: Math.PI * across, share: (my, mx) => (2 * Math.hypot(mx, my)) / across, gamma: 'γ = 1/(1 + 2·e/(d + d0)) (8.25)' };
  }
  const axis = openBearing !== null && Math.abs(Math.sin((openBearing * Math.PI) / 180)) > Math.SQRT1_2 ? 'y' : 'x';
  const g = criticalGeometry(b, h, d, position, axis), rounded = round ? (Math.PI * (round + d)) / (Math.PI * round + 4 * d) : 1, up = g.bo * rounded;
  if (position === 'interior') return { up, share: (my, mx) => (1.5 * (mx + my)) / Math.sqrt(g.b1x * g.b2y), gamma: 'γ = 1/(1 + 1.5·(ex + ey)/√(bx·by)) (8.24)' };
  const x = (eta(g.b1x, g.b2y) * g.bo) / modulus(g, 'x'), y = (eta(g.b2y, g.b1x) * g.bo) / modulus(g, 'y');
  return { up, share: (my, mx) => x * my + y * mx, gamma: 'γ = 1/(1 + Σ η·e·up·d/Wm); η = 1/(1 + √(b2/b1)) (8.22, 8.23)' };
}
