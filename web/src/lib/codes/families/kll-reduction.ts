/**
 * The live load reduction by influence area of ASCE 7 §4.7 (§4.8 in its 2005 edition) and the codes built on it:
 * L = Lo (0.25 + 4.57/√(KLL AT)) where KLL AT reaches the threshold, not below 0.5 Lo for one floor and 0.4 Lo for
 * more; heavy loads and passenger garages only by 20 % over two floors or more; assembly kept; a one-way slab's AT
 * at most 1.5 span².
 */
import type { ElementKind } from '../cirsoc101/live-loads';
import { K_LL } from '../cirsoc101/live-loads';
import type { SlabReductionBasis } from './load-codes';
import { msg, round, type EngineMessage } from '../message';
import type { ClauseRef } from '../regulation';

export interface KllReductionInputs {
  loKNm2: number; tributaryAreaM2: number; elementKind: ElementKind; floorsSupported: number;
  slab?: SlabReductionBasis;
  passengerGarage: boolean; publicAssembly: boolean; noReduction: boolean;
}

export interface KllReductionRule {
  /** The prefix of the code's messages, one for each of `KLL_REASONS`. */
  prefix: string;
  thresholdM2: number;
  heavyKNm2: number;
  /** Whether assembly keeps its load only up to the heavy limit (BNBC 2.3.13.4 a) or always (ASCE 7 §4.7.5). */
  assembly: 'upToHeavy' | 'always';
  refs: { table: ClauseRef[]; general: ClauseRef; kll: ClauseRef; heavy: ClauseRef; garage: ClauseRef; assembly: ClauseRef; slab: ClauseRef };
}

export const KLL_REASONS = ['notPermitted', 'slabSpan', 'assembly', 'garage', 'garageMulti', 'heavy', 'heavyMulti', 'below', 'applied', 'appliedFloor'] as const;
type KllReason = (typeof KLL_REASONS)[number];

export const ONE_FLOOR_SHARE = 0.5;
export const FLOORS_SHARE = 0.4;

export function reduceByKll(i: KllReductionInputs, r: KllReductionRule): { lKNm2: number; refs: ClauseRef[]; reason: EngineMessage } {
  const lo = i.loKNm2, multi = i.floorsSupported >= 2;
  const none = (key: KllReason, refs: ClauseRef[], params?: Record<string, number>) => ({ lKNm2: lo, refs, reason: msg(`${r.prefix}.${key}`, params) });
  const slab = i.slab?.kind === 'oneWay' ? i.slab : undefined;
  const span = slab?.spanM;
  const spanKnown = span !== undefined && Number.isFinite(span) && span > 0;
  const area = slab && spanKnown ? Math.min(i.tributaryAreaM2, 1.5 * span ** 2) : i.tributaryAreaM2;
  const kll = K_LL[slab ? 'other' : i.elementKind], kllAt = kll * Math.max(0, area);
  const spanRefs = slab ? [r.refs.slab] : [];
  const general = () => {
    if (!(kllAt >= r.thresholdM2)) return { l: lo, reaches: false, raw: lo, floor: lo };
    const raw = lo * (0.25 + 4.57 / Math.sqrt(kllAt)), floor = (multi ? FLOORS_SHARE : ONE_FLOOR_SHARE) * lo;
    return { l: Math.min(lo, Math.max(raw, floor)), reaches: true, raw, floor };
  };
  const byTwenty = (ref: ClauseRef, key: KllReason, params: Record<string, number> = {}) => {
    const l = Math.max(0.8 * lo, general().l);
    return { lKNm2: l, refs: [ref, r.refs.general, ...spanRefs], reason: msg(`${r.prefix}.${key}`, { ...params, l: round(l, 3) }) };
  };
  if (i.noReduction) return none('notPermitted', r.refs.table);
  if ((i.elementKind === 'other' && !i.slab) || (slab && !spanKnown)) return none('slabSpan', [r.refs.slab]);
  if (i.publicAssembly && (r.assembly === 'always' || lo <= r.heavyKNm2 + 1e-9)) return none('assembly', [r.refs.assembly], { limit: round(r.heavyKNm2, 2) });
  if (i.passengerGarage) return multi ? byTwenty(r.refs.garage, 'garageMulti') : none('garage', [r.refs.garage]);
  if (lo > r.heavyKNm2 + 1e-9) {
    const params = { lo: round(lo, 2), limit: round(r.heavyKNm2, 2) };
    return multi ? byTwenty(r.refs.heavy, 'heavyMulti', params) : none('heavy', [r.refs.heavy], params);
  }
  const refs = [r.refs.general, r.refs.kll, ...spanRefs];
  const g = general();
  if (!g.reaches) return none('below', refs, { kll, at: round(area, 1), kllAt: round(kllAt, 1), threshold: r.thresholdM2 });
  return {
    lKNm2: g.l, refs,
    reason: msg(`${r.prefix}.${g.raw < g.floor ? 'appliedFloor' : 'applied'}`, {
      kll, at: round(area, 1), kllAt: round(kllAt, 1), lo: round(lo, 3), l: round(g.l, 3), floorFactor: multi ? FLOORS_SHARE : ONE_FLOOR_SHARE,
    }),
  };
}
