### BREAKING (results)
#### Committed nonlinear states and unit-invariant arc-length (2026-12-11)

Material-nonlinear 2D and 3D analyses now stop at an unconverged increment and restore the last committed displacements, element states, reactions, member forces and load-displacement point. All carried loads use the same committed load factor. Arc-length normalizes its displacement and load-factor terms by the initial physical predictor, uses the complete angle criterion and rejects trials with no real constraint root. Existing incomplete nonlinear results and arc-length paths can change; re-run affected analyses.
