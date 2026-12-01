import { card } from './card';

export const en = {
  ...card.en,
  citation: '”, the method and example of',
  referenceLabel: 'Against an independent model of the primary system',
  publishedLabel: 'Table III',
  ideaHeading: 'What the paper shows',
  idea: 'A floor response spectrum is usually computed for an oscillator that does not push back: the floor motion is found first, then fed to the oscillator. When the oscillator is tuned to a mode of the structure and its mass is not negligible, the two exchange energy, the mode splits in two and the peak falls. Igusa and Der Kiureghian obtain the modal properties of the composite system from the subsystems by perturbation, Eqs. (3)–(6), including the non-classical damping that two different damping ratios create, and combine them by a random-vibration rule.',
  modelHeading: 'The plant',
  model: 'The paper’s 11-degree-of-freedom primary system (Figure 1, Tables I–II): a containment and an internal reactor as shear beams on horizontal and rocking soil springs, with the published masses, rotary inertias and shear areas. On the production 2D solver each member is a Timoshenko frame with its shear area and a flexural stiffness made rigid. Its first frequency is 1.814 Hz, against 1.810 Hz in Table III; the higher ones are stiffer than the paper’s (5.35 against 4.44 Hz for mode 2): Tables I and II give no flexural stiffness for the members, which the paper’s model must include. The floor spectra therefore use the paper’s own modal properties, Table III, as its method does.',
  inputHeading: 'The input and the oscillator',
  inputText: 'Kanai–Tajimi input as in the paper: wide band (ω_g = 2.5 Hz, ζ_g = 0.6) or narrow band (1.0 Hz, 0.2), 11 s of stationary shaking. The oscillator sits at the top of the internals (node 9), with 2% damping and mass ratios 0.0002, 0.002 and 0.01 to the plant, the paper’s values. We compute its total acceleration exactly from the composite frequency response, with the peak factors of Eqs. (22)–(23), and divide by the mean peak ground acceleration.',
  resultHeading: 'What we get',
  result: 'At the oscillator tuned to mode 2 the conventional spectrum is {none} times the ground acceleration; with the paper’s mass ratios it drops to {r1}, {r2} and {r3}. The perturbation formulas reproduce the exact frequencies of the tuned pair within 0.1% and its damping within 0.002 for the lightest oscillator; with the heavier ones the frequencies stay within 2% but the damping split is less accurate.',
  tryHeading: 'Try it',
  try: 'Add mass to the oscillator and watch the tuned peak split and fall; switch to the narrow-band input and the low modes take over.',
  tryHeavy: 'Mass ratio 0.01',
  tryNarrow: 'Narrow-band input',
  checksHeading: 'Checks',
  checks: 'The production modes of our 11-DOF model agree with an independent stdlib model of the same reading at 10⁻³ ({n} checks, largest difference {max}). The floor spectra and the exact tuned pairs agree with an independent Python implementation to 10⁻⁹; an almost massless oscillator reproduces the cascaded spectrum.',
  comparisonIntro: 'Table III frequencies against our production model, tolerance 0.5%: only mode 1 passes, for the reason given above. The floor spectra do not depend on these rows.',
  scopeHeading: 'Scope',
  limitations: [
    'The paper’s figures and its 20 simulated records per input are not reproduced; no number is read from the figures.',
    'Our floor spectra come from the exact composite frequency response; the paper’s modal combination of Eqs. (11)–(13) is not implemented, only its perturbation formulas, which are checked against the exact pair.',
    'The 11-DOF model as we read Tables I–II does not reproduce Table III beyond mode 1.',
  ],
  run: 'Recompute live', stop: 'Stop', restart: 'Restart', running: 'Computing…',
  replay: 'Precomputed replay (same solver)', live: 'Live result (production WASM)', error: 'Live calculation failed',
  ratio: 'Mass ratio', input: 'Input', wideBand: 'Wide band', narrowBand: 'Narrow band', mode: 'Mode shown', none: 'none',
  viewer: 'Mode shape of the production plant model', viewNote: 'Containment on the left, internals drawn 10 m to the right on the same base; the mode shape grows with the slider.',
  step: 'Amplitude',
  frequencyAxis: 'Oscillator frequency · Hz', spectrumAxis: 'Floor spectrum / PGA',
  pairHeading: 'Oscillator tuned to mode 2', perturbationColumn: 'Eqs. (3)–(4)', exactColumn: 'Exact pair', frequencies: 'Production frequencies · Hz',
  frequency: 'Frequency',
};

export type Strings = typeof en;
