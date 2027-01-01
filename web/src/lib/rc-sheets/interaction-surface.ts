import { momentContour, type Capacity, type MomentPoint } from './interaction';

/** One level of the surface: every moment the section carries at the axial force `n`, all the way round. */
export interface SurfaceRing { n: number; points: MomentPoint[] }
export interface Surface { rings: SurfaceRing[]; reach: { mx: number; my: number; max: number; min: number } }

const LEVELS = 15, AROUND = 36;

/** The whole turn from a contour that may be only its first quadrant. */
export function fullTurn(c: Pick<Capacity, 'signed'>, contour: readonly MomentPoint[]): MomentPoint[] {
  if (c.signed) return contour.slice(0, -1);
  const back = [...contour].reverse();
  const on = (list: readonly MomentPoint[], sx: 1 | -1, sy: 1 | -1) => list.slice(0, -1).map((p) => ({ mx: sx * p.mx, my: sy * p.my }));
  return [...on(contour, 1, 1), ...on(back, -1, 1), ...on(contour, -1, -1), ...on(back, 1, -1)];
}

/** `interactionSurface` with a stop after each level: a section of many bars takes tens of milliseconds at every one. */
export function* surfaceSteps(c: Capacity, levels = LEVELS, around = AROUND): Generator<undefined, Surface | null, void> {
  const { max, min } = c.limits, inset = (max - min) * 1e-6;
  if (!(max - min > 1e-9) || !Number.isFinite(max - min)) return null;
  const steps = c.signed ? around : around / 4;
  const rings: SurfaceRing[] = [];
  for (let i = 0; i <= levels; i++) {
    const n = min + inset + (max - min - 2 * inset) * (i / levels);
    const points = fullTurn(c, momentContour(c, n, steps));
    if (points.length === around) rings.push({ n, points });
    else if (!points.length && (i === 0 || i === levels)) rings.push({ n, points: Array.from({ length: around }, () => ({ mx: 0, my: 0 })) });
    yield;
  }
  if (rings.length < 2) return null;
  const most = (of: (p: MomentPoint) => number) => Math.max(...rings.flatMap((r) => r.points.map((p) => Math.abs(of(p)))));
  const mx = most((p) => p.mx), my = most((p) => p.my);
  return mx > 1e-9 && my > 1e-9 ? { rings, reach: { mx, my, max, min } } : null;
}

export function finished<T>(steps: Generator<undefined, T, void>): T {
  for (let r = steps.next(); ; r = steps.next()) if (r.done) return r.value;
}

/** The P–Mx–My surface of a section, level by level from its axial limit in tension to the one in compression. */
export const interactionSurface = (c: Capacity, levels = LEVELS, around = AROUND): Surface | null => finished(surfaceSteps(c, levels, around));

export interface View { yaw: number; pitch: number }
export interface Spot { x: number; y: number; /** Towards the reader. */ depth: number }

/** A state of the section in the unit box the surface fills: each moment over its largest, axial force from −1 to 1. */
export const inBox = (r: Surface['reach'], n: number, p: MomentPoint): [number, number, number] =>
  [p.mx / r.mx, p.my / r.my, (2 * (n - r.min)) / (r.max - r.min) - 1];

/** The box seen from `view`, x to the right and y upwards. */
export function project([x, y, z]: readonly [number, number, number], { yaw, pitch }: View): Spot {
  const a = x * Math.cos(yaw) - y * Math.sin(yaw), b = x * Math.sin(yaw) + y * Math.cos(yaw);
  return { x: a, y: z * Math.cos(pitch) + b * Math.sin(pitch), depth: z * Math.sin(pitch) - b * Math.cos(pitch) };
}

export interface Facet { at: [Spot, Spot, Spot, Spot]; depth: number; /** 0 … 1, how squarely it faces the reader. */ light: number }

/** The surface's faces from the farthest to the nearest, as they are painted. */
export function facets(s: Surface, view: View): Facet[] {
  const seen = s.rings.map((r) => r.points.map((p) => project(inBox(s.reach, r.n, p), view)));
  const out: Facet[] = [];
  for (let i = 0; i + 1 < seen.length; i++) {
    const low = seen[i]!, high = seen[i + 1]!;
    for (let k = 0; k < low.length; k++) {
      const j = (k + 1) % low.length, at: Facet['at'] = [low[k]!, low[j]!, high[j]!, high[k]!];
      const u = [at[2].x - at[0].x, at[2].y - at[0].y, at[2].depth - at[0].depth] as const;
      const v = [at[3].x - at[1].x, at[3].y - at[1].y, at[3].depth - at[1].depth] as const;
      const nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0];
      const size = Math.hypot(nx, ny, nz);
      out.push({ at, depth: (at[0].depth + at[1].depth + at[2].depth + at[3].depth) / 4, light: size > 1e-12 ? Math.abs(nz) / size : 0 });
    }
  }
  return out.sort((p, q) => p.depth - q.depth);
}
