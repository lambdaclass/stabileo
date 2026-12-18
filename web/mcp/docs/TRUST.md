# What a number from Stabileo MCP Local means (0.3.0-beta.2)

Four separate questions, answered separately:

| Question | Where it is answered |
|---|---|
| Is this result an equilibrium of the model? | `valid` on every result; `warning` and the members involved when it is not |
| Did the engine prove a bound on this very number? | `evidence` next to the number |
| Does a number someone reported match it? | `verify_result`'s `verdict` |
| Does the structure satisfy a design code? | Never answered: this version does not check codes |

## Validity

A static result is not an equilibrium when the one-way (tension-only, compression-only, cable) iteration did not converge, or when a superposed combination leaves a one-way member or a lifting support with a sign it cannot take. Every tool that reads such a result says so (`valid: false` and the reason): `solve`, `member_results`, `node_results`, `verify_result` (verdict `not_comparable`), `compare_models`, `parametric_sweep` rows, the PDF report ("NO EQUILIBRIUM"), the viewer (a ⚠ next to the case and a warning in the legend) and bundles (`not_an_equilibrium` on replay). P-Delta gives no displacements and no B2 when it did not converge or there is no second-order equilibrium.

## Evidence

Each certificate of the engine covers one kind of number. A number is covered only by the certificate of its kind:

| Number | `certificate` | Bound, in the number's own unit |
|---|---|---|
| A node's translation or rotation, the largest displacement | `displacement` | The bound on every DOF of the solution (mm for translations, mrad for rotations) |
| A member's end force or moment | `member_end_force` | The bound on that member's end forces, per component |
| The maximum, minimum or largest value along a member | `diagram_extreme` | The bound on the diagram at every point plus the gap between the stations the extreme was read at |
| A support reaction | `reaction` | That node's reaction bound, per component |
| A sum of reactions | `reaction_sum` | The sum of every node's bound; uncovered when one node has none |
| A frequency | `frequency_enclosure` | Its distance to the ends of the proven interval of that mode; uncovered when the interval has no upper end |
| The first buckling factor | `buckling_factor` | Its distance to the proven lower and upper bounds; the other factors are never covered |
| P-Delta displacements | `pdelta_fixed_point` | The bound on the fixed point; `stability_certified` says separately whether its stability was proved |

When a number has no evidence, `status` says why: `not_certified` (the engine tried, or certified the result without a bound for that kind), `pending` (still computing), `not_computed` (no certificate exists, for example several loaded cases and no combinations). The displacement bound of a result is never offered as evidence for a reaction or a force.

Modal: `enclosure_hz` per mode is matched to the engine's enclosures by frequency, not by position; `completeness.certified` with `no_mode_missed_below_hz` appears only when the engine proved that no mode is missing below that frequency.

## verify_result

The tolerance belongs to the number checked:

- `tolerance_pct` (default 2) of Stabileo's own value;
- `tolerance_abs` (default 0) in the quantity's unit (kN, kN·m, mm, mrad, Hz);
- plus the engine's proven bound on that number, when it has one.

`allowed.total = max(relative, absolute) + numerical_bound`. Nothing else in the model widens it: a 1000 kN reaction elsewhere does not change how a 1 kN reaction is judged.

| Verdict | When |
|---|---|
| `agrees` | The difference is within `allowed.total` and the signs match (or both are zero to precision) |
| `opposite_sign` | The magnitudes match within `allowed.total` and the signs differ: a convention to check, never an agreement |
| `disagrees` | Anything else; also a non-zero claim against a value that is zero to precision, unless `tolerance_abs` covers it |
| `not_comparable` | Stabileo's result is not an equilibrium |

"Zero to precision" means within the larger of the proven bound and 1e-9 of the largest quantity of the same kind in the result (floating-point noise only). Each check returns Stabileo's value at full precision, the difference, the relative difference, the allowances, the sign convention of that quantity and its evidence. Answers elsewhere carry six significant figures; comparisons never use the rounded values.

Sign conventions: reactions are the force the support exerts on the structure, global axes, z up; displacements in global axes; member forces in local axes (x from node I to node J), N positive in tension.

## Reproducibility bundles

| Digest | Covers |
|---|---|
| `model.sha256` | The model as the analysis reads it: nodes, materials, sections, members with releases and behaviour, supports, loads, cases, combinations, shells, constraints, connectors, local-axis convention, analysis settings, mass source, in a fixed key order. Not the name or the store's bookkeeping |
| `results.sha256` | Every static result of every case and combination at full precision: six displacements per node, six reactions per support, twelve end forces per member, and the one-way iteration's convergence. A value between the ends of a member follows from its end forces and its loads, so the two digests together fix it |
| `bundle_sha256` | Every byte of the bundle but itself |
| `engine.wasmHash` | The engine binary |
| Not covered | Modal, buckling and P-Delta results, and the certificates' bounds |

Replay checks the bundle digest and the model fingerprint before restoring anything, solves with the bundle's own self-weight and axis convention (and restores the session's convention after), reports `same_engine_build`, lists differences per case and combination, and leaves the session exactly as it was when the model cannot be solved.
