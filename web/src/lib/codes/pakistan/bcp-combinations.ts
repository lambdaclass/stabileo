import type { CombinationInputs, LoadCombinationSpec } from '../cirsoc101/combinations';
import { service716, strength716, type Combinations716 } from '../asce7-16/combinations';
import { PSF } from '../asce7/refs';
import { A716, BCP } from './refs';

/** ASCE 7-16 Section 2.3.1 and 2.3.6, which Section 1605.1 adopts. */
export const PK_COMBINATIONS: Combinations716 = {
  prefix: 'loads.pk', roof: ['Lr', 'S', 'R'], companionLimitKNm2: 100 * PSF,
  refs: {
    adoption: [BCP('1605.1', 'load combinations')], basic: A716('2.3.1', 'basic combinations'),
    seismic: A716('2.3.6', 'basic combinations with seismic load effects'), service: A716('Appendix C', 'serviceability considerations'),
  },
};

export const pkStrength = (ci: CombinationInputs) => strength716(ci, PK_COMBINATIONS);
export const pkService = (ci: Pick<CombinationInputs, 'present'>): LoadCombinationSpec[] => service716(ci, PK_COMBINATIONS);
