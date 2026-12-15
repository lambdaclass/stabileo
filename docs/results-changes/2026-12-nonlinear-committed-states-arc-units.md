# Committed nonlinear states and normalized arc-length

## Material nonlinear increments

A 2D or 3D material-nonlinear run that exhausts its iteration budget now stops at the first
unconverged increment and restores the last committed displacement vector and element states.
The reported load factor, reactions, member forces, applied loads and load–displacement history
all use that same committed increment. Every carried load is scaled, including member point
loads, pressure, thermal actions and self-weight; no part of the failed trial is presented as an
applied load.

The regression `material_unconverged_returns_only_the_last_committed_increment` compares both
dimensions against a direct solve at the committed factor. It verifies one accepted increment,
not the failed second increment, and checks displacements, reactions and member moments.

## Arc-length normalization

The shared spherical constraint is now

`||Δu||²_W / displacement_scale² + Δλ² = Δs²`.

`displacement_scale` is the initial free predictor's physical displacement norm. If that response
is zero, the prescribed-support norm is used instead. The result exposes this scale as
`displacementScale`. Load factors are dimensionless, so the same physical model follows the same
path when lengths and forces are rescaled. `initialDs`, `minDs` and `maxDs` all use this metric,
which is a breaking change for inputs written for the old mixed displacement/force norm.

The existing corrector still requires both equilibrium and the requested radius within tolerance.
A failed trial restores the last accepted point; it is not accepted merely because equilibrium
happens to hold. The root selection includes the load component, and invalid or backward trials
are retried with a smaller radius.

## Independent evidence

- Unit changes preserve the complete arc-length path, including rotations. Native/WASM witnesses
  cover support motion, constraints and point springs.
- Shared-driver tests cover both limit points, rejected backward roots, radius acceptance and
  exact restoration after a failed trial. The 20 path-following and 35 equivalence tests pass.
- DaDeppo's published limit load is 8.97. The normalized run reaches 9.011293, descends to
  7.704169, and its crown state and mesh-convergence study remain within their published
  tolerances. Its benchmark budget is 800 steps; the reference was not changed.
- Riks–Crisfield analytical tests pass. Native and generated evidence also pass: the shallow
  path's maximum normalized residual is 4.27446924e-13, and the von Mises path's is
  5.14139374e-6, below the respective 1e-5 and 5e-5 budgets. The path oracle includes the exact
  rigid-frame energy correction; the axial limit is only a normalization scale.
- The two frozen web snapshots were regenerated with the production WASM. Their final states
  independently reproduce the rigid-frame reference load within 2e-13 of its normalization.
- Lee's normalized replay uses a fixed radius of 0.085 and 200 steps. Its first sampled peak is
  1.8658667111 at step 76 and its final load factor is −0.9284163254. All six mesh/step studies
  meet the existing 1e-4 kN step-effect bound; the published comparison is unchanged.
- Roorda's replay uses a radius of 0.8 and stays on the documented post-buckling branch, ending at
  load 2.1875668081 and corner rotation 0.4676217258. All 26 frames reproduce from the production
  solver and the published buckling/Koiter comparisons are unchanged.
- Vella initializes dynamic runs by height-controlled continuation, so native and WASM start from
  the same physical inverted state rather than from potentially different arc-length branches.
  Its separate arc-length consumer keeps the original crossing candidate first, with height
  continuation as fallback. Acceptance requires a negative relaxed height and a stable
  antisymmetric tangent. The regression covers 24, 48 and 96 elements, and the inverted branch's
  fold is bracketed by height control.

The shallow Riks input uses a tighter solver tolerance (1e-8) and a fixed maximum radius of 0.05.
The von Mises replay uses Δs=6.25 and 1400 steps. Acceptance tolerances and independent physical
references were not relaxed.
