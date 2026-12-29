import type { CombinationInputs } from '../cirsoc101/combinations';
import { service716, strength716, type Combinations716 } from '../asce7-16/combinations';
import { SNI1726, SNI1727 } from './refs';

/** SNI 1726:2019 4.2.2.1 and 4.2.2.3. The limit for L at 0.5 is printed as 4,78 kN/m², so a use of 100 psf (4.79) is above it. */
export const ID_COMBINATIONS: Combinations716 = {
  prefix: 'loads.id', roof: ['Lr', 'R'], companionLimitKNm2: 4.78,
  refs: {
    adoption: [], basic: SNI1726('4.2.2.1', 'basic combinations'), seismic: SNI1726('4.2.2.3', 'basic combinations with seismic load effects'),
    service: SNI1727('Appendix C', 'serviceability considerations'),
  },
};

export const idStrength = (ci: CombinationInputs) => strength716(ci, ID_COMBINATIONS);
export const idService = (ci: Pick<CombinationInputs, 'present'>) => service716(ci, ID_COMBINATIONS);
