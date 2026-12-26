# Structural AI experiment roadmap

**Experiments and next steps · 2026-12-26** · [Existing experiments](README.md) · [Optimization research](../research/ROADMAP.md) · [Review, Fix and Optimize](../docs/roadmap/AI_ROADMAP.md#structural-ai-research-roadmap)

## Research priorities

Build reusable solvers, datasets, optimizers and evaluation tools. Keep experiments runnable offline. Product integration, pilots and application UI are deferred. P1–P3 set the order of work. A1–A5 below identify experiments that can supply evidence for those decisions.

| Priority | Tool | Evidence required |
|---|---|---|
| P1 · First | [Constraint evaluator and replay](../research/ROADMAP.md#five-alternatives-for-the-30-m-shed) | A common brief, physical sections, explicit load combinations and a record of every passed, failed and unevaluated check. Reproduce a known failure and an independently checked control. |
| P1 | [Rust adjoint sensitivities](../research/ROADMAP.md#r2--show-where-one-more-kilogram-helps) | Validate area and position derivatives with changing self-weight against finite differences. Measure factorization reuse and recompute discrete edits. |
| P1 | [Topology generation](shed/README.md#five-web-families) | Compare five distinct structural alternatives on a common brief. Measure the gap to enumeration on small cases and preserve failures. |
| P2 | [Larger graph world model](#a4--structural-jepa-and-selective-queries) | Hold out geometry, restraint and load families. Compare JEPA, direct supervision, gradients and reduced physics at equal verification budgets. Scale only for a replicated gain in checked quality or elapsed time. |
| P2 | [Nonlinear earthquake surrogate](#a5--spend-expensive-simulations-deliberately) | Split by building and ground motion. Measure peak and residual drift errors, missed exceedances and abstentions on unseen histories. Count the full nonlinear simulations needed to reach the same error. |
| P3 | Offline autonomous design agent | Compose generation, sizing, planning and independent replay on unseen briefs. Require a reproducible edit history, exact constraint preservation and an explicit unresolved outcome. Compare against the best deterministic search at equal cost. |

**P1 transverse stability.** The [paired-truss graph test](arena/BRACING.md) predicted which single losses would create mechanisms. All seven shortest layouts still needed tube changes. Keep separate gates for rank, force, stability and independent replay. Test connection stiffness, realistic lateral restraint, clashing tubes and construction stages before drawing conclusions about practical designs.

**P2 feedback.** A nominated opponent could miss a more serious loss in [self-play](arena/RESULTS.md). Retain the best verified plan and train on rejected siblings. Compare [the compact ranker, a tuned physical rule and graph models](arena/LEARNING.md) at equal wall time as well as equal candidate count. Keep shuffled targets as a control. Require independent improvement over direct response prediction before scaling JEPA.

**P2 multi-step search.** In the [two-edit game](arena/PLANNING.md), the strongest forecast combined signed responses from isolated edits. It selected a best listed pair on the first try in 433 of 438 improvable replication cases. It had already seen all the single-edit responses. The AlphaZero-style tree fell short even when given the forecast. Use [repeated incident checks](arena/BATCH.md) as a stronger solver baseline. Evaluate lookahead on cases where a larger immediate saving makes later improvements harder. Include initial sizing and failed proposals in the budget.

**P2 hybrid world model.** A [residual model and 24-edit search](arena/HYBRID.md) reduced response error slightly without a specific gain from paired latent targets. Keep direct residual prediction and best-first search as controls. Measure verified savings per unit of time and record missed failures, including those close to the acceptance limit.

**P2 changing the load path.** The [roof planner](arena/REWIRE.md) tested up to 2,253 layouts per truss pair. A simple rule matched the learned queue’s first move on 92 of 96 fresh briefs. At 48 queries both saved more steel than the tree at similar search times. Continue with variable panel counts. Compare complete redesigns with direct reversal whenever intermediate feasibility is optional. Retain separate scores for purchased and installed steel.

**P2 planning for openings.** In the [skylight study](arena/OPENINGS.md) the learned backward planner found 11 more routes than nominal backward search on 96 similar roofs, but only two more on roofs with a released restraint. Before scaling up, condition the predictor on the actual restraint graph and train on several support patterns. Hold out a complete support family. Compare first success, best order and total time against both nominal directions and direct redesign.

**P2 procurement.** On [1,000 roofs](arena/FLEET.md), selecting which design to resize with paired future bill embeddings did not reliably outperform direct regression or shuffled targets. Use the recorded bills and actual search counts to test whether a model can choose when to resize both alternatives. Evaluate by extra steel ordered at equal total solver time on unseen structural families. Test load perturbations before optimizing stock.

**P3 spatial planning.** In [251 comparable briefs](arena/LEARNING.md#do-the-gains-survive-spatial-verification), the direct graph model retained 18.85% mean savings after 3D repair and the tuned rule retained 16.54%. Two further briefs had no passing design. Investigate the unresolved cases and plan against purchased steel as well as installed steel. Charge for that repair, for rejected starts and for the incumbent verification. Hold out complete geometries and unseen failure modes. Keep support movement permission explicit. The [local tool interface](arena/README.md#local-tools-for-an-llm) can expose counterexamples and raw checks to an offline planner.

**P1 counterexamples.** The [single-fault study](shed/CHALLENGE.md) found 14 failures for the original layout. Checking the three longest members matched direct and JEPA ranking at 24 of 32 layouts within 1% of the worst factor. The [combined study](shed/RESTRAINTS.md) found seven add-only cases where every change was necessary to cross the cutoff. It exports all eight subsets of the strongest example.

**Ranking evidence.** The [interaction benchmark](shed/INTERACTIONS.md) held out spans and bracing layouts. With eight checks after the single-edit screen, JEPA found 27 of 29 positive cases, the frequency table 25 and direct prediction 23. On 20 fresh geometries the same comparison yielded 32, 33 and 31 of 33. Keep the table in every comparison. There is no reliable JEPA advantage yet.

**Transfer to larger graphs.** The [variable-panel benchmark](shed/GRAPH_SEARCH.md) changed panel counts, spacing, webs and interior diagonals. With two distinct proposals the supervised graph model recovered 85.4% of the widest interaction range on 16-panel layouts. Its fixed-cutoff classifier still missed five of ten positive layouts. The JEPA control with deliberately wrong future targets performed similarly to the paired objective.

**Counterexample-guided design.** The [designer and challenger](shed/DUEL.md) learned from 3,980 queried cases. Across 24 briefs they reached a first checked layout in 572 checks. Testing likely end failures in mass order established the minima in 666 checks, six above the evidence lower bound. The learned pair took 792 checks to establish the same minima. After adding interior losses, six of seven changed selections needed no extra steel. See the [equal-mass layouts](reference/shed-duel.svg). Favor the simple rule for this catalogue.

**Next design experiment.** Search a larger catalogue with asymmetric layouts, variable tube sections and explicit tie and connection constraints. Compare time to the first checked candidate with time to establish a minimum. Reserve new damage families for a separate audit and measure how often candidates change after that audit. Keep the deterministic counterexamples and complete winner records.

**Next ranking experiment.** Keep the supervised graph model as the baseline. Train on the distance from the requested load to the interaction interval and test a policy that chooses its next query from the first result. Hold out entire web families and compare with a reduced physical calculation. Freeze budgets and target loads first. Measure elapsed time and misses, including pair controls. Require a benefit over mismatched future targets before enlarging JEPA.

**P1 search baseline.** On the [3D shed](shed/SPATIAL.md), testing uplift first and stopping in mass order cut the default search from 66 solves to six. Give the same early exit to every planning method. Charge the cost of any extra observations or ranking, and repeat with new briefs before claiming an advantage.

**P1 result.** The [tube benchmark](shed/TUBES.md) changes an assumed buckling length while holding forces and displacements fixed. Ten of fifteen family winners then fail an axial check under uplift. Give every search policy the same restraint information. Compare a deterministic capacity calculation with learned ranking before treating this as a learning problem.

**First target.** Use the [30 m shed](../research/ROADMAP.md#five-alternatives-for-the-30-m-shed) as a shared test for these tools. The initial search measures what changes when crossed diagonals are allowed. The [3D brace study](sizing/README.md) shows why the constraints come first. Only 4 of 384 frames got lighter when the additional wind, roof and reaction limits had zero allowance.

## Longer-term example

An architect raises the required clearance in a shed. The engineer locks the supports and roof line, marks the new clear zone and asks Stabileo to preserve the rest of the design.

1. **Review** highlights the conflicting members and the checks invalidated by the change. It asks whether a seemingly missing diagonal was deliberately removed.
2. **Fix** compares the smallest edit, a change in panel layout and a new truss. Each proposal includes the before/after model, a drawing of the affected members and the assumptions that still need confirmation.
3. **Optimize** compares mass, fabrication effort, cost and carbon for candidates that satisfy the specified checks. The engineer can ask how much the last increment of clearance costs or which price change would reverse the ranking.
4. **Review again** shows what changed since the last accepted revision, which check now governs, what remains unresolved and how to reproduce the comparison. Applying a change requires explicit acceptance.

If the brief cannot be met within the search budget, return the tried alternatives and violations. Suggest a constraint the engineer could reconsider. Never silently relax it or claim a proof of infeasibility from an unsuccessful search.

## Start here

Run `python3 AI/pipeline.py gallery` and open `AI/runs/index.html` for the current offline examples. The studies use synthetic structures. These are the first results against the roadmap.

- **A1.** The [revision comparison](MEMBER_REVIEW.md#compare-revisions-before-guessing-intent) reproduces the shared test on 64 generated frames and a shed. The offline replay shows which of two edits removes a mechanism. A beam release changes the local end moment in all 64 frames. All 64 peak horizontal movements look unchanged at 0.01 mm precision. Removing an approved shed diagonal can still leave a mechanism.
- **A2.** The [active measurement test](ACTIVE_READINGS.md) found a 17.48 percentage point improvement from adaptive site selection over fixed roof readings with the same JEPA prior on irregular frames. Direct supervision was slightly ahead of JEPA. The [confirmation test](ACTIVE_READINGS.md#independent-confirmation-results) reduced one-sided load false alarms with three extra solves but left substantial errors under other load patterns. Test on independent measurements before any field pilot.
- **A2 follow-up.** [Stopping at the first suggestion](ACTIVE_READINGS.md#what-happens-if-we-stop-at-the-first-suggestion) changes the error rate. Calibrating across all four readings reduced matched false alarms from 2.59% to 0.95%. Load and stiffness changes together still produced 14.85%. Keep early stopping opt-in and seek independent evidence of the loads.
- **A3.** The [shed benchmark](shed/README.md) compares three openings and reoptimizes under increased loads. [Adding intermediate sizes](shed/README.md#does-more-clearance-always-cost-steel) reverses which opening is lightest at +5%. Keep the candidate library fixed when comparing search methods. On [held-out briefs](shed/README.md#results-on-held-out-briefs), independent equilibrium and compatibility found all 247 available minima. Three trials got within 1% of the minimum 231 times with direct supervision and 229 with JEPA. Test generalization on redundant structures separately.

- **A3 follow-up.** [Varying brace sizes by height](sizing/README.md) saved 5.83% of brace mass on a fresh set of 384 synthetic frames under three per-load drift and compression limits. The gains nearly vanished under a wider set of wind, roof and support limits. Keep the comparison brief visible and never relax limits automatically.
- **A3 proposals.** [Reserve one slot for a common size pattern](sizing/PROPOSALS.md) and let the model choose two other trials. With the same candidate list and settings, JEPA and direct supervision delivered similar results. [On 96 new frames](sizing/PROPOSALS.md#which-search-would-we-run), the 512-pattern physics search took 104 ms at the median, versus 87 ms for the JEPA shortlist, with 4.85% versus 2.89% mean brace savings. Test a larger catalogue against reduced physics before scaling the ranker.
- **A2 follow-up.** [Correct fifteen forecasts after one measured move](world/UPDATE.md). Track both mean error and large local misses. Compare with simple transfer coefficients before adding more learned state.

The following decisions still need independent evidence.

| Priority | Experiment | First comparison | Decision |
|---|---|---|---|
| **A1 · Review control** | Extend the [member reviewer](MEMBER_REVIEW.md) to distinguish an omission, a disconnected joint, a wrong end release and an intentional exception. | Deterministic diagnostics, geometry rules, supervised graph networks and JEPA on the same held-out families | Pilot only if review time or recall improves at the same alert budget without more false suggestions on clean models. |
| **A2 · Observation selection** | Learn which question or observation best separates competing explanations. | Fixed order, random choice and largest predicted response difference against a learned policy | Prefer the cheapest policy that resolves more cases at matched false-alarm and observation budgets. |
| **A3 · Alongside R1 and R2** | Record solver transitions and benchmark the [existing planner](README.md#follow-the-planner) against the optimizer, adjoint-guided edits and simple physics. | Same constraints, starting design, candidate space and compute budget | Keep learning in the loop only when it improves checked designs or reduces time to comparable quality. |
| **A4 · Transfer tests underway** | Test [the graph ranker](TRANSFER.md) on unfamiliar supports and loads. Compare local queries against Rust model reduction. | Direct regression, supervised message passing, contrastive learning and graph JEPA | Scale pretraining only after demonstrating transfer across tasks and unfamiliar structures. |
| **A5 · After a credible surrogate exists** | Select the next expensive simulation using uncertainty and diversity. | Random and space-filling sampling at the same total simulation cost | Expand to nonlinear histories only if selection reduces cost at matched error, including rare cases. |

**Shared regression test.** Start with an [existing synthetic frame](MEMBER_REVIEW.md#paired-simulations) and repeat on the [shed](../research/ROADMAP.md#r1--the-shed-experiment). Prepare three separate revisions of the same baseline. One renumbers joints, one intentionally opens a bay and one accidentally disconnects a diagonal. Give the reviewer the previous model and the approved change request. It should ignore the renumbering, explain the opening and locate the broken connection. Repeat without the change request and check whether it asks about intent. Run the same test with deterministic rules before training anything.

### A1 and A2 · Diagnose before proposing an edit

An apparent omission can also reflect design intent, changed loads, stiffness uncertainty or instrument bias. Test the model-only reviewer separately from the version with simulated readings. Include simultaneous faults, pristine controls and models that fail before a solve. Keep an explicit unknown outcome.

For each ambiguous case, estimate which available observation would most reduce disagreement among the surviving hypotheses. Charge separately for a solver call, an engineer's answer and a new physical measurement. A simulated load case can identify a useful experiment. Only independent evidence can resolve what actually happened on site.

The [roof study](ROOF_READINGS.md#how-common-are-omissions) illustrates why this matters. In one synthetic setting, reweighting the observed rates to a hypothetical 1% omission rate gives only 41.3% correct suggestions. Track coverage, mistakes and alerts on controls at plausible prevalence levels. Publish where the method should abstain.

## Independent evaluation for Stabileo-Bench

Extend the [planned benchmark and revision comparison](../docs/roadmap/AI_ROADMAP.md#ecosystem-first-track-2026-11-22-reprioritization) alongside A1. Keep three scores separate so a strong synthetic result cannot hide a weak field result.

| Evidence | First test | Decision it supports |
|---|---|---|
| Seeded faults and clean controls | Use known edits, deliberate exceptions and an unchanged model. Include harmless file transformations. | Can we reproduce a defect and catch a regression? Keep the [product targets](../docs/roadmap/PRODUCT_ROADMAP.md#multipliers) of at least 90% of seeded errors flagged, at most one false alarm per clean model and evidence for every finding. |
| Authorized project revisions | Have practicing engineers independently review the same frozen inputs before seeing AI findings. Adjudicate disagreements, retain unresolved cases and compare assisted and unassisted review on matched projects. | Does assistance reduce review time without increasing missed serious issues or nuisance alerts? Measure both per project. |
| Independent numerical and physical evidence | Compare reactions and displacements under matched assumptions with another solver or a hand solution. Separately compare with held-out laboratory measurements and their uncertainty. | Does the implementation agree with an independent calculation? Does the model predict what was measured? Report these answers separately. |

Keep each project and all of its revisions and related cases in a single split. Reserve a blind set from previously unseen project sources. Freeze the tool version, alert budget and scoring rules before opening it. Report misses by severity, alerts on clean models, abstentions and uncertainty by project. Keep private cases local and publish only authorized fixtures or aggregates.

### Historical failures as a blind review exercise

Start with one well-documented case with usable records and a comparable control. Give reviewers only the drawings, assumptions and observations available at the decision date. Withhold later findings, identifying clues and the outcome. Ask what they would investigate and which evidence is missing. Then compare with independently documented findings.

A famous case may already be in a model's training data. Keep recognizable cases in the teaching set. Exclude cases without adequate contemporaneous evidence from scoring. Detecting a warning sign does not establish causation or prove that the event could have been prevented.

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

**New evidence.** In a [matched comparison](SHORTLIST.md#results-on-the-new-frames) on 384 new buildings, JEPA improved the second proposal by 4.08 percentage points over direct prediction. A team of three supervised models had the highest hit rate. Test whether the second model can improve the first pick by training directly on the added value of each choice. Keep the simulation cost, data and number of checks visible.

The [structural world model](world/README.md) implements the geometry and load separation from the [JEPA research review](../research/JEPA.md). Its four-step planner found a layout within 1% of the minimum worst-case drift on 184 of 192 new synthetic frames and 89 of 96 frames with a held-out grid and story combination. Direct prediction tied JEPA on the latter. Keep both controls.

The [column compression benchmark](world/README.md#which-column-gains-the-most-compression) placed the largest increase among the first three picks on 287 of 288 new frames using JEPA and vertical equilibrium. One local prediction missed by 15.55 kN and reversed the direction of change. The [signed force study](world/README.md#does-training-on-signed-forces-help) reduced mean column error from 0.666 to 0.237 kN when evaluated on 576 new frames. The [review replay](world/REVIEW.md) found that with the same budget, reserving one check per frame and allocating the rest by score caught 345 of 400 large errors on repeat, versus 116 under equal allocation. The [one-observation update](world/UPDATE.md) improved average force forecasts within one building. The [section study](sizing/PROPOSALS.md) found that the shortlist rule explained much of the apparent JEPA advantage. Next, test support changes and releases separately. Test unfamiliar geometries and abstention before connecting this to user models. History-dependent damage requires a separate experiment.

**First evidence.** On [fresh synthetic buildings](TRANSFER.md#results), ranking with a JEPA objective beat ranking with direct motion prediction by 14.19 points when extrapolating to four stacks. Spending the same simulation budget on four-stack examples did better than both. Direct supervision also gave smaller errors for local roof motion. Use a task-specific ranker when the action set is known.

**Search at larger scale.** In a [924-layout test](TRANSFER.md#can-a-motion-rule-complement-the-learned-ranking), giving one proposal each to two models and the motion rule reached 69.53% versus 63.28% for the stronger model alone. Repeat with two supervised models at the same compute budget. Measure whether a larger shortlist reduces large misses enough to justify the additional solves.

**Next comparison.** Hold out an entire support condition and a spatial load pattern. Match the information available to the direct and JEPA targets, including motion along each stack. Require the same number of verified layouts and report time, missed governing locations and the worst excess drift. Include a task-specific model, initial motion and an exhaustive Rust sweep. Use the outcome to decide whether to scale pretraining.

Borrow the separation of geometry and physical response from [AeroJEPA](https://arxiv.org/abs/2605.05586). Test whether this transfers from aerodynamics to structures.

- **Encode the structure once.** Represent joints, elements, connectivity, properties and restraints as a graph. Cache its representation for an unchanged revision. Invalidate it when any encoded input changes.
- **Predict the response.** Condition on the load case and a proposed action. During training, a target encoder sees the Rust solution. At inference, predict that representation from the available inputs.
- **Ask a local or global question.** Predict story drift or maximum displacement directly. Decode force or displacement only at selected members or joints when the engineer requests detail. Label estimates and replace them with solver results when available.
- **Test the economics.** Time one query, a hundred queries and the full field. Include encoding, cache invalidation and data movement. Compare against a prepared Rust solve and direct predictors. Check errors at critical locations and near constraint boundaries, including missed governing members.

Evaluate frozen embeddings, fine-tuning and training from scratch on defect localization, member response and candidate ranking. Include changed grids, supports and load patterns. If a simpler model matches accuracy, cost and transfer, keep it.

## A5 · Spend expensive simulations deliberately

The [sampling comparison](shed/README.md#fresh-sampling-results) trained on 96 of 384 briefs. On 973 eligible fresh cases, coverage raised JEPA’s within-1% rate from 87.87% to 89.48%. Direct supervision reached 90.44% with the same coverage. Model disagreement was inconsistent in the exploratory replay. Test coverage against learned acquisition on a redundant frame family before spending more compute on a learned sampler.

For each new family, begin with an already solved pool and hide the answers. Let each policy acquire labels with the same budget. Reserve a separate blind test set. Track error versus total cost, uncertainty calibration, missed extreme responses and solver failures. Then try a small prospective batch. Keep mandatory load cases and verification checks independent of the training policy.

The [PhysicsNeMo active learning example](https://docs.nvidia.com/physicsnemo/latest/physicsnemo/examples/cfd/external_aerodynamics/active_learning_aero/README.html) is a reference for choosing training samples. Active diagnosis in A2 instead chooses evidence for one specific model.

## Review design branches and explain conflicts

Build on Visual Revision Diff. Keep the baseline, each proposed branch, its author’s intent and the exact solver inputs. Test two edits that each pass alone. One engineer changes the bracing and another changes a support. Combine the edits on a copy, regenerate affected loads and run the full checks. Highlight any violation that appears only in the combination, even when the edits touch different entities.

- **First test** — include renumbered IDs, a deleted member referenced by a load, conflicting edits to one support and a pair of independent changes. Compare every combined result with a fresh solve. Require explicit resolution of ambiguous mappings and engineer approval before merging.
- **Explain an unmet brief** — test the shed's clearance, depth and available sections against the [bounded feasibility experiment](../research/ROADMAP.md#explain-an-unmet-brief). Show the conflicting requirements, evidence and separately checked alternatives. Keep mandatory limits locked. If the search simply ran out of time, say so.

## Ideas to pursue when the prerequisites hold

| Product idea | Smallest useful experiment | What would earn further investment |
|---|---|---|
| **Explain load transfer** | Let the engineer select a load case and ask which forces changed after an edit. Cite the [checked force view](../research/ROADMAP.md#visualize-load-transfer) and affected IDs. | Every number and sign traces back to the selected solve. Suppress explanations when the result is stale or invalid. |
| **Search prior structures** | Once an authorized archive exists, retrieve comparable spans, support conditions and load cases with filters first. Compare graph embeddings on the same queries. | Blind reviewers find more relevant precedents in the first five results or find them faster. Enforce project access before retrieval, exclude near-duplicate revisions and show differences that limit reuse. |
| **Structural regression tests** | Save an engineer's constraints with a revision. On the next import, replay them and highlight a changed support, missing load or newly governing member. | Detect seeded regressions across reordered IDs and remeshing, with a clean full solve as the oracle. |
| **Explain the price of a constraint** | Sweep clearance and allowable depth. Show the first layout change and where another unit of clearance becomes expensive. | Reproduce each point and its governing constraint. Distinguish local sensitivity from actual discrete changes. |
| **Find the smallest useful fix** | Compare a single section change with moving a brace or changing the layout. Respect frozen regions and count disruption to detailing. | Return a smaller checked change than the baseline, with no new failures in the declared scope. |
| **Challenge the winning design** | Once the deterministic search works, compare learned selection with the [independent challenge set](../research/ROADMAP.md#challenge-the-winning-design) under the same solve budget. | Find more reproducible counterexamples than a parameter sweep or random sampling on unseen designs. Retain the simpler search if it ties. |
| **Learn from revisions** | On authorized projects, compare a revision with its predecessor and ask the engineer which changes were intentional. | Reduce repeated nuisance alerts on later revisions without hiding newly introduced faults. Keep feedback project-local by default. |
| **Monitoring and digital twins** | Replay historical readings alongside inspection outcomes, including sensor drift and changes in temperature or load. | Measure missed events, false alerts per monitoring period and time to investigation before considering a field pilot. |

Use the [model reduction study](../research/ROADMAP.md#choose-the-least-expensive-adequate-model) as a baseline for A4 and the [laboratory study](../research/ROADMAP.md#choose-a-physical-experiment) as a later extension of A2. Neither needs a neural model to justify the first experiment.

## When to add infrastructure

Keep the first comparison on local CPU and Rust/WASM where supported. Evaluate optional tools only against a measured bottleneck.

| Bottleneck | Candidate to evaluate | Comparison |
|---|---|---|
| Large layout optimization problems | [cuOpt](https://docs.nvidia.com/cuopt/user-guide/latest/introduction.html) | Compare equivalent formulations, objective gaps, residuals and total time with a CPU solver that supports the same problem class. |
| Gradient experiments | [Warp](https://nvidia.github.io/warp/v1.20/user_guide/faq.html) | Compare derivatives and end-to-end time against Rust adjoints and finite differences on the same model. |
| Large sparse systems | [cuDSS](https://docs.nvidia.com/cuda/cudss/latest/advanced_features.html) | Profile assembly, transfer, factorization, repeated solves, peak memory and numerical agreement against the native solver. |

Review licensing, deployment and data handling before adopting a backend. Keep training and optional accelerators outside the browser application. Update each experiment row with the command, comparison, limitations and decision when evidence changes.
