import { axisName, signedModelName, userComponent } from './display';
import type { AxisName } from './frame';

export type PlanDir = 'x' | 'y';
const INDEX = { x: 0, y: 1 } as const;

/** The project's name for a direction of the model's plan. */
export const planAxis = (dir: PlanDir): AxisName => axisName(INDEX[dir]);
/** Both directions, in the order of the values beside them. */
export const planPair = (separator: string): string => `${planAxis('x')}${separator}${planAxis('y')}`;
/** A component's symbol: `M` along the model's x reads `Mz` where that direction is Z. */
export const planSymbol = (quantity: string, dir: PlanDir): string => `${quantity}${planAxis(dir).toLowerCase()}`;
/** A coordinate, an offset or a force along a plan direction, signed along the named axis. */
export const planValue = (dir: PlanDir, value: number): number => userComponent(INDEX[dir], value, 'vector');
/** A moment about a plan direction. */
export const planMoment = (dir: PlanDir, value: number): number => userComponent(INDEX[dir], value, 'pseudovector');
/** A side of the plan (`minX`, `maxY`) as the signed axis that points to it. */
export const planSide = (side: 'minX' | 'maxX' | 'minY' | 'maxY'): string => signedModelName(side.endsWith('X') ? 0 : 1, side.startsWith('min') ? -1 : 1);

export interface PlanPoint { x: number; y: number }
/** The model's two plan directions in the order their names read: X before Z, Y before Z. */
export const planOrder = (): [PlanDir, PlanDir] => (planAxis('x') < planAxis('y') ? ['x', 'y'] : ['y', 'x']);
/** A point of the plan as its two coordinates are written, in that order. */
export const planShown = (p: PlanPoint): [number, number] => { const [a, b] = planOrder(); return [planValue(a, p[a]), planValue(b, p[b])]; };
/** The point two coordinates typed in that order stand for. */
export const planTyped = (first: number, second: number): PlanPoint => { const [a, b] = planOrder(); return { [a]: planValue(a, first), [b]: planValue(b, second) } as unknown as PlanPoint; };
/** `x,y` as a placeholder shows it. */
export const planPattern = (separator = ','): string => planOrder().map((d) => planAxis(d).toLowerCase()).join(separator);
/** The letter of the vertical axis as a coordinate reads, and a height along it. */
export const heightName = (): string => axisName(2).toLowerCase();
export const heightValue = (z: number): number => userComponent(2, z, 'vector');
/** «z = 3.00» in the project's axes. */
export const heightText = (z: number, digits = 2): string => `${heightName()} = ${heightValue(z).toFixed(digits)}`;
/** The plan direction a check states as the model's `X` or `Y`; an angle or a dash as it is. */
export const planDirection = (stated: string): string => (stated === 'X' || stated === 'Y' ? planAxis(stated === 'X' ? 'x' : 'y') : stated);
/** A stretch of the plan along one direction, its smaller coordinate first. */
export const planRange = (dir: PlanDir, lo: number, hi: number, digits = 2): string =>
  [planValue(dir, lo), planValue(dir, hi)].sort((a, b) => a - b).map((v) => v.toFixed(digits)).join('–');
const across = (dir: PlanDir): PlanDir => (dir === 'x' ? 'y' : 'x');
const STRIP = /^([xy]) (-?\d+\.\d+)–(-?\d+\.\d+)(?= m$)/;
/** Where a slab, footing or joint check reads («bottom x», «x 0.00–3.00 m» of a strip across the other direction). */
export function planPlace(text: string): string {
  const strip = STRIP.exec(text), dir = strip?.[1] as PlanDir | undefined;
  if (strip && dir) return `${planAxis(dir).toLowerCase()} ${planRange(across(dir), +strip[2]!, +strip[3]!)}${text.slice(strip[0].length)}`;
  return text.replace(/(?<![\p{L}\p{N}])[xyXY](?![\p{L}\p{N}])/gu, (l) => { const a = planAxis(l.toLowerCase() as PlanDir); return l === l.toUpperCase() ? a : a.toLowerCase(); });
}
/** A strip along `dir`, by the coordinates it covers across it. */
export const planStripRange = (dir: PlanDir, lo: number, hi: number, digits: number): string => planRange(across(dir), lo, hi, digits);
const POINT = /^\((-?\d+\.\d+); (-?\d+\.\d+)\)$/;
/** A point of the plan already written, `(3.00; -4.50)`; any other text as it is. */
export function planPoint(text: string): string {
  const m = POINT.exec(text);
  return m ? `(${planShown({ x: +m[1]!, y: +m[2]! }).map((v) => v.toFixed(2)).join('; ')})` : text;
}
