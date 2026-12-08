import { card } from './card';

export const en = {
  ...card.en,
  citation: '”, the method of',
  referenceLabel: 'Against the production solvers and an independent implementation',
  noPublished: 'The paper’s examples are two real bridges whose models it does not publish; the method is applied here to the two-span beam of Der Kiureghian and Neuenhofer (1992), and no number of the paper is compared.',
  ideaHeading: 'What the paper shows',
  idea: 'Under support motions, the structure is pushed by inertia loads −MR whose shape is known in advance. Modes ignore that shape: some carry none of the load, and the static contribution of the modes left out is lost. Load-dependent Ritz vectors start from the static response to those loads, Eq. (9), and add blocks K⁻¹MY, Eq. (11), each made mass-orthonormal and orthogonal to the previous ones, then stiffness-orthogonal through a small eigenproblem. Used in place of modes in the MSRS rule, they reach a given accuracy with fewer vectors.',
  modelHeading: 'The beam and the input',
  model: 'The two-span beam of the 1992 page (20 elements per 50 m span, lumped masses), the same SEAOC-consistent input and Case 4 (wave passage at 400 m/s and incoherence with v_s/α = 600 m/s), the cross term with the sign of the 1992 tables. The production static solver gives the flexibility matrix (unit vertical loads at the 38 free nodes), the responses to those loads and the influence vectors; the production modal solver gives all 38 modes. The reference is MSRS with 16 modes.',
  resultHeading: 'What we get',
  result: 'For the shear beside the middle support of the flexible beam, three Ritz vectors (one block) overshoot the reference by {l3}, three modes undershoot it by {m3}; with six vectors the error is {l6} against {m6} with six modes. The deflections, dominated by the pseudo-static part, are right with three of either.',
  tryHeading: 'Try it',
  try: 'Change the number of vectors and compare both bases; look at the shape of the first Ritz vectors, the static responses to the support motions.',
  tryNine: 'Nine vectors',
  tryStiff: 'Stiff beam',
  checksHeading: 'Checks',
  checks: 'The production flexibility matrix is symmetric to 10⁻¹⁰ and the first four of its 38 production modes agree with the 1992 case ({n} checks, largest difference {max}). The Ritz vectors are mass-orthonormal to 10⁻⁹, their frequencies bound the modal ones from above, and the Ritz frequencies and MSRS peaks agree with an independent stdlib Python implementation to 10⁻⁷.',
  scopeHeading: 'Scope',
  limitations: [
    'The paper’s bridges (Auburn Ravine and Penstock) are not reproduced; their models are not in the paper.',
    'All loads start the first block; the paper’s reduction of linearly dependent starting vectors, Eq. (12), is not applied (three supports only).',
    'Reference: 16 modes, not all 38.',
  ],
  run: 'Recompute live', stop: 'Stop', restart: 'Restart', running: 'Computing…',
  replay: 'Precomputed replay (same solver)', live: 'Live result (production WASM)', error: 'Live calculation failed',
  beam: 'Beam', flexible: 'Flexible (T = 1 s)', stiff: 'Stiff (T = 1/4 s)', count: 'Vectors', basis: 'Basis shown', ldr: 'Ritz vectors', modes: 'Modes', vector: 'Vector shown', response: 'Response',
  responses: ['z₁ midspan 1', 'z₂ midspan 2', 'z₃ middle moment', 'z₄ shear, left', 'z₅ shear, right'],
  viewer: 'Basis vector on the production beam', viewNote: 'The chosen Ritz vector or mode, normalised and growing with the slider.',
  step: 'Amplitude',
  countAxis: 'Number of vectors', errorAxis: 'Error against 16 modes · %', reference: '16 modes', frequencies: 'ω of the basis · rad/s',
};

export type Strings = typeof en;
