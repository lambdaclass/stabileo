/** Composite joints of semi-continuous beams by NBR 8800:2024 Annex O: stiffness, moment and rotation from the bars, the studs and the lower flange. */
import { concreteModulus } from '../../../../data/non-metal-grades';
import { checkBoltGroup } from '../../../connection-design';
import type { CompositeJointSpec, HoggingSlab, SteelShape } from '../../../design/materials/composite';
import { studStrength, type BeamSpec } from './composite-beam';
import { E_STEEL, GAMMA_S } from './composite-column';
import { crackingFactor, E_BAR, fctm, FYS } from './composite-hogging';
import { GAMMA_A1 } from './section';

/** L of O.2.3.3 and Δui of O.2.5.2.3.3, m. */
const BAR_LENGTH = 0.2, SEAT_SLIP = 0.003;
/** The strain of a CA-50 bar at its greatest stress, NBR 7480. */
const BAR_STRAIN = 0.05;

/** kr of O.2.4.1, kN/m; null for the studs it does not list. */
export function studStiffness(spec: BeamSpec): number | null {
  const d = Math.round((spec.studs?.d ?? 0) * 1e3), across = spec.deck?.ribs === 'perpendicular';
  if (d === 22) return spec.deck ? null : 120e3;
  if (d !== 19) return null;
  return !across ? 100e3 : spec.deck!.perRib === 1 ? 70e3 : spec.deck!.perRib === 2 ? 50e3 : null;
}

/** kcs of O.2.4.1, kN/m; `L` is the beam's span, of which 15 % hogs. */
export function studGroupStiffness(s: SteelShape, h: HoggingSlab, kr: number, L: number): number {
  const ds = s.h / 2 + h.y, xi = s.iy / (ds ** 2 * h.as), nk = h.studs * kr;
  const nu = Math.sqrt((xi + 1) * nk * 0.15 * L * ds ** 2 / (E_STEEL * 1e3 * s.iy));
  return nk / (nu - (nu - 1) * (s.h + h.y) / (ds * (xi + 1)));
}

/** εsmu of O.2.3.3, the strain of the bars in the concrete at their greatest stress. */
export function barStrain(s: SteelShape, spec: BeamSpec, h: HoggingSlab): number {
  const ratio = h.as / (spec.bEff * spec.tc), stress = fctm(spec.fc) * crackingFactor(s, spec) / ratio;
  const cracking = stress * (1 + ratio * E_BAR / concreteModulus('BR', spec.fc)), ey = FYS / E_BAR;
  return Math.max(0, ey - 0.4 * stress / E_BAR + 0.8 * Math.max(0, 1 - cracking / FYS) * (BAR_STRAIN - ey));
}

const seated = (j: CompositeJointSpec) => (j.kind === 'endPlate' ? null : j.seat && j.bolts ? { ...j.seat, bolts: j.bolts } : undefined);

/** ki of O.2.5.2, kN/m. */
export function lowerStiffness(s: SteelShape, j: CompositeJointSpec): number {
  const seat = seated(j);
  if (!seat) return Infinity;
  const { d, rows, s: pitch, grade } = seat.bolts, dm = 16, db = d * 1e3, fub = grade === '10.9' ? 1000 : 800;
  const ks = Math.min(1.25, pitch / (4 * d) + 0.375), kt = (t: number) => Math.min(2.5, 1.5 * t * 1e3 / dm);
  return rows / (1 / (24 * ks * kt(seat.t) * db * seat.fu) + 1 / (24 * ks * kt(s.tf!) * db * (s.fu ?? s.fy * 1.25)) + dm / (16 * fub * db * db));
}

/** Fi,Rd of O.2.5.2, kN. */
export function lowerForce(s: SteelShape, j: CompositeJointSpec): number {
  const flange = 1.25 * s.fy / GAMMA_A1 * s.b * s.tf! * 1e3, seat = seated(j);
  if (!seat) return flange;
  const fu = s.fu ?? s.fy * 1.25, { d, rows, s: pitch, grade } = seat.bolts, thin = seat.t * seat.fu <= s.tf! * fu;
  const g = checkBoltGroup({ diameter: d * 1e3, grade, count: 2 * rows, shearPlanes: 1, threadsInShear: true, plateThickness: (thin ? seat.t : s.tf!) * 1e3, plateFu: thin ? seat.fu : fu, edgeDistance: 1e3, spacing: pitch * 1e3, Vu: 0, Tu: 0, code: 'nbr8800' });
  return Math.min(flange, g.phiRnShear, g.phiRnBearing, seat.fy / GAMMA_A1 * seat.t * seat.b * 1e3);
}

export interface CompositeJoint { S: number; M: number; Fs: number; Fcs: number; Fi: number; rotation: number; yLNP: number; ks: number; kcs: number; ki: number; clause: string }

/** Si (kN·m/rad), MRd (kN·m) and θu (rad) of O.3, where s(A) of O.2.4.3 cancels out; null for a joint or studs outside the annex. */
export function compositeJoint(s: SteelShape, spec: BeamSpec, L: number): CompositeJoint | null {
  const h = spec.hogging, j = h?.joint, kr = studStiffness(spec);
  if (!h || !j || !spec.studs || kr === null || seated(j) === undefined || s.fy > 350 || h.d < 0.0125) return null;
  const Q = studStrength(spec.studs, spec.fc, spec.deck), arm = s.h + h.y;
  const ks = h.as * E_BAR * 1e3 / (j.ha / 2), kcs = studGroupStiffness(s, h, kr, L), ki = lowerStiffness(s, j), Fs = h.as * FYS * 1e3 / GAMMA_S;
  const slip = 2 * h.as * FYS * 1e3 / kcs;
  const bars = BAR_LENGTH * barStrain(s, spec, h), low = j.kind === 'endPlate' ? 0 : SEAT_SLIP, total = bars + low + slip;
  return { S: arm ** 2 / (1 / ks + 1 / kcs + 1 / ki), M: Fs * arm, Fs, Fcs: h.studs * Q, Fi: lowerForce(s, j), rotation: total / arm, yLNP: arm * low / total, ks, kcs, ki, clause: j.kind === 'endPlate' ? 'O.2.5.2.2' : 'O.2.5.2.3' };
}

const SPANS = [15, 20, 25, 30];
/** Tables O.1 to O.3, mrad: by βvm, then fy 350 and 250, then uniform or central load and loads at the thirds. */
const NEEDED: Readonly<Record<string, readonly [readonly [readonly number[], readonly number[]], readonly [readonly number[], readonly number[]]]>> = {
  0.95: [[[29, 46, 57, 67], [43, 64, 80, 95]], [[28, 35, 42, 50], [38, 48, 57, 67]]],
  0.9: [[[22, 35, 43, 50], [32, 48, 60, 71]], [[21, 27, 32, 38], [28, 36, 43, 51]]],
  0.85: [[[15, 23, 29, 34], [22, 32, 40, 48]], [[14, 18, 21, 25], [19, 24, 29, 33]]],
};

/** The rotation O.4 asks of the joint, rad; null past L/dt = 30 or 350 MPa, where the tables end. */
export function neededRotation(j: CompositeJointSpec, fy: number, slenderness: number, shored: boolean): number | null {
  if (slenderness > 30 || fy > 350) return null;
  const x = Math.max(15, slenderness), k = Math.min(2, SPANS.findIndex((_, i) => x <= SPANS[i + 1]! || i === 2)), load = j.loading === 'thirds' ? 1 : 0;
  const at = (row: readonly number[]) => row[k]! + (row[k + 1]! - row[k]!) * (x - SPANS[k]!) / 5;
  const [hard, mild] = NEEDED[j.betaVm]!, share = Math.max(0, (fy - 250) / 100);
  return (at(mild[load]!) + share * (at(hard[load]!) - at(mild[load]!))) * (shored ? 0.7 : 1) / 1e3;
}
