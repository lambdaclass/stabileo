/**
 * A column under the flange forces of a moment connection — CIRSOC 301-2018 §J.10:
 *
 *   J.10.1  flange local bending (tension flange), φ = 0,90: Rn = 0,625·tf²·Fyf;
 *   J.10.2  web local yielding, φ = 1: Rn = (5k + N)·Fyw·tw away from the end, (2,5k + N) within d;
 *   J.10.6  panel zone shear, φ = 0,90, deformation not in the analysis:
 *           Rn = 0,6·Fy·dc·tw for Pu ≤ 0,4·Py, ·(1,4 − Pu/Py) above.
 *
 * Lengths in cm, stresses in MPa, forces in kN. Where a flange force exceeds J.10.1 or J.10.2, a
 * pair of transverse stiffeners is required; where the panel exceeds J.10.6, a doubler plate or
 * diagonal stiffeners.
 */
import { jointProvisions, type JointCodeId } from './provisions';

const E = 200000;

export function flangeLocalBending(tf: number, Fyf: number, code?: JointCodeId): number { return jointProvisions(code).yielding * 0.625 * tf * tf * Fyf; }

/** J.10.3, NBR 8800 5.7.4: a web crippling under a compressed flange; halved within d/2 of an end. */
export function webCrippling(i: { d: number; tw: number; tf: number; N: number; Fyw: number; nearEnd?: boolean }, code?: JointCodeId): number {
  const { interior, phi } = jointProvisions(code).webCripplingFactor, r = i.N / i.d;
  const spread = i.nearEnd && r > 0.2 ? 1 + (4 * r - 0.2) * (i.tw / i.tf) ** 1.5 : 1 + 3 * r * (i.tw / i.tf) ** 1.5;
  return (phi * (i.nearEnd ? interior / 2 : interior) * i.tw * i.tw * spread * Math.sqrt((E * i.Fyw * i.tf) / i.tw)) / 10;
}

/** J.10.5, NBR 8800 5.7.6: a web compressed from both flanges at one section. */
export function webCompressionBuckling(i: { h: number; tw: number; Fyw: number; nearEnd?: boolean }, code?: JointCodeId): number {
  return (jointProvisions(code).yielding * (i.nearEnd ? 12 : 24) * i.tw ** 3 * Math.sqrt(E * i.Fyw)) / i.h / 10;
}

export function webLocalYielding(i: { k: number; N: number; tw: number; Fyw: number; nearEnd?: boolean }): number {
  return 1.0 * ((i.nearEnd ? 2.5 : 5) * i.k + i.N) * i.Fyw * i.tw / 10;
}

export function panelZoneShear(i: { dc: number; tw: number; Fy: number; Pu: number; Py: number }, code?: JointCodeId): number {
  const base = 0.6 * i.Fy * i.dc * i.tw / 10;
  return jointProvisions(code).yielding * (i.Pu <= 0.4 * i.Py ? base : base * (1.4 - i.Pu / i.Py));
}

/** The panel's shear demand: the flange forces of the beam moments less the column shear above. */
export function panelZoneDemand(i: { momentsKNm: readonly number[]; db: number; columnShearKN: number }): number {
  const flange = i.momentsKNm.reduce((s, m) => s + Math.abs(m), 0) / (i.db / 100);
  return Math.max(0, flange - Math.abs(i.columnShearKN));
}

export interface ColumnWebCheck { id: 'flangeBending' | 'webYielding' | 'webCrippling' | 'webBuckling' | 'panelZone'; key: string; demandKN: number; phiRnKN: number; ratio: number; stiffener: boolean }

/** The checks of a column at a beam's flange forces, and whether stiffeners are needed. */
export function columnAtMomentJoint(i: {
  column: { d: number; tw: number; tf: number; k: number; Fy: number; A: number };
  beam: { d: number; tf: number };
  momentsKNm: readonly number[]; columnShearKN: number; columnAxialKN: number; nearEnd?: boolean;
  /** Beams on both sides: the web is compressed from both flanges. */
  bothSides?: boolean; code?: JointCodeId;
  /** The panel's shear where the caller has every beam's moment with its sign; else from `momentsKNm`. */
  panelShearKN?: number;
}): ColumnWebCheck[] {
  const cp = jointProvisions(i.code);
  const Mmax = Math.max(0, ...i.momentsKNm.map(Math.abs));
  const Ff = Mmax / ((i.beam.d - i.beam.tf) / 100);
  const flb = flangeLocalBending(i.column.tf, i.column.Fy, i.code);
  const wly = webLocalYielding({ k: i.column.k, N: i.beam.tf, tw: i.column.tw, Fyw: i.column.Fy, nearEnd: i.nearEnd });
  const Py = i.column.Fy * i.column.A / 10;
  const pz = panelZoneShear({ dc: i.column.d, tw: i.column.tw, Fy: i.column.Fy, Pu: Math.abs(i.columnAxialKN), Py }, i.code);
  const vpz = i.panelShearKN ?? panelZoneDemand({ momentsKNm: i.momentsKNm, db: i.beam.d - i.beam.tf, columnShearKN: i.columnShearKN });
  const crippling = webCrippling({ d: i.column.d, tw: i.column.tw, tf: i.column.tf, N: i.beam.tf, Fyw: i.column.Fy, nearEnd: i.nearEnd }, i.code);
  const row = (id: ColumnWebCheck['id'], demandKN: number, phiRnKN: number): ColumnWebCheck => ({ id, key: cp.clause[id], demandKN, phiRnKN, ratio: demandKN / phiRnKN, stiffener: demandKN > phiRnKN });
  const out = [row('flangeBending', Ff, flb), row('webYielding', Ff, wly), row('webCrippling', Ff, crippling)];
  if (i.bothSides) out.push(row('webBuckling', Ff, webCompressionBuckling({ h: i.column.d - 2 * i.column.k, tw: i.column.tw, Fyw: i.column.Fy, nearEnd: i.nearEnd }, i.code)));
  return [...out, row('panelZone', vpz, pz)];
}
