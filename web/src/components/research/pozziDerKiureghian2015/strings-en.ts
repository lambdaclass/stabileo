import { card } from './card';

export const en = {
  ...card.en,
  citation: '”, the method and example of',
  referenceLabel: 'Against the continuous cantilever and an independent implementation',
  noPublished: 'The paper reports its numerical application only in figures; no number is read from them here.',
  ideaHeading: 'What the paper shows',
  idea: 'The total acceleration of a floor is the sum of every modal total acceleration, and the modes we drop are not idle: the high ones move rigidly with the ground. Pozzi and Der Kiureghian add that rigid part back through the residual r = 1 − Σφᵢ Γᵢ of the modes kept, Eq. (9), correlated with each modal response, Eq. (18). Without it a modal combination predicts zero acceleration where the structure meets the ground; with it the base moves exactly with the ground.',
  modelHeading: 'The cantilever',
  model: 'A uniform cantilever 50 m long with 1 t/m and EI chosen so that T₁ = 1 s, as in the paper; 200 elements with lumped horizontal masses on the production 2D solver, fifty modes. Its first twenty frequencies agree with the continuous beam (Appendix A) within 0.05%.',
  inputHeading: 'The input',
  input: 'Our design spectrum: peak ground acceleration 4 m/s², rising to 10 m/s² between 0.04 and 0.15 s, flat to 0.4 s, then falling as 1/T, 5% damping. Its compatible PSD comes from ten iterations of the response-spectrum fit; the total-acceleration spectrum adds Sadek et al.’s correction quoted in the paper.',
  resultHeading: 'What we get',
  result: 'Near the base (2.5 m up) CQC with the rigid contribution gives {r3} m/s² with three modes and {r50} with fifty; without it, {c3} and {c50}. SRSS with the rigid contribution goes the wrong way as modes are added, because the many high modes it treats as independent are in fact all correlated with the ground.',
  tryHeading: 'Try it',
  try: 'Change the number of modes and the rule and watch the profile near the base.',
  tryOne: 'One mode',
  tryNoRigid: 'CQC without the rigid part',
  tryStiff: 'Stiffer cantilever (T₁ = 0.5 s)',
  checksHeading: 'Checks',
  checks: 'Production frequencies against the continuous cantilever and fifty-mode effective mass ({n} checks, largest difference {max}). The compatible PSD, the correlations of Eq. (16) and Eq. (18) at four heights for 1 to 50 modes agree with an independent stdlib Python implementation to 10⁻⁹. At the base the rule returns the ground acceleration exactly, with any number of modes.',
  scopeHeading: 'Scope',
  limitations: [
    'The paper’s spectrum and results are given only as figures; our spectrum has the same shape, not the same numbers.',
    'The simple rule of Eq. (18); the peak-factor version, Eq. (15), and the time-history comparison are not reproduced.',
    'Fifty modes of a 200-element model rather than the closed-form modes of the continuous beam.',
  ],
  run: 'Recompute live', stop: 'Stop', restart: 'Restart', running: 'Computing…',
  replay: 'Precomputed replay (same solver)', live: 'Live result (production WASM)', error: 'Live calculation failed',
  modes: 'Modes', rule: 'Rule', period: 'First period', mode: 'Mode shown',
  rules: { cqcRigid: 'CQC + rigid', cqc: 'CQC', srssRigid: 'SRSS + rigid', srss: 'SRSS' },
  viewer: 'Peak floor acceleration on the production model', viewNote: 'The cantilever with the mode shape growing with the slider; colour is the peak floor acceleration of the chosen rule, m/s².',
  step: 'Amplitude',
  pfaAxis: 'PFA · m/s²', heightAxis: 'Height · m', frequencies: 'Frequencies of the first modes · Hz',
};

export type Strings = typeof en;
