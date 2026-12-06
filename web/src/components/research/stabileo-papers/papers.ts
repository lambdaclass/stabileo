import { biaxialTorsion } from './biaxial-torsion';
import { certifiedTrussOptimization } from './certified-truss-optimization';
import { firstYieldCollapse } from './first-yield-collapse';
import { fragilityEnvelopes } from './fragility-envelopes';
import { frictionPendulum } from './friction-pendulum';
import { frictionalLimitAnalysis } from './frictional-limit-analysis';
import { geomechanicsLimitAnalysis } from './geomechanics-limit-analysis';
import { inelasticPounding } from './inelastic-pounding';
import { legendreShearEnvelopes } from './legendre-shear-envelopes';
import { noPreviewIsolation } from './no-preview-isolation';
import { pragerSynge3d } from './prager-synge-3d';
import { rareGapBuckling } from './rare-gap-buckling';
import { rigidPlasticCommutation } from './rigid-plastic-commutation';
import { rockingOverturning } from './rocking-overturning';
import { seismicSeparation } from './seismic-separation';
import { singularStiffnessLimits } from './singular-stiffness-limits';
import { spectralLoadCapacity } from './spectral-load-capacity';
import { tensegrityCables } from './tensegrity-cables';
import { worstCaseSeismicEnergy } from './worst-case-seismic-energy';
import type { StabileoPaper } from './types';

export const STABILEO_PAPER_CONTENT: readonly StabileoPaper[] = [
  firstYieldCollapse,
  rigidPlasticCommutation,
  singularStiffnessLimits,
  legendreShearEnvelopes,
  worstCaseSeismicEnergy,
  rockingOverturning,
  frictionPendulum,
  pragerSynge3d,
  fragilityEnvelopes,
  frictionalLimitAnalysis,
  geomechanicsLimitAnalysis,
  certifiedTrussOptimization,
  tensegrityCables,
  rareGapBuckling,
  spectralLoadCapacity,
  noPreviewIsolation,
  seismicSeparation,
  biaxialTorsion,
  inelasticPounding,
];
