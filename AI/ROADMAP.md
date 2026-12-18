# Structural AI experiment roadmap

**Proposed work · 2026-12-18** · [Existing experiments](README.md) · [Optimization research](../research/ROADMAP.md) · [Review, Fix and Optimize](../docs/roadmap/AI_ROADMAP.md#structural-ai-research-roadmap)

**The goal is to help an engineer make and defend a decision.** Start with a read-only reviewer. In parallel, use the [30 m shed and Rust sensitivity experiments](../research/ROADMAP.md) to build a benchmark for design search. Preserve a useful workflow even if a physics rule wins every comparison.

## The experience to aim for

An architect raises the required clearance in a shed. The engineer locks the supports and roof line, marks the new clear zone and asks Stabileo to preserve the rest of the design.

1. **Review** highlights the conflicting members and the checks invalidated by the change. It asks whether a seemingly missing diagonal was deliberately removed.
2. **Fix** compares the smallest edit, a change in panel layout and a new truss. Each proposal includes the before/after model, a drawing of the affected members and the assumptions that still need confirmation.
3. **Optimize** compares mass, fabrication effort, cost and carbon for candidates that satisfy the specified checks. The engineer can ask how much the last increment of clearance costs or which price change would reverse the ranking.
4. **Review again** shows what changed since the last accepted revision, which check now governs, what remains unresolved and how to reproduce the comparison. Applying a change requires explicit acceptance.

If the brief cannot be met within the search budget, return the tried alternatives and violations. Suggest a constraint the engineer could reconsider. Never silently relax it or claim a proof of infeasibility from an unsuccessful search.

## Start here

Run `python3 AI/pipeline.py gallery` and open `AI/runs/index.html` for the current offline examples. The studies use synthetic frames. The experiments below are proposals.

| Priority | Experiment | First comparison | Decision |
|---|---|---|---|
| **A1 · Now** | Extend the [member reviewer](MEMBER_REVIEW.md) to distinguish an omission, a disconnected joint, a wrong end release and an intentional exception. | Deterministic diagnostics, geometry rules, supervised graph networks and JEPA on the same held-out families | Pilot only if review time or recall improves at the same alert budget without more false suggestions on clean models. |
| **A2 · Now** | Learn which question or observation best separates competing explanations. | Fixed order, random choice and largest predicted response difference against a learned policy | Prefer the cheapest policy that resolves more cases at matched false-alarm and observation budgets. |
| **A3 · Alongside R1 and R2** | Record solver transitions and benchmark the [existing planner](README.md#follow-the-planner) against the optimizer, adjoint-guided edits and simple physics. | Same constraints, starting design, candidate space and compute budget | Keep learning in the loop only when it improves checked designs or reduces time to comparable quality. |
| **A4 · After reusable data exists** | Train an action-conditioned graph model that predicts structural response and answers local queries. | Direct regression, supervised message passing, contrastive learning and graph JEPA | Scale pretraining only after demonstrating transfer across tasks and unfamiliar structures. |
| **A5 · After a credible surrogate exists** | Select the next expensive simulation using uncertainty and diversity. | Random and space-filling sampling at the same total simulation cost | Expand to nonlinear histories only if selection reduces cost at matched error, including rare cases. |

### A1 and A2 · Diagnose before proposing an edit

An apparent omission can also reflect design intent, changed loads, stiffness uncertainty or instrument bias. Test the model-only reviewer separately from the version with simulated readings. Include simultaneous faults, pristine controls and models that fail before a solve. Keep an explicit unknown outcome.

For each ambiguous case, estimate which available observation would most reduce disagreement among the surviving hypotheses. Charge separately for a solver call, an engineer's answer and a new physical measurement. A simulated load case can identify a useful experiment. Only independent evidence can resolve what actually happened on site.

The [roof study](ROOF_READINGS.md#how-common-are-omissions) illustrates why this matters. In one synthetic setting, reweighting the observed rates to a hypothetical 1% omission rate gives only 41.3% correct suggestions. Track coverage, mistakes and alerts on controls at plausible prevalence levels. Publish where the method should abstain.

## Shared experiment record

Use one versioned record per proposed change or observation. Start with a small hand-inspectable example and an automated replay test. Keep the Rust solver and the research optimizer independently runnable.

| Part | Preserve |
|---|---|
| Brief | Family and case IDs, units, geometry, materials, sections, supports, loads, combinations, objectives, protected regions, allowed edits and constraints |
| Before | Immutable input revision, solver build, settings, available responses, diagnostics and measurement provenance |
| Action | Stable entity IDs, proposed parameter or topology change, inverse edit, source method and budget used |
| After | Rebuilt model, regenerated affected loads, solver status, governing cases, member forces, displacements, applicable checks, warnings, quantities and elapsed time |
| Evaluation only | Planted fault, hidden readings, counterfactual results, exhaustive best when known and reasons for rejecting alternatives |

Split by parent building and structural family **before** generating variants. Keep all revisions, perturbations and candidate edits together. Retain unsuccessful runs with their diagnostics. Never use unavailable future responses as ranking features. Record uncertainty and unsupported checks separately from numerical failures. Use synthetic or explicitly authorized data.

## A3 · Measure the value of a better decision

For each shed brief, compare the reference truss, deterministic optimization and learned search. Count the initial solve, every trial and final rechecks. Report elapsed time as well as solver calls, training cost separately, and the first feasible result as well as the best final result. On small catalogues, enumerate feasible options to measure the gap to the optimum.

The [existing six-check search](README.md#compare-corner-motion) reached within 1% of minimum drift on 776 of 800 frames with JEPA and 778 without it. The [local matching benchmark](ROOF_READINGS.md#does-shortlisting-save-time) ran about 4.3 times faster with a shortlist but missed three additional correct matches. Neither experiment establishes material savings. Publish the strongest competing method beside every result.

## A4 · Structural JEPA and selective queries

Borrow the separation of geometry and physical response from [AeroJEPA](https://arxiv.org/abs/2605.05586). Test whether this transfers from aerodynamics to structures.

- **Encode the structure once.** Represent joints, elements, connectivity, properties and restraints as a graph. Cache its representation for an unchanged revision. Invalidate it when any encoded input changes.
- **Predict the response.** Condition on the load case and a proposed action. During training, a target encoder sees the Rust solution. At inference, predict that representation from the available inputs.
- **Ask a local or global question.** Predict story drift or maximum displacement directly. Decode force or displacement only at selected members or joints when the engineer requests detail. Label estimates and replace them with solver results when available.
- **Test the economics.** Time one query, a hundred queries and the full field. Include encoding, cache invalidation and data movement. Compare against a prepared Rust solve and direct predictors. Check errors at critical locations and near constraint boundaries, including missed governing members.

Evaluate frozen embeddings, fine-tuning and training from scratch on defect localization, member response and candidate ranking. Include changed grids, supports and load patterns. If a simpler model matches accuracy, cost and transfer, keep it.

## A5 · Spend expensive simulations deliberately

Begin with an already solved pool and hide the answers. Let each policy acquire labels with the same budget. Reserve a separate blind test set. Track error versus total cost, uncertainty calibration, missed extreme responses and solver failures. Then try a small prospective batch. Keep mandatory load cases and verification checks independent of the training policy.

The [PhysicsNeMo active learning example](https://docs.nvidia.com/physicsnemo/latest/physicsnemo/examples/cfd/external_aerodynamics/active_learning_aero/README.html) is a reference for choosing training samples. Active diagnosis in A2 instead chooses evidence for one specific model.

## Ideas to pursue when the prerequisites hold

| Product idea | Smallest useful experiment | What would earn further investment |
|---|---|---|
| **Structural regression tests** | Save an engineer's constraints with a revision. On the next import, replay them and highlight a changed support, missing load or newly governing member. | Detect seeded regressions across reordered IDs and remeshing, with a clean full solve as the oracle. |
| **Explain the price of a constraint** | Sweep clearance and allowable depth. Show the first layout change and where another unit of clearance becomes expensive. | Reproduce each point and its governing constraint. Distinguish local sensitivity from actual discrete changes. |
| **Find the smallest useful fix** | Compare a single section change with moving a brace or changing the layout. Respect frozen regions and count disruption to detailing. | Return a smaller checked change than the baseline, with no new failures in the declared scope. |
| **Challenge the winning design** | Search for plausible load, restraint or construction-stage changes that reverse the ranking. | Find independently reproducible failures missed by a nominal-only search. Keep the required engineering checks intact. |
| **Learn from revisions** | On authorized projects, compare a revision with its predecessor and ask the engineer which changes were intentional. | Reduce repeated nuisance alerts on later revisions without hiding newly introduced faults. Keep feedback project-local by default. |
| **Monitoring and digital twins** | Replay historical readings alongside inspection outcomes, including sensor drift and changes in temperature or load. | Measure missed events, false alerts per monitoring period and time to investigation before considering a field pilot. |

## When to add infrastructure

Keep the first comparison on local CPU and Rust/WASM where supported. Evaluate optional tools only against a measured bottleneck.

| Bottleneck | Candidate to evaluate | Comparison |
|---|---|---|
| Large layout optimization problems | [cuOpt](https://docs.nvidia.com/cuopt/user-guide/latest/introduction.html) | Compare equivalent formulations, objective gaps, residuals and total time with a CPU solver that supports the same problem class. |
| Gradient experiments | [Warp](https://nvidia.github.io/warp/v1.20/user_guide/faq.html) | Compare derivatives and end-to-end time against Rust adjoints and finite differences on the same model. |
| Large sparse systems | [cuDSS](https://docs.nvidia.com/cuda/cudss/latest/advanced_features.html) | Profile assembly, transfer, factorization, repeated solves, peak memory and numerical agreement against the native solver. |

Review licensing, deployment and data handling before adopting a backend. Keep training and optional accelerators outside the browser application. Update each experiment row with the command, comparison, limitations and decision when evidence changes.
