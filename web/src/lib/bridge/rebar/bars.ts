/**
 * The bridge's bar shapes, bent by the code's rules (`RcRules.bends`: ACI / CIRSOC 201, which
 * AASHTO 5.10.2.3 matches, or EN 1992-1-1 8.3) and lapped by its laps: straight bars cut into stock
 * lengths, bars hooked at their ends, U stirrups whose legs reach into the deck, closed hoops,
 * cross ties and column bars.
 */
import { closedHoop, crossTie, type BarShape, type BarUse } from '../../rc-sheets/shape';
import { STOCK } from '../../rc-sheets/column-run';
import type { RcRules } from './rules';

const hookAt = (pts: ReadonlyArray<readonly [number, number]>, i: number, j: number) => (pts.length > 2 && pts[i]![0] === pts[j]![0] ? Math.abs(pts[i]![1] - pts[j]![1]) : 0);

/**
 * A bar along x with its ends' hooks, lapped `lap` where it is cut: into as few equal pieces as
 * keep every piece within a stock bar, the hooked end pieces with their hooks.
 */
function lapped(shape: BarShape, lap: number): BarShape {
  const p = shape.pts, a = hookAt(p, 0, 1), b = hookAt(p, p.length - 1, p.length - 2);
  const run = Math.abs((b ? p[p.length - 2]! : p[p.length - 1]!)[0] - (a ? p[1]! : p[0]!)[0]);
  if (run + a + b <= STOCK + 1e-9 || !(lap > 0) || lap >= STOCK / 2) return shape;
  let n = 2;
  while ((run + (n - 1) * lap) / n + Math.max(a, b) > STOCK + 1e-9 && n < 40) n++;
  return { ...shape, laps: { count: n - 1, length: lap } };
}

export interface Bars {
  /** The leg of a 90° hook to the bar's outer face, m. */
  hookLeg(dia: number): number;
  /** A straight bar of `len`, cut into stock lengths with the code's laps when longer than one. */
  straight(len: number, dia: number, top?: boolean): BarShape;
  /** A bar with a 90° hook turned down at each end it is asked for, by `leg` or a standard hook. */
  hooked(len: number, dia: number, ends: [boolean, boolean], leg?: number): BarShape;
  /** A U stirrup `w` wide between its legs' centres and `h` tall, its legs turned out at the top by a 90° hook. */
  uStirrup(w: number, h: number, dia: number): BarShape;
  /** A closed hoop of centreline width `w` and height `h`, closed by two 135° hooks. */
  hoop(w: number, h: number, dia: number): BarShape;
  tie(len: number, dia: number): BarShape;
  /** A column bar: up the column `height` and into the cap by `top`, turned 90° there by `topHook` when it has one, and at the foot by `foot` into the footing. */
  columnBar(height: number, top: number, foot: number, dia: number, topHook?: number): BarShape;
}

export function barsOf(rules: RcRules, fy: number, fc: number): Bars {
  const R = rules.bends;
  const mandrel = (dia: number, use: BarUse = 'longitudinal') => R.mandrel(dia, use);
  const ext = (dia: number, use: BarUse = 'longitudinal') => R.extension(dia, 90, use);
  const hookLeg = (dia: number) => ext(dia) + mandrel(dia) / 2 + dia / 1000;
  return {
    hookLeg,
    straight: (len, dia, top = false) => lapped({ pts: [[0, 0], [len, 0]], mandrel: mandrel(dia), dia }, rules.lap(dia, fy, fc, top)),
    hooked: (len, dia, ends, leg) => {
      const l = leg ?? hookLeg(dia);
      const pts: Array<[number, number]> = [[0, 0], [len, 0]];
      if (ends[0]) pts.unshift([0, -l]);
      if (ends[1]) pts.push([len, -l]);
      return lapped({ pts, mandrel: mandrel(dia), dia }, rules.lap(dia, fy, fc));
    },
    uStirrup: (w, h, dia) => {
      const leg = ext(dia, 'transverse') + mandrel(dia, 'transverse') / 2;
      return { pts: [[-leg, h], [0, h], [0, 0], [w, 0], [w, h], [w + leg, h]], mandrel: mandrel(dia, 'transverse'), dia };
    },
    hoop: (w, h, dia) => closedHoop(w, h, dia, mandrel(dia, 'transverse'), R.extension(dia, 135, 'transverse')),
    tie: (len, dia) => crossTie(len, dia, mandrel(dia, 'transverse'), R.crossTieHooks, [R.extension(dia, R.crossTieHooks[0], 'transverse'), R.extension(dia, R.crossTieHooks[1], 'transverse')]),
    columnBar: (height, top, foot, dia, topHook = 0) => {
      const pts: Array<[number, number]> = [[0, foot], [0, 0], [height + top, 0]];
      if (topHook > 0) pts.push([height + top, topHook]);
      return lapped({ pts, mandrel: mandrel(dia), dia }, rules.lap(dia, fy, fc));
    },
  };
}

/** Bars spread over `length` at `spacing`, ends included. */
export const spreadCount = (length: number, spacing: number) => (spacing > 0 ? Math.max(2, Math.floor(length / spacing + 1e-9) + 1) : 0);

/**
 * A lapped bar as the pieces it is cut into: equal pieces overlapping by its lap, the first with
 * its start hook and the last with its end hook, so a bending machine gets bars no longer than stock.
 */
export function stockPieces(s: BarShape): BarShape[] {
  if (!s.laps) return [s];
  const pts = s.pts, n = s.laps.count + 1, lap = s.laps.length;
  const startHook = pts.length > 2 && pts[0]![0] === pts[1]![0] ? pts[0]! : null;
  const endHook = pts.length > 2 && pts[pts.length - 1]![0] === pts[pts.length - 2]![0] ? pts[pts.length - 1]! : null;
  const x0 = startHook ? pts[1]![0] : pts[0]![0], x1 = endHook ? pts[pts.length - 2]![0] : pts[pts.length - 1]![0];
  const y = startHook ? pts[1]![1] : pts[0]![1];
  const piece = (x1 - x0 + (n - 1) * lap) / n;
  return Array.from({ length: n }, (_, i) => {
    const out: Array<[number, number]> = [[0, y], [piece, y]];
    if (i === 0 && startHook) out.unshift([0, startHook[1]]);
    if (i === n - 1 && endHook) out.push([piece, endHook[1]]);
    return { pts: out, mandrel: s.mandrel, dia: s.dia };
  });
}
