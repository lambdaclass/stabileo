import { barArea } from '../bars';
import type { ColumnAdopted } from '../types';

type Ring = Pick<ColumnAdopted, 'ring' | 'corner' | 'tieDia'>;
export interface RingBar { x: number; y: number; area: number }

export const discArea = (D: number): number => (Math.PI * D * D) / 4;
export const discInertia = (D: number): number => (Math.PI * D ** 4) / 64;
export const discModulus = (D: number): number => (Math.PI * D ** 3) / 32;

/** The radius the bars' centres stand on, m: every bar touches the hoop. */
export const ringRadius = (D: number, a: Ring, cover: number): number => D / 2 - cover - a.tieDia / 1000 - a.corner / 2000;

/** The first bar stands at the top of the section and the others follow anticlockwise. */
export const ringAngles = (n: number): number[] => Array.from({ length: n }, (_, k) => Math.PI / 2 + (2 * Math.PI * k) / n);

export function ringBars(D: number, a: Ring, cover: number): RingBar[] {
  const r = ringRadius(D, a, cover), area = barArea(a.corner) * 1e-4;
  return ringAngles(a.ring ?? 0).map((t) => ({ x: r * Math.cos(t), y: r * Math.sin(t), area }));
}

/** cm². */
export const ringArea = (a: Pick<ColumnAdopted, 'ring' | 'corner'>): number => (a.ring ?? 0) * barArea(a.corner);

/** Centre to centre of two neighbours along the straight line between them, m. */
export const ringChord = (D: number, a: Ring, cover: number): number => {
  const n = a.ring ?? 0;
  return n > 1 ? 2 * ringRadius(D, a, cover) * Math.sin(Math.PI / n) : Infinity;
};

/** Centre to centre along the ring, m: how a code that limits the spacing along the periphery reads it. */
export const ringPitch = (D: number, a: Ring, cover: number): number => (2 * Math.PI * ringRadius(D, a, cover)) / Math.max(1, a.ring ?? 0);

export const ringClear = (D: number, a: Ring, cover: number): number => ringChord(D, a, cover) - a.corner / 1000;

export const ringFits = (D: number, a: Ring, cover: number, clear: number): boolean =>
  (a.ring ?? 0) > 0 && ringRadius(D, a, cover) > a.corner / 2000 && ringClear(D, a, cover) >= clear - 1e-6;

/** The most bars of a diameter the ring holds `clear` m apart. */
export function mostBars(D: number, a: Ring, cover: number, clear: number): number {
  const r = ringRadius(D, a, cover), chord = clear + a.corner / 1000;
  return r <= 0 || chord >= 2 * r ? 0 : Math.floor(Math.PI / Math.asin(chord / (2 * r)) + 1e-6);
}

/** Outside to outside of the hoop, m: what ACI 318 calls Ach's diameter. */
export const coreDiameter = (D: number, cover: number): number => D - 2 * cover;

/** Volume of the spiral over that of the core out to out of it (ACI 318's ρs), with `legs` of 1. */
export const spiralRatio = (D: number, a: Pick<ColumnAdopted, 'tieDia' | 'tieSpacing'>, cover: number): number => {
  const core = coreDiameter(D, cover), ds = core - a.tieDia / 1000;
  return a.tieSpacing > 0 ? (4 * barArea(a.tieDia) * 1e-4 * ds) / (a.tieSpacing * core * core) : 0;
};

/**
 * The rectangle that stands for a disc in shear where a code gives no rule of its own for circles
 * (Clarke and Birjandi, 1993): d from the compressed edge to the centroid of the bars on the far half
 * of the ring, bw the area of the disc over that depth divided by it.
 */
export function shearRectangle(D: number, rs: number): { bw: number; d: number } {
  const R = D / 2, d = R + (2 * rs) / Math.PI;
  const alpha = Math.acos((R - d) / R);
  return { d, bw: (R * R * (alpha - Math.sin(alpha) * Math.cos(alpha))) / d };
}

/** The share of a circular hoop's two legs that crosses a diagonal crack along the shear (Clarke and Birjandi's 0.85). */
export const HOOP_EFFICIENCY = 0.85;

/** What a code with no rule for discs reads in shear: the rectangle, the depth that gives it the disc's area, the bars on the far half of the ring, m², and the legs that count. */
export interface DiscShear { bw: number; d: number; h: number; as: number; legs: number }

export function discShear(D: number, a: ColumnAdopted, cover: number): DiscShear {
  const rs = ringRadius(D, a, cover), n = a.ring ?? 0, { bw, d } = shearRectangle(D, rs);
  const far = (start: number) => ringAngles(n).filter((t) => Math.cos(t - start) < -1e-9).length;
  const as = Math.min(far(Math.PI / 2), far(Math.PI / 2 + Math.PI / Math.max(1, n))) * barArea(a.corner) * 1e-4;
  const turn = Math.PI * (coreDiameter(D, cover) - a.tieDia / 1000), lean = a.spiral ? turn / Math.hypot(turn, a.tieSpacing) : 1;
  return { bw, d, h: discArea(D) / bw, as, legs: 2 * HOOP_EFFICIENCY * lean };
}
