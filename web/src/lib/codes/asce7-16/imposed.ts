import type { PartitionLiveAllowance } from '../cirsoc101/live-loads';
import type { RoofLiveInputs, RoofLiveResult } from '../cirsoc101/roof-live';
import { msg, round } from '../message';
import type { ClauseRef } from '../regulation';
import { PSF } from '../asce7/refs';

export const THRESHOLD_M2 = 37.16;
export const HEAVY_LIMIT_KNM2 = 100 * PSF;
export const PARTITION_MIN_KNM2 = 15 * PSF;
export const PARTITION_EXEMPT_KNM2 = 80 * PSF;

/** Section 4.8.2: Lr = 20 R1 R2 psf, 12 ≤ Lr ≤ 20. */
export function roofLive716(i: RoofLiveInputs, prefix: string, ref: ClauseRef): RoofLiveResult {
  const at = Math.max(0, i.atM2);
  const r1 = at <= 18.58 ? 1 : at < 55.74 ? 1.2 - 0.011 * at : 0.6;
  const f = 0.12 * Math.max(0, i.slopePercent);
  const r2 = f <= 4 ? 1 : f < 12 ? 1.2 - 0.05 * f : 0.6;
  const lr = Math.min(20, Math.max(12, 20 * r1 * r2)) * PSF;
  return {
    lr, r1, r2, refs: [ref],
    reason: msg(`${prefix}.roofLive`, { at: round(i.atM2, 1), r1: round(r1, 3), f: round(f, 2), r2: round(r2, 3), lr: round(lr, 3) }),
  };
}

/** Section 4.3.2: at least 15 psf where partitions may move, none where the live load is 80 psf or more. */
export function partition716(lo: number, requested: number, prefix: string, ref: ClauseRef): PartitionLiveAllowance {
  const refs = [ref];
  if (lo >= PARTITION_EXEMPT_KNM2 - 1e-9) return { qKNm2: 0, exempt: true, refs, message: msg(`${prefix}.partition.exempt`, { lo: round(lo, 2), limit: round(PARTITION_EXEMPT_KNM2, 2) }) };
  const asked = requested > 0 ? requested : 0;
  const q = asked > 0 ? Math.max(asked, PARTITION_MIN_KNM2) : 0;
  return {
    qKNm2: q, exempt: false, refs,
    message: q === 0
      ? msg(`${prefix}.partition.off`, { min: round(PARTITION_MIN_KNM2, 2) })
      : asked < PARTITION_MIN_KNM2 - 1e-9
        ? msg(`${prefix}.partition.belowMinimum`, { q: round(asked, 3), min: round(PARTITION_MIN_KNM2, 2) })
        : msg(`${prefix}.partition.applied`, { q: round(q, 3) }),
  };
}
