# Structural optimization research roadmap

**Proposed experiments · 2026-12-18** · [Research programme](DESIGN.md) · [AI experiments](../AI/ROADMAP.md) · [Product direction](../docs/roadmap/AI_ROADMAP.md#structural-ai-research-roadmap)

**Start with a 30 m shed truss.** Give an engineer one span, a roof envelope and a region that must stay clear. Let them compare a familiar truss with the lightest candidate found and a simpler alternative that uses fewer different parts. When the engineer moves the opening, show exactly which members, forces, checks and quantities change.

The question worth answering is **how much material does a simpler, more usable design cost?** A useful result could be a small increase in mass that eliminates an entire section size or several connections. A failed search should explain which constraints ruled candidates out and which have yet to be checked.

## Where we start

The [Fairclough reproduction](optimisation/fairclough-2026/README.md) uses Clarabel.rs for a five-node gridshell with self-weight. Its reference comparison and browser execution are useful precedents. The planar shed needs its own formulation and validation. The [existing brace planner](../AI/README.md#follow-the-planner) explores discrete edits on synthetic buildings. It provides a search baseline, with a different objective.

Two experiments can start in parallel. Neither depends on a trained model or a GPU.

| Experiment | First deliverable | Evidence needed to advance |
|---|---|---|
| **R1 · Generate layouts** | A fixed-node truss optimizer with a conventional reference layout, several alternatives and a replayable Rust analysis for each | Recover a hand-checkable small optimum, reproduce a published case and reconcile every reported quantity after discretization |
| **R2 · Explain sensitivities** | A Rust calculation of how a selected displacement changes with each member area on a fixed, stable model | Match independent finite differences across step sizes and predict the effect of small edits on unseen cases |
| **R3 · Compare practical alternatives** | A tradeoff curve for mass, fabrication effort and usable space, with the governing checks beside each point | Compare against enumeration on small catalogues and a feasible conventional layout under identical assumptions |
| **R4 · Generalize** | Repeat the workflow on a 3D braced bay, then a multi-bay frame with locked architectural zones | Show which methods transfer and publish failures, runtime and memory on each model family |

## R1 · The shed experiment

1. **Freeze the brief.** Publish coordinates, supports, panel points, permitted roof depth and pitch, mandatory load points, keep-out regions, material data, load cases and units. Treat gravity and uplift as separate synthetic cases. Hold the 30 m span fixed for comparisons. Vary span only in separate briefs.
2. **Build the controls.** Size a conventional Pratt or Warren layout under the same brief. Also solve a tiny case with an independently known answer. Record the baseline's violations before reporting any savings.
3. **Choose connections.** On a fixed grid, generate admissible candidate bars. Document when crossing bars share a joint. Minimize total volume with continuous nonnegative member areas, nodal equilibrium for each fixed load case and axial tension and compression stress bounds. Share areas across cases. Use Clarabel.rs for this linear program. See [LayOpt](https://link.springer.com/article/10.1007/s00158-021-03009-8) for the educational workflow.
4. **Make discrete alternatives.** Try grouping sections, limiting short bars and reducing joint count. Keep a length-based complexity penalty distinct from a fixed cost for each active joint. For exact discrete choices, compare enumeration on tiny examples with [mixed-integer layout optimization](https://eprints.whiterose.ac.uk/id/eprint/152827/8/Fairclough-Gilbert2020_Article_LayoutOptimizationOfSimplified.pdf). Track the cost of every simplification and catalogue substitution.
5. **Rebuild and check.** Reassemble the actual candidate with the selected sections, refresh self-weight and other affected loads, and rerun the Rust solver. Check connectivity, mechanisms, equilibrium, displacements and force redistribution. List buckling, lateral restraint, connection, serviceability and applicable design checks individually as passed, failed or unevaluated. Keep invalid and incomplete alternatives out of the feasible comparison.

The continuous optimum applies only to the specified idealization and candidate set. A planar example leaves out important 3D behavior. Reaching a low volume does not establish constructability or compliance. When the solver rejects a case, retain its diagnostic and exclude its response from numerical comparisons.

## R2 · Show where one more kilogram helps

Start with one smooth output, such as vertical displacement at a specified joint under one load case. Hold topology and supports fixed. For each continuous area variable, compare its effect on that output with its contribution to mass. Highlight the most influential members, let the engineer test one edit and show the predicted and recomputed changes together.

Follow the [solver roadmap for prepared static solves and adjoints](../docs/roadmap/SOLVER_ROADMAP.md#high-leverage-solver-tracks-2026-11-22-reprioritization). Reuse a factorization where valid. Include load derivatives when self-weight varies. Test small and near-zero derivatives with both absolute and relative error criteria declared before the run. Report factorization time, back-solves and total time against finite differences.

Expand to joint positions only after the area test passes. Recompute geometry-dependent loads and constraints. Track changes of governing case and section separately. A local derivative cannot certify a deleted bar, a catalogue jump or a change of support.

## R3 and R4 · Experiments engineers can use

| Engineer's question | Experiment | What to measure |
|---|---|---|
| What does another metre of clear space cost? | Move a keep-out boundary and reoptimize each brief. Display the first change in topology. | Mass and cost per increment, binding constraints and any loss of feasibility |
| Can we make this easier to fabricate? | Compare fewer section families, repeated panel geometry, stock lengths and splice locations. | Piece count, waste, distinct details and cost under explicit unit rates |
| Will the preferred option change if the assumptions change? | Replay shortlisted designs under held-out load patterns, support stiffness and price scenarios. | New failures, worst observed margin and where the ranking reverses |
| What happens during erection or a retrofit? | Model intermediate stages, temporary restraints and selected removals separately. | First unsupported or failing stage and effects on neighboring members |
| Which calculations must a reviewer repeat after an edit? | Compare a targeted recalculation with a clean full solve after geometry, load and section changes. | Missed dependencies, numerical disagreement and elapsed time. Fall back to full recomputation on uncertainty. |

## Evidence and ownership

Each comparison should include the original brief, input revision, edit history, solver build, assumptions, checks, warnings, quantities and timing. Use the [shared experiment record](../AI/ROADMAP.md#shared-experiment-record) so AI methods can compete against the same cases.

Keep paper reproductions isolated under the [research rules](CLAUDE.md). A published experiment needs its own reference, declared tolerances, validation evidence and Stabileo viewer. The production engine owns reusable numerical capabilities through its normal review process. The app never imports research code. Training belongs in [AI/](../AI/README.md).

This plan leaves the [paper queue](DESIGN.md#6-choosing-papers) and catalogue statuses unchanged. When a milestone is demonstrated, link its implementation, reproducible command, comparison and limitations in the table above.
