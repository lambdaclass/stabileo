import { card } from './card';

export const en = {
  ...card.en,
  citation: '”, the method of',
  referenceLabel: 'Against CQC along the principal axes and integrals over the fault, from the production modes',
  noPublished: 'The paper’s two example structures are defined only in a thesis and a report, and its results are figures; no number of the paper is compared here.',
  ideaHeading: 'What the paper shows',
  idea: 'The paper assumes principal axes along which the horizontal components of ground motion are uncorrelated, with the weaker component γ times the stronger and the same spectral shape. With the structure turned by θ from those axes, the mean peak response is Eq. (22): CQC over the modes plus two terms in θ, one for the rotation of the axes and one for the correlation it creates between the components along the structure axes. The critical angle, Eq. (23), does not depend on γ, which shows that an earlier expression by Wilson and Button, Eq. (24), is wrong. If the direction is random, Eq. (25) gives the root mean square of the response, with h₁ and h₂ from the distribution of the angle: ½ and 0 for a uniform angle, Eqs. (26)–(27) for an epicentre equally likely anywhere along a fault.',
  modelHeading: 'The bridge and the fault',
  model: 'The paper’s two example structures are defined only in a thesis and a report; its Table I lists their first four frequencies. We use the curved bridge of the 1998 CQC3 page: the same production modes and forces at the base of column 4 per mode, the same design spectrum along the major principal axis, 5% damping and no vertical component, as in the paper’s examples. The fault is the paper’s example, with a = 70, d = 20 and l = 100. Changing the abutment springs reruns the production modal solver.',
  resultHeading: 'What we get',
  result: 'For M_z at the base of column 4 the critical angle is {crit}°, the same for every γ. With γ = 0.5, Eq. (24) points to {wb}° and misses {wbLoss} of the critical response. Dropping the modal correlation (SRSS over the modes) underestimates M_z by {srss} with components of equal intensity: the bridge’s close modes do not move in perpendicular planes, the case in which the paper warns that SRSS fails even for γ = 1.',
  tryHeading: 'Try it',
  try: 'Change γ and watch the curves flatten as the two components approach equal intensity; switch the response, and turn the structure against the fault with ν.',
  tryWeak: 'γ = 0.25', tryMy: 'Moment M_y', tryFault: 'Fault at ν = 90°',
  checksHeading: 'Checks',
  checks: 'Computed from the production modes and column forces of the bridge ({n} checks, largest difference {max}): Eq. (22) equals CQC along the principal axes combined by SRSS for three values of γ and 36 angles; Eq. (23) gives the maximum of Eq. (22) over 36 000 angles for every γ; Eq. (25) with h₁ = ½ and h₂ = 0 equals the mean square of Eq. (22) over a uniform angle; and Eqs. (26)–(27) equal the integrals over an epicentre uniform along the fault. Every number on this page matches an independent stdlib Python implementation to 10⁻⁹.',
  scopeHeading: 'Scope',
  limitations: [
    'The paper’s structures (a) and (b) and its figures are not reproduced.',
    'No vertical component, as in the paper’s examples; the two horizontal components share one spectral shape and the ratios p/pᵢ are taken as one, as Eq. (22) assumes.',
    'The rules for the root mean square and the standard deviation of the peak, Eqs. (18)–(21), are not evaluated.',
  ],
  run: 'Recompute live', stop: 'Stop', restart: 'Restart', running: 'Computing…',
  replay: 'Precomputed replay (same solver)', live: 'Live result (production WASM)', error: 'Live calculation failed',
  response: 'Response', gamma: 'Ratio γ', nu: 'Fault orientation ν', abutment: 'Abutment springs', mode: 'Mode shown',
  responses: { N: 'Axial force N · kN', My: 'Moment M_y · kN·m', Mz: 'Moment M_z · kN·m' },
  viewer: 'Mode shape of the production model, plan view', viewNote: 'Plan view, the columns drawn slightly offset; horizontal mode shape normalised and growing with the slider.',
  step: 'Amplitude',
  angleAxis: 'θ · °', uniformSeries: 'Uniform Θ', faultSeries: 'Fault', tableHeading: 'The rules at the chosen γ',
  rule: 'Rule', angle: 'θ', value: 'Response', ratio: 'Against the critical',
  rows: { zero: 'Principal axes along the structure, θ = 0', critical: 'Critical angle, Eq. (23)', wilson: 'Wilson and Button, Eq. (24)', uniform: 'Uniform Θ, Eq. (25)', fault: 'Epicentre along the fault, Eqs. (25)–(27)', srss: 'SRSS over the modes, θ = 0' },
  srssHeading: 'Dropping the modal correlation', gammaAxis: 'γ', errorAxis: 'SRSS against CQC · %', frequencies: 'Periods · s',
};

export type Strings = typeof en;
