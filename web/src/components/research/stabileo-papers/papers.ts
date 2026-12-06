import { firstYieldCollapse } from './first-yield-collapse';
import { frictionPendulum } from './friction-pendulum';
import { frictionalLimitAnalysis } from './frictional-limit-analysis';
import { geomechanicsLimitAnalysis } from './geomechanics-limit-analysis';
import { inelasticPounding } from './inelastic-pounding';
import { legendreShearEnvelopes } from './legendre-shear-envelopes';
import { noPreviewIsolation } from './no-preview-isolation';
import { rockingOverturning } from './rocking-overturning';
import { seismicSeparation } from './seismic-separation';
import type { StabileoPaper } from './types';

export const STABILEO_PAPER_CONTENT: readonly StabileoPaper[] = [
  firstYieldCollapse,
  legendreShearEnvelopes,
  rockingOverturning,
  frictionPendulum,
  frictionalLimitAnalysis,
  geomechanicsLimitAnalysis,
  noPreviewIsolation,
  seismicSeparation,
  inelasticPounding,
];
