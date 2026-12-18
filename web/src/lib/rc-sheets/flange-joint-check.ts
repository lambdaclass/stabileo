import { FLANGE_JOINT_MU } from './beam-row';
import { validFlangeJointInput, type FlangeJointInput } from './types';

const positive = (n: number) => Number.isFinite(n) && n > 0;

/** CIRSOC 201-2025 §22.9. Both envelopes are per metre, over both interfaces and all
 * factored combinations. The sheet's demand and its original concrete limit remain binding.
 * Reserve the full slab requirement and use the shear φ also for net tension, conservatively.
 * No credit for compression, hooks, bent bars or a second layer. */
export function checkFlangeJoint(
  input: FlangeJointInput,
  section: { vu: number; fc: number; hf: number; area: number; reserved: number; straight: number; ld: number },
) {
  const { fc, hf, area, reserved, straight, ld } = section;
  if (!validFlangeJointInput(input) || !Number.isFinite(reserved) || reserved < 0
    || ![section.vu, fc, hf, area, straight, ld].every(positive)) return;
  const phi = 0.75, fy = 420;
  const vu = Math.max(section.vu, input.vu);
  // 1 cm²/m × 1 MPa = 0.1 kN/m. Retain the existing 5.5 MPa ceiling even for monolithic concrete.
  const stress = phi * fy / 10;
  const cap = phi * Math.min(0.2 * fc, 3.3 + 0.08 * fc, 5.5) * 1000 * hf;
  const avf = vu / (stress * FLANGE_JOINT_MU), an = input.nu / stress;
  const required = reserved + avf + an;
  const available = Math.max(0, area - reserved - an);
  const steel = available * stress * FLANGE_JOINT_MU;
  const capacity = straight >= ld ? Math.min(cap, steel) : 0;
  const ratio = Math.max(vu / cap, required / area, ld / straight);
  if (![vu, cap, avf, required, ratio].every(positive) || !Number.isFinite(steel)
    || !Number.isFinite(an) || (input.nu > 0 && an === 0)) return;
  return { vu, cap, avf, an, required, capacity, ratio, ok: ratio <= 1 && straight >= ld && area >= required && capacity >= vu };
}
