/**
 * Concentrated forces on unstiffened tubes by CIRSOC 302-2005, chapter 8: a plate or a flange across
 * the tube (8.1), a plate along the middle of its face (8.2), and a force through a cap plate on the end
 * of a rectangular tube (8.3).
 *
 * Units: mm, MPa, kN. The text's expressions are in cm; the constants here are theirs in mm and N.
 */
import { statusOfRatio, type CheckInput, type CheckRow } from '../../../design-contract';

export type LocalForceKind = 'transverse' | 'longitudinal' | 'cap';

export interface LocalForceInput {
  kind: LocalForceKind;
  shape: 'round' | 'rect';
  /** The tube: width of the loaded face and depth of the walls beside it, or the outside diameter. */
  tube: { D?: number; B?: number; H?: number; t: number; Fy: number; R?: number };
  /** Seamed tubes take the lower φ of rectangular sections. */
  seamed: boolean;
  /** The force, kN, positive pressing on the tube. */
  P: number;
  /** Width of the plate across the tube, mm (8.1). */
  b1?: number;
  /** Thickness of the plate: the loading one (8.1, 8.2), or the cap (8.3), mm. */
  t1: number;
  /** Yield stress of the loading plate, MPa (8.1.2). */
  Fy1?: number;
  /** Length of bearing along the tube, or across the cap's wall (8.3), mm; t1 when absent. */
  N?: number;
  /** A like force presses on the opposite face. */
  opposed?: boolean;
  /** Walls of the end that share the force through the cap. */
  walls?: 1 | 2;
  /** Largest compression stress of the tube where the force acts, MPa. */
  f?: number;
  E?: number;
}

const base = { code: 'cirsoc-302', edition: '2005' } as const;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const inp = (symbol: string, value: number, unit?: string): CheckInput => ({ symbol, value: r3(value), ...(unit ? { unit } : {}) });

function row(titleKey: string, title: string, clause: string, formula: string, demand: number, phi: number, newtons: number, inputs: CheckInput[]): CheckRow {
  const capacity = (phi * newtons) / 1000, ratio = capacity > 0 ? demand / capacity : Number.POSITIVE_INFINITY;
  return { ...base, clause, title, titleKey, formula, inputs: [inp('φ', phi), ...inputs], demand: r3(demand), capacity: r3(capacity), unit: 'kN', ratio: r3(ratio), status: statusOfRatio(ratio) };
}

const refused = (reason: string): CheckRow[] => [{ ...base, clause: '8', title: 'Limits of applicability', titleKey: 'check.hss.limits', formula: reason, inputs: [], ratio: null, status: 'unsupported', derivation: [reason] }];

export function tubeLocalForceRows(i: LocalForceInput): CheckRow[] {
  const { t, Fy } = i.tube, P = Math.abs(i.P), E = i.E ?? 200000, N = i.N ?? i.t1;
  const share = Math.min(1, Math.max(0, i.f ?? 0) / Fy), kp = 1 - 0.3 * share - 0.3 * share * share;
  if (i.shape === 'round') {
    const D = i.tube.D!;
    if (i.kind === 'cap') return refused('8.3 reads rectangular tubes only');
    if (i.kind === 'longitudinal') return [row('check.hssLocal.face', 'Distortion of the face', '8.2 (8.2.1)', 'Rn = 5·Fy·t²·(1 + 0,25·N/D)·kp', P, 1, 5 * Fy * t * t * (1 + (0.25 * N) / D) * kp, [inp('N', N, 'mm'), inp('kp', kp)])];
    const b1 = i.b1 ?? 0;
    if (b1 > D) return refused(`b1 = ${r3(b1)} mm ≤ D = ${r3(D)} mm`);
    return [row('check.hssLocal.face', 'Distortion of the face', '8.1 (8.1.1)', 'Rn = 5·Fy·t²/(1 − 0,81·b1/D)·kp', P, 1, ((5 * Fy * t * t) / (1 - (0.81 * b1) / D)) * kp, [inp('b1/D', b1 / D), inp('kp', kp)])];
  }
  const B = i.tube.B!, H = i.tube.H!, R = i.tube.R ?? 1.5 * t, h = H - 2 * R, phi = i.seamed ? 0.95 : 1, crippling = i.seamed ? 0.7 : 0.75;
  if (i.kind === 'cap') {
    const each = P / (i.walls ?? 1);
    const out = [row('check.hss.sidewallYield', 'Wall local yielding', '8.3 (8.3.1)', 'Rn = (5·t1 + N)·Fy·t ≤ B·Fy·t', each, phi, Math.min(5 * i.t1 + N, B) * Fy * t, [inp('t1', i.t1, 'mm'), inp('N', N, 'mm')])];
    if (i.P > 0) out.push(row('check.hss.sidewallCrippling', 'Wall local crippling', '8.3 (8.3.2)', 'Rn = 0,8·t²·[1 + 3·N/(B/2)·(t/t1)^1,5]·√(E·Fy·t1/t)', each, crippling, 0.8 * t * t * (1 + ((6 * N) / B) * (t / i.t1) ** 1.5) * Math.sqrt((E * Fy * i.t1) / t), [inp('t1', i.t1, 'mm'), inp('N', N, 'mm')]));
    return out;
  }
  if (i.kind === 'longitudinal') {
    const s = i.t1 / B;
    if (s >= 1) return refused(`t1 = ${r3(i.t1)} mm < B = ${r3(B)} mm`);
    return [row('check.hssLocal.face', 'Distortion of the face', '8.2 (8.2.2)', 'Rn = Fy·t²/(1 − t1/B)·[2·N/B + 4·√(1 − t1/B)]·kp', P, phi, ((Fy * t * t) / (1 - s)) * ((2 * N) / B + 4 * Math.sqrt(1 - s)) * kp, [inp('N', N, 'mm'), inp('t1/B', s), inp('kp', kp)])];
  }
  const b1 = i.b1 ?? 0, spread = 10 / (B / t), Fy1 = i.Fy1 ?? Fy;
  if (b1 > B + 1e-6) return refused(`b1 = ${r3(b1)} mm ≤ B = ${r3(B)} mm`);
  const out = [row('check.hssLocal.plate', 'Uneven load in the plate', '8.1 (8.1.2)', 'Rn = 10·Fy·t·b1/(B/t) ≤ Fy1·t1·b1', P, phi, Math.min(spread * Fy * t, Fy1 * i.t1) * b1, [inp('b1', b1, 'mm'), inp('t1', i.t1, 'mm'), inp('Fy1', Fy1, 'MPa')])];
  if (b1 >= B - 2 * t) {
    out.push(row('check.hss.sidewallYield', 'Wall local yielding', '8.1 (8.1.3)', 'Rn = 2·(5·R + N)·Fy·t', P, phi, 2 * (5 * R + N) * Fy * t, [inp('R', R, 'mm'), inp('N', N, 'mm')]));
    if (i.P > 0) out.push(row('check.hss.sidewallCrippling', 'Wall local crippling', '8.1 (8.1.4)', 'Rn = 1,6·t²·(1 + 3·N/h)·√(E·Fy)', P, crippling, 1.6 * t * t * (1 + (3 * N) / h) * Math.sqrt(E * Fy), [inp('N', N, 'mm'), inp('h', h, 'mm')]));
  } else if (b1 > 0.85 * B) {
    out.push(row('check.hss.punching', 'Punching shear', '8.1 (8.1.5)', 'Rn = 0,6·Fy·t·(2·t1 + 2·bep)', P, phi, 0.6 * Fy * t * (2 * i.t1 + 2 * Math.min(spread * b1, b1)), [inp('bep', Math.min(spread * b1, b1), 'mm')]));
  }
  if (i.opposed && i.P > 0) out.push(row('check.hssLocal.wallBuckling', 'Buckling of the walls', '8.1 (8.1.6)', 'Rn = 48·t³·√(E·Fy)/h', P, i.seamed ? 0.85 : 0.9, (48 * t ** 3 * Math.sqrt(E * Fy)) / h, [inp('h', h, 'mm')]));
  return out;
}
