### Added

#### Reproduce the 3D bracing experiments locally (2026-12-18)

The [AI research pipeline](../AI/README.md) generates synthetic frames, ranks bracing layouts with graph networks and simpler methods, and compares their predictions with Stabileo's linear solver in an offline demo.

The three-step planner follows two paths, checks each edit with the solver and compares both outcomes with an exhaustive sweep. The demo shows changes in millimeters. The Rust `solve_json` example accepts independent batches of added members with `--3d-batch`.

A single-frame review locates the largest relative sideways movement on each story. The six-solve benchmark compares motion rules and learned searches on 400 additional synthetic buildings. Its offline 3D view highlights the column with the largest movement on the selected story.

A corner-motion model ranks layouts from one unbraced analysis. Compare supervised and JEPA training, inspect misses, and try varied brace distributions on 800 additional frames in the offline demo.

A masked graph experiment ranks possible missing exterior braces. The offline review compares 24 intended and altered frames and shows how marking planned openings affects the suggestions.

The [beam and column study](../AI/MEMBER_REVIEW.md) generates gaps in synthetic 3D frames and measures the effect of restoring each member independently with the Rust solver.

The [roof reading experiment](../AI/ROOF_READINGS.md) compares three proposed members against four simulated instruments and measures sensitivity to noise and load changes.

The offline gallery includes a three-case preview and an interactive comparison of load assumptions, measurement errors and withheld suggestions. The preview uses only standard Python and a browser.

The [30 m shed experiment](../AI/shed/README.md) compares 6,912 planar layouts and sizing choices at three clearances. Inspect section cuts, test an extra kilogram on one bar and repeat the search under higher loads. Adding intermediate sizes reverses the ranking of two openings.

The [revision comparison](../AI/MEMBER_REVIEW.md#compare-revisions-before-guessing-intent) distinguishes an approved opening from a split joint. Reconnect a brace and change a beam release independently in the offline viewer. The [adaptive measurement replay](../AI/ACTIVE_READINGS.md) compares eight ways to select readings on synthetic frames, including tests with changed loads and stiffness. It also measures how stopping at the first suggestion affects false alarms.

The [graph transfer experiment](../AI/TRANSFER.md) compares training strategies when brace layouts change. Replay three suggestions against up to 70 solved alternatives in the offline gallery. The larger search benchmark compares up to 924 layouts per frame.

The [three-proposal replay](../AI/SHORTLIST.md) shows all 552 test buildings and nine strategies for choosing three layouts out of 924. The [JEPA research review](../research/JEPA.md) includes a separate test of changing load direction.

The [structural world model](../AI/world/README.md) lets you change the wind and brace layout in a 3D replay. Compare local roof movement and peak story movement with Rust, or run the four-step planner on a fresh synthetic frame.

The [column compression experiment](../AI/world/README.md#which-column-gains-the-most-compression) ranks columns after a brace move and compares changes in compression and support reactions with Rust.

The [review replay](../AI/world/REVIEW.md) compares ways to prioritize Rust checks across 384 synthetic buildings. Inspect a missed change in column compression and see how it responds to the review budget.

The [three-proposal demo](../AI/sizing/PROPOSALS.md) shows why Rust can reject the lightest brace pattern. The [sizing explorer](../AI/sizing/README.md) compares 384 synthetic frames as wind direction and constraints change. The [one-observation study](../AI/world/UPDATE.md) tests whether checking one move improves the remaining forecasts.

The [five-family shed benchmark](../AI/shed/README.md#five-web-families) searches 52,488 planar web and area combinations and checks the lightest match from each family against Rust under gravity and uplift.

The [tube benchmark](../AI/shed/TUBES.md) records axial checks and tests how assumed bottom chord restraints change the result. It also verifies roof displacement sensitivities on redundant webs.

The [3D shed benchmark](../AI/shed/SPATIAL.md) compares 33 lower bracing layouts under gravity and uplift. A mass-ordered search finds the same result as exhaustive enumeration with six Rust solves on the reference brief.

The [single-fault benchmark](../AI/shed/CHALLENGE.md) challenges shed layouts under gravity and reversed uplift, compares direct and JEPA rankings, and exports Rust replays for a redesign and an add-only repair.

The [combined study](../AI/shed/RESTRAINTS.md) checks 390 combinations of brace loss, side load and bearing stiffness. It exports a Rust replay of a three-way interaction and its seven controls.

The [interaction benchmark](../AI/shed/INTERACTIONS.md) trains direct and JEPA rankers, compares them with historical frequencies and replays their proposals with fresh Rust checks on held-out geometries.

The [variable-panel experiment](../AI/shed/GRAPH_SEARCH.md) compares supervised graph ranking with JEPA and mismatched future targets. A saved 42 m example reproduces a three-way interaction in Rust without retraining.

The [designer and challenger experiment](../AI/shed/DUEL.md) compares learned proposals with deterministic search. Its standalone Rust-backed replay checks every surviving candidate against the expanded damage scenarios and records why lighter alternatives were rejected.

The [offline structural self-play study](../AI/arena/README.md) adds variable-joint design, Rust adjoints and all-member-loss replay for paired 3D trusses. A graph cut reduces bracing length. The local gallery and tool interface expose failed layouts, repairs and the limits of the linear checks.

The [two-edit experiment](../AI/arena/PLANNING.md) compares learned tree search with a physical forecast and replays two examples where shrinking either brace alone fails. A [batch search](../AI/arena/BATCH.md) reuses the governing failure to test other designs and checks its choices against exhaustive enumeration.

The [hybrid world model](../AI/arena/HYBRID.md) learns corrections to physical forecasts and compares tree search with best-first planning over 24 possible section changes. A local example shows the edits that led to each saving.

The [roof planner](../AI/arena/REWIRE.md) compares one-step redesign with searches that check each intermediate layout. The local gallery shows all 16 changes on a roof that first gets heavier and finishes 184 kg lighter.

The [roof opening experiment](../AI/arena/OPENINGS.md) checks skylight and service clearances with asymmetric supports. A local example shows how a lighter layout can require a larger steel order.

The [1,000-roof study](../AI/arena/FLEET.md) optimizes shared stock orders and exports traceable cutting lists. An offline viewer follows cuts between roofs and shows how load changes affect the static checks.
