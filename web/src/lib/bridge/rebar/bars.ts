/**
 * The bridge's bar shapes, bent by the ACI / CIRSOC 201 rules the schedules use, which AASHTO
 * 5.10.2.3 matches (6·db up to Ø25, 8·db above; 4·db for stirrups to Ø16): straight bars cut into
 * stock lengths with their laps, bars hooked at their ends, U stirrups whose legs reach into the
 * deck, and closed hoops.
 */
import { ACI_BENDS } from '../../rc-sheets/bars';
import { closedHoop, crossTie, type BarShape, type BarUse } from '../../rc-sheets/shape';
import { lapped } from '../../rc-sheets/schedule/pieces';
import { lapLength } from './rc';

const mandrel = (dia: number, use: BarUse = 'longitudinal') => ACI_BENDS.mandrel(dia, use);
const ext = (dia: number, use: BarUse = 'longitudinal') => ACI_BENDS.extension(dia, 90, use);

/** A straight bar of `len`, cut into stock lengths with class B laps when longer than one. */
export function straight(len: number, dia: number, fy: number, fc: number): BarShape {
  return lapped({ pts: [[0, 0], [len, 0]], mandrel: mandrel(dia), dia }, lapLength(dia, fy, fc));
}

/** A bar with a 90° hook turned down at each end it is asked for. */
export function hooked(len: number, dia: number, ends: [boolean, boolean], fy: number, fc: number, leg?: number): BarShape {
  const l = leg ?? ext(dia) + mandrel(dia) / 2 + dia / 1000;
  const pts: Array<[number, number]> = [[0, 0], [len, 0]];
  if (ends[0]) pts.unshift([0, -l]);
  if (ends[1]) pts.push([len, -l]);
  return lapped({ pts, mandrel: mandrel(dia), dia }, lapLength(dia, fy, fc));
}

/** A U stirrup `w` wide between its legs' centres and `h` tall, its legs turned out at the top by a 90° hook. */
export function uStirrup(w: number, h: number, dia: number): BarShape {
  const leg = ext(dia, 'transverse') + mandrel(dia, 'transverse') / 2;
  return { pts: [[-leg, h], [0, h], [0, 0], [w, 0], [w, h], [w + leg, h]], mandrel: mandrel(dia, 'transverse'), dia };
}

/** A closed hoop of centreline width `w` and height `h`, closed by two 135° hooks. */
export const hoop = (w: number, h: number, dia: number) => closedHoop(w, h, dia, mandrel(dia, 'transverse'), ACI_BENDS.extension(dia, 135, 'transverse'));

/** A cross tie of `len` with the code's hooks. */
export const tie = (len: number, dia: number) => crossTie(len, dia, mandrel(dia, 'transverse'), ACI_BENDS.crossTieHooks, [ACI_BENDS.extension(dia, ACI_BENDS.crossTieHooks[0], 'transverse'), ACI_BENDS.extension(dia, ACI_BENDS.crossTieHooks[1], 'transverse')]);

/** A column bar: up the column into the cap by `top`, and turned out 90° at the foot by `foot` into the footing. */
export function columnBar(height: number, top: number, foot: number, dia: number, fy: number, fc: number): BarShape {
  return lapped({ pts: [[-foot, 0], [0, 0], [height + top, 0]], mandrel: mandrel(dia), dia }, lapLength(dia, fy, fc));
}

/** Bars spread over `length` at `spacing`, ends included. */
export const spreadCount = (length: number, spacing: number) => (spacing > 0 ? Math.max(2, Math.floor(length / spacing + 1e-9) + 1) : 0);
