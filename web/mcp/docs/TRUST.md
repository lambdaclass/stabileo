# What a number from Stabileo MCP Local means (0.4.0-beta.8)

Four separate questions, answered separately:

| Question | Where it is answered |
|---|---|
| Is this result an equilibrium of the model? | `valid` on every result; `warning` and the members involved when it is not |
| Did the engine prove a bound on this very number? | `evidence` next to the number |
| Does a number someone reported match it? | `verify_result`'s `verdict` |
| Does the structure satisfy a design code? | Never answered: this version does not check codes |

## Validity

A static result is not an equilibrium when the one-way (tension-only, compression-only, cable) iteration did not converge, or when a superposed combination leaves a one-way member or a lifting support with a sign it cannot take. Every tool that reads such a result says so (`valid: false` and the reason): `solve`, `member_results`, `node_results`, `verify_result` (verdict `not_comparable`), `compare_models`, `parametric_sweep` rows, the PDF report ("NO EQUILIBRIUM"), the viewer (a ⚠ next to the case and a warning in the legend) and bundles (`not_an_equilibrium` on replay). P-Delta gives no displacements and no B2 when it did not converge or there is no second-order equilibrium, and then says `converged: false` and `stable: false` where it applies: `converged: true` means a converged second-order solution exists.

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
| `agrees` | \|claimed − Stabileo\| ≤ `allowed.total`. Always, with no exception: no zero band, no reference magnitude and no rounding widens it. When `tolerance_abs` is as large as Stabileo's value and no more than 1 % of the largest quantity of its kind in the result, both read as zero to within it and the note says the agreement says nothing about the sign |
| `inconclusive` | Within `allowed.total` only because the tolerance reaches past zero: a relative one of 100 % or more, or an absolute one as large as the value and above 1 % of the largest quantity of its kind. It would accept 0 and the opposite sign too, so the claim is neither confirmed nor refuted (0 kN against 36 kN with `tolerance_pct` 100; −54 kN·m against 54 with `tolerance_abs` 200) |
| `opposite_sign` | Not within `allowed.total`, both numbers are outside the resolution (below), the signs differ and the magnitudes match within `allowed.total`: a convention to check, never an agreement |
| `disagrees` | Anything else outside `allowed.total` |
| `not_comparable` | Stabileo's result is not an equilibrium; a number is not finite; or, with no certificate, both numbers are below the resolution and the tolerance given cannot decide (`tolerance_abs_needed` says what would) |

The resolution is the number below which the computation cannot tell a value from zero. With a certificate it is the proven bound on that number. Without one it is an estimate, 1e-12 of the largest quantity of the same kind in the same result, labelled `floating_point_estimate`. It never turns a disagreement into an agreement: it only decides whether a sign means anything (`opposite_sign` needs both numbers above it) and whether two numbers that are both noise can be judged at all. A subnormal number (below 2.2e-308) is always below it. A claim of 0 against a computed 1e-13 kN with no tolerance_abs is `not_comparable` with `tolerance_abs_needed` 1e-13, not `agrees`.

Each check returns Stabileo's value at full precision (`stabileo`), the value as other answers show it, rounded to six significant figures (`stabileo_shown`), the difference, the relative difference, the allowances and the resolution, the sign convention of that quantity and its evidence. Comparisons never use the rounded value. A claim equal to the rounded value that does not agree says so (`rounding`), and `tolerance_pct` 0.0005 covers the rounding. Bounds are given unrounded.

`verify-policy.test.ts` checks the rule on 20 000 pairs from 1e-320 to 1e12 (every `agrees` is inside `allowed.total`, every `opposite_sign` has both numbers above the resolution), on Codex's case (+5e-7 against −5e-7 with a 1000 kN reference: `opposite_sign`, not `agrees`), on zeros, subnormals, opposite signs, scaled models and results without a certificate.

A model imported from a project whose assumptions this server changes is not compared or solved until the import accepts the simplifications; after that, every check carries `differs_from_project` with the list, so an agreement is never read as an agreement with the project as Stabileo PRO solves it ([LIMITATIONS.md](LIMITATIONS.md), "Projects made in Stabileo PRO").

Sign conventions: reactions are the force the support exerts on the structure, global axes, z up; displacements in global axes; member forces in local axes (x from node I to node J), N positive in tension; bending moments as the solver gives them in those axes (a simply supported beam under gravity: My positive). The app's figures and 3D diagrams, in the chat viewer and in the report, write bending moments with the opposite sign and draw each diagram on the side in tension: the same beam reads "My -54.0 kN·m" there.

## Reproducibility bundles

| Digest | Covers |
|---|---|
| `model.sha256` | The model as the analysis reads it: nodes, materials, sections, members with releases and behaviour, supports, loads, cases, combinations, shells, constraints, connectors, local-axis convention, analysis settings, mass source, in a fixed key order. Not the name or the store's bookkeeping |
| `results.sha256` | Every static result of every case and combination at full precision: six displacements per node, six reactions per support, twelve end forces per member, and the one-way iteration's convergence. A value between the ends of a member follows from its end forces and its loads, so the two digests together fix it |
| `bundle_sha256` | Every byte of the bundle but itself |
| `engine.wasmHash` | The engine binary |
| Not covered | Modal, buckling and P-Delta results, and the certificates' bounds |

Replay checks the bundle digest and the model fingerprint before restoring anything, solves with the bundle's own self-weight and axis convention (and restores the session's convention after), reports `same_engine_build`, lists differences per case and combination, and leaves the session exactly as it was when the model cannot be solved.
