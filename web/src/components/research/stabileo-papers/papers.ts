import { firstYieldCollapse } from './first-yield-collapse';
import { frictionalLimitAnalysis } from './frictional-limit-analysis';
import { inelasticPounding } from './inelastic-pounding';
import { legendreShearEnvelopes } from './legendre-shear-envelopes';
import type { StabileoPaper } from './types';

export const STABILEO_PAPER_CONTENT: readonly StabileoPaper[] = [firstYieldCollapse, legendreShearEnvelopes, frictionalLimitAnalysis, inelasticPounding];
