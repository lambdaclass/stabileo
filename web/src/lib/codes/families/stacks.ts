/**
 * The families of codes a project can generate its loads with, each as the adapters it binds to
 * every load role at once (null: the family has no code for that role, so the role is unbound).
 */
import type { ProjectRegulations, RegulationRole } from '../roles';

export type LoadFamilyChoice = 'cirsoc' | 'eurocode' | 'uk' | 'us' | 'turkey' | 'ecuador' | 'brazil' | 'mexico' | 'india' | 'colombia' | 'peru' | 'bangladesh' | 'pakistan' | 'chile' | 'bolivia' | 'vietnam' | 'indonesia';
export const LOAD_FAMILY_CHOICES: readonly LoadFamilyChoice[] = ['cirsoc', 'eurocode', 'uk', 'us', 'turkey', 'ecuador', 'brazil', 'mexico', 'india', 'colombia', 'peru', 'bangladesh', 'pakistan', 'chile', 'bolivia', 'vietnam', 'indonesia'];

export const FAMILY_STACKS: Record<LoadFamilyChoice, Partial<Record<RegulationRole, string | null>>> = {
  cirsoc: { basis: 'cirsoc101-2025-basis', loads: 'cirsoc101-2025-loads', wind: 'cirsoc102-2025', snow: 'cirsoc104-2005', seismic: 'inpres103-2018', thermal: 'cirsoc101-2025-thermal' },
  eurocode: { basis: 'en1990', loads: 'en1991-1-1', wind: 'en1991-1-4', snow: 'en1991-1-3', seismic: 'en1998-1', thermal: null },
  uk: { basis: 'en1990-uk', loads: 'en1991-1-1-uk', wind: 'en1991-1-4-uk', snow: 'en1991-1-3-uk', seismic: null, thermal: null },
  us: { basis: 'asce7-22-basis', loads: 'asce7-22-loads', wind: 'asce7-22-wind', snow: 'asce7-22-snow', seismic: 'asce7-22-seismic', thermal: null },
  turkey: { basis: 'ts500-2000-basis', loads: 'ts498-1997-loads', wind: 'ts498-1997-wind', snow: 'ts498-1997-snow', seismic: 'tbdy2018', thermal: null },
  ecuador: { basis: 'nec15-basis', loads: 'nec15-loads', wind: 'nec15-wind', snow: 'nec15-hail', seismic: 'nec15-seismic', thermal: null },
  brazil: { basis: 'nbr8681-basis', loads: 'nbr6120-loads', wind: 'nbr6123-wind', snow: null, seismic: 'nbr15421-seismic', thermal: null },
  mexico: { basis: 'ntc23-basis', loads: 'ntc23-loads', wind: 'ntc23-wind', snow: 'ntc23-hail', seismic: 'ntc23-seismic', thermal: null },
  india: { basis: 'is456-basis', loads: 'is875-loads', wind: 'is875-3-wind', snow: null, seismic: 'is1893-seismic', thermal: null },
  colombia: { basis: 'nsr10-basis', loads: 'nsr10-loads', wind: 'nsr10-wind', snow: 'nsr10-hail', seismic: 'nsr10-seismic', thermal: null },
  peru: { basis: 'e060-basis', loads: 'e020-loads', wind: 'e020-wind', snow: 'e020-snow', seismic: 'e030-seismic', thermal: null },
  bangladesh: { basis: 'bnbc2020-basis', loads: 'bnbc2020-loads', wind: 'bnbc2020-wind', snow: null, seismic: 'bnbc2020-seismic', thermal: null },
  pakistan: { basis: 'bcp2021-basis', loads: 'bcp2021-loads', wind: 'bcp2021-wind', snow: null, seismic: 'bcp2021-seismic', thermal: null },
  chile: { basis: 'nch3171-basis', loads: 'nch1537-loads', wind: 'nch432-wind', snow: 'nch431-snow', seismic: 'nch433-seismic', thermal: null },
  bolivia: { basis: 'nb1225002-basis', loads: 'nb1225002-loads', wind: 'nb1225003-wind', snow: null, seismic: 'nbds2023-seismic', thermal: null },
  vietnam: { basis: 'tcvn2737-basis', loads: 'tcvn2737-loads', wind: 'tcvn2737-wind', snow: null, seismic: 'tcvn9386-seismic', thermal: null },
  indonesia: { basis: 'sni1726-basis', loads: 'sni1727-loads', wind: 'sni1727-wind', snow: null, seismic: 'sni1726-seismic', thermal: null },
};

/** The family whose basis code the project binds, if it is one of these. */
export function loadFamilyOfRegulations(reg: ProjectRegulations): LoadFamilyChoice | null {
  const basis = reg.basis.adapterId;
  return LOAD_FAMILY_CHOICES.find((f) => FAMILY_STACKS[f].basis === basis) ?? null;
}
