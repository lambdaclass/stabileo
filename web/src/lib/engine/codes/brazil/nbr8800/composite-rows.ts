/** What the rows of NBR 8800 composite beams and columns share: the worst row of each check, the steel member and its shear. */
import { statusOfRatio, type CheckInput, type CheckRow } from '../../../../design-contract';
import type { SteelDesignParams } from '../../argentina/cirsoc301';
import type { SteelShape } from '../../../design/materials/composite';
import { E_STEEL } from './composite-column';
import type { StageMoment } from './composite-service';
import { nbrSection, type NbrSection } from './section';
import { shearStrength } from './shear';

export interface NbrCompositeDemand { n: number; vStrong: number; vWeak: number; mStrong: number; mWeak: number; comboName: string; x: number }
/** The moments of a beam split by construction stage at every station; absent when the load cases were not solved one by one. */
export interface NbrStageMoments { ultimate: readonly StageMoment[]; service: readonly StageMoment[] }
export interface NbrCompositeGeometry { L: number; Lb: number; kStrong?: number; kWeak?: number; stage?: NbrStageMoments }

export const NBR8800_COMPOSITE = { code: 'nbr-8800', edition: '2024' } as const;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
export const inp = (symbol: string, value: number, unit?: string): CheckInput => ({ symbol, value: r3(value), ...(unit ? { unit } : {}) });

export class Rows {
  private worst = new Map<string, CheckRow>();
  add(key: string, title: string, clause: string, formula: string, demand: number, capacity: number, unit: string, inputs: CheckInput[], dm?: NbrCompositeDemand, steps: string[] = []): void {
    const ratio = capacity > 0 ? demand / capacity : demand > 0 ? Infinity : 0, prior = this.worst.get(key);
    if (prior && (prior.ratio ?? 0) >= ratio) return;
    this.worst.set(key, {
      ...NBR8800_COMPOSITE, clause, title, titleKey: `check.composite.${key}`, formula, inputs, demand: r3(demand), capacity: r3(capacity), unit, ratio: r3(ratio), status: statusOfRatio(ratio),
      ...(dm ? { combination: dm.comboName, location: `x = ${dm.x.toFixed(2)} m` } : {}), ...(steps.length ? { derivation: steps } : {}),
    });
  }
  /** A length that has to pass a limit: reaching it is not enough. */
  above(key: string, title: string, clause: string, formula: string, limit: number, value: number, unit: string): void {
    this.add(key, title, clause, formula, limit, value, unit, []);
    if (value <= limit) this.worst.set(key, { ...this.worst.get(key)!, status: 'fail' });
  }
  hold(key: string, title: string, clause: string, formula: string, status: 'unsupported' | 'notVerified'): void {
    this.worst.set(key, { ...NBR8800_COMPOSITE, clause, title, titleKey: `check.composite.${key}`, formula, inputs: [], ratio: null, status });
  }
  list(): CheckRow[] { return [...this.worst.values()]; }
}

export function steelMember(s: SteelShape, geo: NbrCompositeGeometry): { p: SteelDesignParams; sec: NbrSection } | null {
  const tw = s.tw ?? s.t ?? 0, tf = s.tf ?? s.t ?? 0;
  const p: SteelDesignParams = { Fy: s.fy, Fu: s.fu ?? s.fy * 1.25, E: E_STEEL, A: s.a, Iz: s.iy, Iy: s.iz, h: s.h, b: s.b, tw, tf, L: geo.L, Lb: geo.Lb, builtUp: s.rolled === false };
  const sec = nbrSection(p, s.kind);
  return sec && { p, sec };
}

export function shearRow(rows: Rows, m: { p: SteelDesignParams; sec: NbrSection }, clause: string, demands: readonly NbrCompositeDemand[]): void {
  const cap = { strong: shearStrength(m.p, m.sec, 'strong', []), weak: shearStrength(m.p, m.sec, 'weak', []) };
  for (const dm of demands) for (const [axis, v] of [['strong', dm.vStrong], ['weak', dm.vWeak]] as const) {
    if (Math.abs(v) > 0) rows.add('shear', 'Shear', `${clause}, ${cap[axis].clause}`, 'VSd ≤ VRd (steel)', Math.abs(v), cap[axis].Vrd, 'kN', [inp('Cv', cap[axis].Cv)], dm);
  }
}
