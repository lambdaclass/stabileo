# Structural optimization research roadmap

**Experiments and next steps · 2026-12-26** · [Research programme](DESIGN.md) · [AI experiments](../AI/ROADMAP.md) · [Product direction](../docs/roadmap/AI_ROADMAP.md#structural-ai-research-roadmap)

**Current scope.** Build independent research tools for the [P1–P3 programme](../AI/ROADMAP.md#research-priorities). Start with realistic constraints, Rust sensitivities and truss layout optimization. Keep all inputs, outputs and offline replays usable without the application. Viewer integration and product work are deferred.

## Removing one member from a spatial truss

The [variable-joint search](../AI/arena/RESULTS.md) admits new joints, bars, seats and tube choices in a fixed roof envelope. The Rust adjoint checks signed displacement derivatives for every coordinate and area. Independent replay exposed a missing wind direction and lateral mechanisms in the original paired layouts.

The [graph cut experiment](../AI/arena/BRACING.md) minimizes bracing length under a two-path condition for independently stable planar sides. It reproduced all seven mechanism lists. Try the following extensions in order.

1. The [stock-length pilot](../AI/arena/STOCK.md) found that selecting larger tubes can reduce purchased steel. Replace the ideal cross-plane bars with admissible connection locations and explicit clearance, fabrication and splice constraints. Separate mass and installed cost objectives. Compare with the same controls at fixed support positions.
2. Test brace slack, elastic support springs and simultaneous support and member damage. Determine when the graph condition ceases to describe the mechanism set. Preserve failed cases and verify the stability model independently.
3. Repeat the search with geometric imperfections, local member curvature and construction sequence checks. Document required national choices and load combinations before treating an axial resistance screen as evidence for any specific code provision.
4. Benchmark whether a [learned ranking](../AI/arena/LEARNING.md) reduces the total time to a verified spatial candidate, including failed proposals and reanalysis. Preserve the simple physics rule.

## Reusing a failure across designs

The [two-diagonal example](../AI/arena/PLANNING.md) isolates stiffness redistribution by holding self-weight fixed. Preserve both the failing single edits and the successful combination as regression cases. Test whether the interaction survives joint flexibility, alternative member lengths and geometric nonlinearity.

The [batched incident test](../AI/arena/BATCH.md) recomputes a failing case across proposals with up to four changed members. It matched exhaustive search on 64 new synthetic truss pairs. Reuse a factorization only while connectivity, restraints and the linear load model support the update. Test more than one structural family and compare elapsed time through final verification before adopting it in another solver.

The [hybrid world model](../AI/arena/HYBRID.md) predicts 22 group maxima after a set of tube changes. The fixed action set lets best-first search score promising combinations cheaply.

The [roof topology experiment](../AI/arena/REWIRE.md) lets added braces unlock later removals. Permitting a third extra brace opened routes to lighter designs on eight more of 96 matched truss pairs. A single direct reversal was effective when only the endpoint mattered. Vary panel counts, charge for setup and replay, and test whether the same moves remain useful when connection constraints apply. Treat any proposed construction sequence as a separate analysis.

The [matched opening study](../AI/arena/OPENINGS.md) isolated one lateral restraint on 96 roof pairs. Of 76 with passing routes in both conditions, four used less installed steel but required a larger order with the restraint. The portfolio experiment below extends this to shared stock. Include the restraint, connections and support reactions in the comparison. Keep bearing conditions fixed unless the brief explicitly permits a change.

The [1,000-roof order study](../AI/arena/FLEET.md) saved 239.9 t by sharing cuts with fixed designs. Only 525 original designs passed the spatial screen with 1% more imposed load. Next, enforce a load envelope before ranking alternatives, price sorting and transport between sites and compare multiple stock lengths. Recheck the full buckling envelope after any resizing. The current two-piece packing proof assumes 12 m stock and members longer than 4 m.

## Five alternatives for the 30 m shed

Given the envelope, supports, loads and material catalogue, find the lightest practical alternatives in five distinct structural families. Report fewer when fewer qualify. State where the search is exhaustive and where a lighter solution could still exist.

**First control.** The [five-family command](../AI/shed/README.md#five-web-families) enumerates 52,488 synthetic planar designs. It reproduces the original 6,912 choices and extends the search to redundant crossed webs. Adding two members and rearranging the diagonals reduced the minimum from 1,616.35 to 1,526.84 kg at zero lift. All ten finalist replays warned about unbounded second-order effects. The five outputs differ in web connectivity within one roof system. Broader roof systems and practical acceptability remain open.

**Axial member checks.** The [tube study](../AI/shed/TUBES.md) uses eight circular tube sizes. At zero lift, the lightest result grows from 1,737.65 to 2,129.44 kg when axial checks are added. Doubling the assumed lateral buckling length of the bottom chord invalidates each of the five original axial winners. The [paired-truss study](../AI/shed/SPATIAL.md) now models explicit lateral bracing. Recheck the 3D members and connections under the resulting forces and moments next. Keep full design eligibility blocked until the required checks below have evidence.

| Stage | Next experiment | Test for advancing |
|---|---|---|
| Freeze the brief | Specify the roof envelope and clearances, load attachment points, restraints, combinations, section geometry, grades, effective lengths and permitted connections. Record the design standard, edition and applicable assumptions. | Reject incomplete briefs for comparisons that require the missing inputs. Keep the existing area-only case as a regression fixture. |
| Check constraints | Build a per-member and per-load record of demand, capacity, units, governing case, check source and result. Include stability, serviceability, restraints, connection and support checks. | Compare pass, failure and boundary examples with hand calculations or independent published examples. Block eligibility on any failed, unsupported or unresolved required check. |
| Generate | Use [R1](#r1--the-shed-experiment) to optimize connectivity, then choose buildable sections. Include a conventional control. Freeze family definitions before searching. | Collapse equivalent graphs after joint renumbering and reflection where the brief permits it. Section substitutions alone never count as new layouts. Report the best checked mass and fabrication quantities per family. |
| Improve | Use [R2](#r2--show-where-one-more-kilogram-helps) to propose size and geometry edits, then compare direct and JEPA rankings on identical edit sets. | Charge every setup, search and verification solve. Report time to first match, best verified mass, family coverage and gap to the known minimum at matched budgets. |
| Verify and inspect | Rebuild finalists from the brief with fresh loads in Rust FEM. Store solver inputs, governing checks, warnings, rejected edits and mass breakdowns. Use an offline replay to compare geometry, load paths and constraints. | An independent run reproduces all decisions. A numerical match alone cannot establish code compliance. Preserve the original design when nothing qualifies. |

Extend the benchmark to 3D braced bays before scaling the [world model and nonlinear experiments](../AI/ROADMAP.md#research-priorities). Use a separate nonlinear dataset for earthquake response. The P3 agent should be able to replay a decision from these records without access to the training process.

The question worth answering is **how much material does a simpler, more usable design cost?** A useful result could be a small increase in mass that eliminates an entire section size or several connections. A failed search should explain which constraints ruled candidates out and which have yet to be checked.

## Where we start

The [Fairclough reproduction](optimisation/fairclough-2026/README.md) uses Clarabel.rs for a five-node gridshell with self-weight. Its reference comparison and browser execution are useful precedents. The planar shed needs its own formulation and validation. The [existing brace planner](../AI/README.md#follow-the-planner) explores discrete edits on synthetic buildings. It provides a search baseline, with a different objective.

Run `python3 AI/pipeline.py gallery` and open `AI/runs/shed.html` for the [first offline comparison](../AI/shed/README.md). It uses synthetic area choices and linear axial checks. No paper status or production feature has changed.

| Experiment | First deliverable | Evidence needed to advance |
|---|---|---|
| **R1 · Generate layouts** | [6,912 choices per opening and a continuous bound](../AI/shed/README.md#a-tempting-lower-bound-that-fails-replay) | Hand check complete. Reproduce a published case and reconcile quantities after discretization. |
| **R2 · Explain sensitivities** | [Rust area derivatives with self-weight and one-kilogram replays](../AI/shed/README.md#what-one-extra-kilogram-does) | Area derivatives matched finite differences on held-out cases. Measure factorization reuse and test position changes. |
| **R3 · Compare practical alternatives** | [Mass versus clearance and number of sizes](../AI/shed/README.md#try-the-saved-results). Fabrication rates and details remain open. | Enumeration and a conventional control are available. Test the fabrication assumptions against actual quantities. |
| **R4 · Generalize** | Repeat the workflow on a 3D braced bay, then a multi-bay frame with locked architectural zones | Show which methods transfer and publish failures, runtime and memory on each model family |

## R1 · The shed experiment

**Prototype evidence.** The 30 m benchmark exhausts 32 mirrored patterns with three independent area groups. A one-size rule adds about 212 kg at zero lift. A 5% increase in external loads pushes all three minimum-mass designs past a filter. The [continuous study](../AI/shed/relaxation.py) uses SciPy/HiGHS as an independent reference. Its equilibrium bounds pass a two-bar check and a numerical dual check. All three continuous solutions exceed the stress and displacement filters when rebuilt elastically in Rust. Keep those bounds separate from checked alternatives.

The [held-out comparison](../AI/shed/README.md#results-on-held-out-briefs) found agreement between Rust and independent statics on all 4,886,784 designs. Use the matrix method for this determinate family and keep the Rust recheck when proposing a design.

**Sensitivity to available sizes.** With the original and +5% roof loads required together, the 0.75 m lift uses 42.5 kg less steel than the flat option in the six-size catalogue. It uses 205.1 kg more after adding intermediate areas. The [refinement study](../AI/shed/README.md#does-more-clearance-always-cost-steel) holds the rest of the brief fixed. Check rankings against real available sections before presenting a saving.

**3D revision control.** The [paired model replay](../AI/MEMBER_REVIEW.md#compare-revisions-before-guessing-intent) keeps a requested opening through four combinations of reconnecting a brace and changing a beam release. Across 64 synthetic frames, the brace connection determined whether the linear model solved. In the saved example the release changed an end moment with little change in peak movement. Include local member responses alongside global objectives in the 3D comparison.

**Choosing training cases.** The [independent sampling test](../AI/shed/README.md#fresh-sampling-results) held the training budget fixed and changed which briefs were labelled. Covering the span, depth, clearance and load ranges improved JEPA’s within-1% rate by 1.61 percentage points on fresh cases. Include this simple sampling rule in the 3D experiments.

**Remaining work.** Cross-check the same formulation with Clarabel.rs, reproduce a published case, extend the permitted connectivity and establish the missing structural checks before expanding design claims.

1. **Freeze the brief.** Publish coordinates, supports, panel points, permitted roof depth and pitch, mandatory load points, keep-out regions, material data, load cases and units. Treat gravity and uplift as separate synthetic cases. Hold the 30 m span fixed for comparisons. Vary span only in separate briefs.
2. **Build the controls.** Size a conventional Pratt or Warren layout under the same brief. Also solve a tiny case with an independently known answer. Record the baseline's violations before reporting any savings.
3. **Choose connections.** On a fixed grid, generate admissible candidate bars. Document when crossing bars share a joint. Minimize total volume with continuous nonnegative member areas, nodal equilibrium for each fixed load case and axial tension and compression stress bounds. Share areas across cases. Use Clarabel.rs for the planned Rust implementation. See [LayOpt](https://link.springer.com/article/10.1007/s00158-021-03009-8) for the educational workflow.
4. **Make discrete alternatives.** Try grouping sections, limiting short bars and reducing joint count. Keep a length-based complexity penalty distinct from a fixed cost for each active joint. For exact discrete choices, compare enumeration on tiny examples with [mixed-integer layout optimization](https://eprints.whiterose.ac.uk/id/eprint/152827/8/Fairclough-Gilbert2020_Article_LayoutOptimizationOfSimplified.pdf). Track the cost of every simplification and catalogue substitution.
5. **Rebuild and check.** Reassemble the actual candidate with the selected sections, refresh self-weight and other affected loads, and rerun the Rust solver. Check connectivity, mechanisms, equilibrium, displacements and force redistribution. List buckling, lateral restraint, connection, serviceability and applicable design checks individually as passed, failed or unevaluated. Keep invalid and incomplete alternatives out of the feasible comparison.

The continuous optimum applies only to the specified idealization and candidate set. A planar example leaves out important 3D behavior. Reaching a low volume does not establish constructability or compliance. When the solver rejects a case, retain its diagnostic and exclude its response from numerical comparisons.

### Visualize load transfer

The offline [section-cut replay](../AI/demo/shed.js) checks both sides of every panel on the saved examples. Viewer integration is deferred.

**Offline replay.** Select one solved load case and highlight the applied loads, signed axial forces and support reactions. Let the engineer cut across a panel and inspect a free-body diagram of either side. Show units, sign conventions and residual forces and moments. Repeat after a brace change and display the differences. If the edited model is unstable, show the diagnostic and stop the comparison.

Use the [truss equilibrium cases](../engine/tests/validation/domains/trusses/truss_topology.rs) and a hand-calculated section cut as controls. Reverse member endpoints and change the viewing side to test the sign convention. For a redundant frame, distinguish the result of a separately solved load increment from any illustrative tracing of a route through the structure. Defer percentage attribution until the decomposition is defined and tested.

### Explain an unmet brief

Build a tiny finite catalogue of layouts, depths and sections where all choices can be enumerated. Include a feasible brief, a contradictory brief and a feasible brief with an intentionally short search budget. For each rejection, preserve the failed requirement and the case that governs it.

Report **no feasible option in this catalogue** only after checking every allowed choice with all required checks, or obtaining a valid infeasibility certificate for that exact formulation. Report timeouts, unsupported checks and numerical failures as unresolved. For a claimed minimal conflict, first establish that the subset itself is infeasible. Show a feasible witness for each single requirement removed from that subset. Test only engineer-authorized changes as alternatives and rerun the checks. Feed the evidence to the [revision reviewer](../AI/ROADMAP.md#review-design-branches-and-explain-conflicts).

## R2 · Show where one more kilogram helps

The [held-out test](../AI/shed/README.md#does-the-ranking-survive-a-larger-edit) found an edit within 1% of the best one-kilogram improvement in 512 out of 512 cases. A highest-stress rule did so in 80. Downsizing whole groups exposed 55 false predictions of remaining within the roof-centre movement limit. Recompute every proposed edit.

Start with one smooth output, such as vertical displacement at a specified joint under one load case. Hold topology and supports fixed. For each continuous area variable, compare its effect on that output with its contribution to mass. Highlight the most influential members, let the engineer test one edit and show the predicted and recomputed changes together.

Follow the [solver roadmap for prepared static solves and adjoints](../docs/roadmap/SOLVER_ROADMAP.md#high-leverage-solver-tracks-2026-11-22-reprioritization). Reuse a factorization where valid. Include load derivatives when self-weight varies. Test small and near-zero derivatives with both absolute and relative error criteria declared before the run. Report factorization time, back-solves and total time against finite differences.

Expand to joint positions only after the area test passes. Recompute geometry-dependent loads and constraints. Track changes of governing case and section separately. A local derivative cannot certify a deleted bar, a catalogue jump or a change of support.

## R3 and R4 · Experiments engineers can use

| Engineer's question | Experiment | What to measure |
|---|---|---|
| What does another metre of clear space cost? | Move a keep-out boundary and reoptimize each brief. Display the first change in topology. | Mass and cost per increment, binding constraints and any loss of feasibility |
| Can we make this easier to fabricate? | Compare fewer section families, repeated panel geometry and permitted splice locations. | Piece count, waste, distinct details and cost under explicit unit rates |
| Can we use stock already on hand? | Start with a dated inventory of approved grades, sections, lengths, quantities, prices and delivery dates. Assign cuts to individual pieces, including cutting loss and usable remnants. | Compare purchase cost, waste, shortages and late items with a catalogue-only design. Reconcile each piece against its original length and prevent double allocation. |
| Will the preferred option change if the assumptions change? | Vary price and lead time independently of the [structural challenge cases](#challenge-the-winning-design). Recheck substitutions and exclude reclaimed pieces whose properties or condition remain unverified. | Where the ranking reverses, which substitutions still pass and how long the price and stock assumptions remain valid |
| What happens during erection or a retrofit? | Model intermediate stages, temporary restraints and selected removals separately. | First unsupported or failing stage and effects on neighboring members |
| Which calculations must a reviewer repeat after an edit? | Compare a targeted recalculation with a clean full solve after geometry, load and section changes. | Missed dependencies, numerical disagreement and elapsed time. Fall back to full recomputation on uncertainty. |

### Challenge the winning design

**First replay.** The [30 m shed challenge](../AI/shed/CHALLENGE.md) tested 1,983 load and fault combinations and compared redesign with adding bracing. The lower-plane layout that was lightest when intact failed 14 cases. Two alternatives tied on mass with different worst factors. The [combined replay](../AI/shed/RESTRAINTS.md) then tested 390 cases, including 360 with a spring connected to a fixed anchor. Seven add-only cases needed all three changes to cross the threshold. None of the 130 redesign cases crossed it.

**Search evidence.** The [interaction experiment](../AI/shed/INTERACTIONS.md) used 18,000 cases and counted all pair controls against the search budget. A frequency table matched or exceeded the JEPA ensemble in two of three eight-check comparisons. The [larger graph study](../AI/shed/GRAPH_SEARCH.md) then transferred to interior diagonals and new panel counts. Searching two distinct proposals found nonempty interaction ranges in 93 of 96 larger layouts. At one preset load the hit rate was lower. Calibrate a common physical load envelope before comparing actual designs and keep measured load cases separate from proportional scaling of self-weight. The experiment uses a separate numerical cutoff per layout.

**Designer and challenger.** The [expanded shed audit](../AI/shed/DUEL.md) found that the initial 23-case screen missed seven weaknesses on 24 briefs. Six alternatives had the same steel mass. [Moving the longer bays to the ends](../AI/reference/shed-duel.svg) raised one example's worst multiplier from 0.860 to 1.053. The expanded mass-ordered search needed 3,690 checks out of 54,744 possible. Require the winning checks and one decisive counterexample per lighter candidate. Next, test asymmetric layouts and add connection, tie-loss and member interaction checks before broadening the design claim.

**Open solver issue.** The direct spring model includes the force at a free direction in the individual reactions and omits it from the aggregate. Use the [isolated reproducer](../AI/shed/spring_report.py) to test a future correction in the shared solver. Retain the fixed-anchor and dense controls. Before drawing conclusions about practical layouts, calibrate stiffness and loads, test other losses and repeat on independent briefs.

Before optimization, define plausible ranges, correlations and exclusions for load patterns, restraint stiffness and construction stages. Reserve an independent set of scenarios. Evaluate the conventional layout and the selected candidate on the same cases, including all required combinations. Begin with one changed assumption at a time, then search combinations for the largest deterioration in a declared response or margin.

Compare a sweep, random sampling and a targeted search at equal cost. Replay each counterexample in a fresh full model and save the smallest change that reproduces it. Separate a verified violation, an invalid model and a solver failure. Finding no violation in the sampled cases leaves untested conditions open.

### Choose the least expensive adequate model

The [JEPA review and load rotation experiment](JEPA.md) separate the structural revision from the load. For repeated queries on unchanged linear frames, benchmark reuse of basis responses and solver factorizations before training a surrogate. For edits that change the stiffness operator, compare the new graph representation with the [three-proposal study](../AI/SHORTLIST.md).

The [graph transfer study](../AI/TRANSFER.md#results) supplies a baseline for a local query. On larger synthetic plans, predicting the change in horizontal roof movement gave a mean error of 0.332 mm with direct response features and 0.799 mm with JEPA features. Compare both with a reduced solve on the same retained corners and charge for preparation and verification.

Begin with a repeated 3D bay and a specific query, such as displacement at a retained joint. Use the [existing Rust reduction routines](../engine/src/solver/reduction.rs) to compare static condensation with the full model. Retain interfaces, loads and queried degrees of freedom in the first test. Study Craig–Bampton reduction separately for a declared vibration frequency range.

Choose error tolerances before running the test. Hold out load locations and edits. Compare response errors, missed governing members, setup cost, time per query and the number of repeated queries needed to recover setup cost. Force a rebuild or full solve after changes that invalidate the reduction. Do not infer local member forces from agreement at a boundary joint. Require a tested recovery method or use the full model for that request.

### Choose a physical experiment

The [adaptive measurement prototype](../AI/ACTIVE_READINGS.md) uses synthetic fields only. False suggestions under changed loads and stiffness make independent controls essential.

**Later, with a laboratory partner.** Start with a complete historical test series and hide selected channels. Given a budget, choose which sensor location or existing test result to reveal next to distinguish two competing models. Score predictions on untouched observations against a fixed instrument layout and random selection. Include measurement noise, cost and cases where neither model fits.

Advance to proposing a new physical test only if retrospective selection improves predictions at equal cost across independent specimens. The laboratory owns the protocol, constraints and authorization. Keep calibration records separate from [blind benchmark evidence](../AI/ROADMAP.md#independent-evaluation-for-stabileo-bench). For documented failures, reproduce only mechanisms supported by available records and report alternative explanations.

## Evidence and ownership

Each comparison should include the original brief, input revision, edit history, solver build, assumptions, checks, warnings, quantities and timing. Use the [shared experiment record](../AI/ROADMAP.md#shared-experiment-record) so AI methods can compete against the same cases.

Keep paper reproductions isolated under the [research rules](CLAUDE.md). A published experiment needs its own reference, declared tolerances, validation evidence and Stabileo viewer. The production engine owns reusable numerical capabilities through its normal review process. The app never imports research code. Training belongs in [AI/](../AI/README.md).

This plan leaves the [paper queue](DESIGN.md#6-choosing-papers) and catalogue statuses unchanged. When a milestone is demonstrated, link its implementation, reproducible command, comparison and limitations in the table above.
