import { dynamicFactor, type Frame103 } from './column';

/** Frames and walls work as one system from this part of the base shear in the walls on; under it the frames keep their own factors. */
export const DUAL_FROM = 1 / 3;
/** Where chapter 4 gives a column beside walls its own rule, alike in both editions. */
export const DUAL_CLAUSES = { omega: '4.2.2.1', rm: '4.2.2.1', axial: '4.2.2.2', shear: '4.2.2.3' } as const;
const OMEGA = 1.2;
const RAMP = 0.3;

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** ω of a level of a column beside walls `hw` high; `levels` are the floors' heights over the fixity, m, the roof last, and 0 is the fixity. Over walls that stop short it rises from the floor under their top. */
export function dualOmega(frame: Frame103, levels: readonly number[], level: number, hw: number, t1?: number): number {
  const roof = levels.length, height = levels[roof - 1]!;
  if (level <= 0 || level >= roof) return 1;
  const z = levels[level - 1]!, under = levels.filter((x) => x < hw - 1e-6).at(-1) ?? 0, short = hw < height - 1e-6;
  if (short && z >= under - 1e-6) { const own = dynamicFactor(frame, t1); return own - (hw / height) * (own - OMEGA); }
  return Math.min(OMEGA, 1 + ((OMEGA - 1) * z) / (RAMP * height));
}

/** Rm; `nu` is Pu/(f'c·Ag), tension negative. */
export const dualMomentReduction = (omega: number, nu: number): number => clamp(1 + 0.5 * (omega - 1) * (10 * clamp(nu, -0.15, 0.1) - 1), 0.75, 1);

/** Rv under `above` storeys. */
export const dualAxialReduction = (above: number): number => Math.max(0.7, 1 - Math.max(0, above) / 67);

/** ωc of a storey, counted from one. */
export const dualShearFactor = (storey: number, count: number): number => (storey === 1 ? 2.5 : storey === count ? 2 : 1.3);

/** The least shear of the lowest storey, kN: its foot at Moc and its head at 1.30·φob·ME, kN·m. */
export const dualFootShear = (o: { moc: number; head: number; ln: number; hb: number }): number => (o.moc + 1.3 * o.head) / (o.ln + 0.5 * o.hb);
