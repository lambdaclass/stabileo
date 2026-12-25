# What recent JEPA research changes for Stabileo

**Variable sections.** The [three-check size experiment](../AI/sizing/PROPOSALS.md) tested a new action-conditioned latent objective on two-zone X braces. On 256 withheld frames the JEPA policy saved 5.78% of brace mass under three synthetic loads, against 4.88% for the separately tuned direct model. With the same pattern list and one common first trial, direct prediction reached 5.75%. The [wind and reaction study](../AI/sizing/README.md) shows why a three-load result cannot support claims about unchanged structural performance. Prioritize the search setup, explicit limits and Rust verification.

**Decision.** For the tested small catalogue, use [reduced physics](../AI/sizing/PROPOSALS.md#which-search-would-we-run) and verify the retained design. The full search took a median of 216 ms over 96 fresh frames and saved 6.97% of brace mass on average under the three-load study limits. Keep the three-trial policy as a comparator for larger catalogues. Test a shared solver interface, new geometry families and independent stability checks before considering product use.

**Learning from a check.** The [one-observation experiment](../AI/world/UPDATE.md) reduced mean absolute column error on 733 of 768 fresh frames. Transferring a fraction of the observed error based on common bays reduced the count of large misses more than the learned update when the highest warning was checked first.

**Local follow-up.** The [structural world model](../AI/world/README.md) now predicts five signed response fields from an unsolved frame and a brace selection. It tests the geometry and load separation proposed below. JEPA and direct supervision each reached 88 hits on 96 held-out grid and story combinations when scoring every layout. A [follow-up on force redistribution](../AI/world/README.md#which-column-gains-the-most-compression) tests both frozen models against Rust after a single brace move. Even exact horizontal motion left errors in the reduced vertical calculation. A [signed force correction](../AI/world/README.md#does-training-on-signed-forces-help) reduced wrong directions from 263 to 5 among 10,144 column changes of at least 5 kN. The comparison used a fixed JEPA backbone throughout.

The [review queue experiment](../AI/world/REVIEW.md) found strong clustering by frame. Disagreement helped prioritize a batch of projects, but fixed budgets within one project left many large errors unseen. The [subsequent update experiment](../AI/world/UPDATE.md) tests that within-frame case. The next [shed comparison](ROADMAP.md#five-alternatives-for-the-30-m-shed) should give JEPA and direct prediction identical candidate sets and count every Rust check.

Research review, 22 December 2026. The linked papers are preprints. Results from other physical systems motivate experiments here. The local evidence comes from generated 3D frames and Stabileo’s Rust linear solver.

**Recommendation.** Separate the parts of the building that stay fixed from the loads and edits that change. Test whether the same graph representation supports multiple queries before growing the model. For repeated combinations of an unchanged linear system, compare against reuse of Rust solutions first. For new edits, judge the model by the proposals it sends to the solver.

## What can we reuse when a load changes?

The current [feature builder](../AI/bracing/transfer_features.py) orients the plan using the original roof motion. The [encoder](../AI/bracing/transfer_model.py) also reads signed movement. The result is load-dependent even with identical nodes and members. Caching these features by building ID alone risks reusing the wrong response.

We tested the engineering consequence on **64 fresh frames** (IDs 199128–199191, alternating 2×3 and 3×2 plans, seed 73 for inference). Rotate each nodal horizontal force by 30° or 135°, keeping gravity and the structure fixed. Each frame offers four stacks out of eight. Rust solved all 70 alternatives and the original frame for each of five load cases. The [22,720 analyses](../AI/reference/transfer-loads.json) provide both a reference and a check of what can be reused.

| Load rotation | JEPA with old picks | JEPA refreshed | JEPA with combined responses | Four-stack model refreshed |
|---|---:|---:|---:|---:|
| 30° | 19/64 | 49/64 | 49/64 | 61/64 |
| 135° | 10/64 | 47/64 | 47/64 | 60/64 |

Hits mean the best of three is within 1% of the minimum peak drift for the new load. The four-stack model trained on the requested stack count. The other models only trained on singles and triples. This experiment used existing models. We did not train D-JEPA.

For a fixed linear stiffness operator, let G, A and B denote displacement vectors from gravity alone, gravity plus the original lateral force, and gravity plus the lateral force rotated by 90°. For this family of loads the combined displacement is

```text
u(θ) = G + cos(θ) (A − G) + sin(θ) (B − G)
```

Combine signed translations, then recompute drift and the shortlist. Across both test angles and all layouts, the largest absolute translation discrepancy from a fresh solve was below 2.4 × 10⁻¹⁵ m. All three rankers reproduced the order of their three fresh picks in all 128 frame-angle pairs. These are numerical agreement checks. The three basis solves have a cost, and a single new solve can be cheaper for one query.

The only basis needed for the ranker is the one for the unedited frame. The test also built a separate basis for each edited layout to verify the identity. Never apply the original basis to a changed stiffness matrix. Check the model revision, sections, material, supports, load span and analysis assumptions. Keep diagnostics with their original solves. Combining displacements cannot generate a new stability warning or rule one out. All dataset solves flagged unbounded second-order effects. This result gives no evidence for nonlinear response, physical wind pressure distributions or code checks.

## Which papers are worth implementing?

### 1. Encode one structural revision and ask several questions

[D-JEPA, Table 5](https://arxiv.org/pdf/2609.33110#page=9) froze a geometry encoder pretrained on automotive hood aerodynamics and trained a displacement decoder. It trained 0.56 million parameters versus 2.30 million from scratch. The reported displacement R² was 0.332 versus 0.040 at ten epochs and 0.939 versus 0.931 at 300. The case for fast adaptation is stronger than the case for a large final accuracy gain. This was one transfer setting on automotive hoods.

[AeroJEPA](https://arxiv.org/abs/2605.05586) separates geometry and physical state and decodes fields on demand. Its authors report a tradeoff in full-field accuracy. For Stabileo a useful query is what happens to a selected beam end, story or roof corner under a changed load.

**Experiment.** Use a load-independent coordinate convention and a graph of nodes, members, restraints and section properties. Compute its representation once per unchanged structural revision. Provide loads to a separate response predictor. Compare drift ranking, local corner displacement and the identity of the governing story using the same frozen graph. Rebuild after edits that change the operator. Check whether simple readouts recover span, story height, member sections and the weakened column. Otherwise very different designs may have nearly identical representations.

**Decision.** Compare direct local regression, the current load-dependent model, the split model with and without a JEPA objective, and the best available Rust reuse path. Time preparation, 1, 10 and 100 queries, invalidation and final verification. Include new structures and load patterns outside the span of cached loads. Caching learned features earns its place only where it improves a measured task at comparable total cost.

### 2. Train for the proposals the solver actually checks

[Post-training World Models for Control](https://arxiv.org/abs/2612.29520) uses downstream performance to refine a learned model under limited planning budgets. [CALI](https://arxiv.org/abs/2612.07779) evaluates candidate order against a simulator and demonstrates that recovering the state can coexist with poor decisions. [Planning from Imitation](https://arxiv.org/abs/2612.22322) reports overly optimistic predictions for plans selected by the model itself. These are control experiments.

**Stabileo test.** Keep the graph encoder frozen. For a training-only bank of solved edits, score a proposed second pick by the reduction in excess drift after the first pick. Train a small reranker to improve the best verified result among three distinct proposals. Include candidates the current planner prefers and cases where those candidates fail. Hide edited results until the entire shortlist is fixed at inference. Use the existing [three-model baseline](../AI/SHORTLIST.md#results-on-the-new-frames), direct and JEPA alternatives, and a diversity rule. Evaluate on fresh parent frames and count the entire training simulation budget. Report mean and worst excess as well as hit rate. This adapts the planning idea to solved structural edits.

### 3. Use extra Rust information only while training

[JEPA-x](https://arxiv.org/abs/2608.24044) uses a shared transition predictor across observations and privileged physical state. [PhyLatent](https://arxiv.org/abs/2608.05720) explicitly separates outcomes of alternative actions while preserving invariance to irrelevant changes. Both evaluate simulated control. [HP-JEPA](https://arxiv.org/abs/2608.00491) studies graph partitions at multiple resolutions on general graph tasks.

Start with an information-matched control. Our JEPA teacher can use stack motion while the direct auxiliary target currently uses corner motion. Give both all available displacements before adding other fields. Then test training-only targets for member forces, reactions and story response, grouped at member, story and frame levels. Require identical results after joint renumbering. Check that moving a support or releasing a beam end is still detectable when roof movement barely changes. The [revision examples](../AI/MEMBER_REVIEW.md) make this a useful test for review as well as design search.

### 4. Test energy supervision where the assumptions hold

[PI-JEPA](https://arxiv.org/abs/2604.01349) studies residual-based pretraining in reservoir flow. Its operator split is problem-specific. [Discrete energy for finite-element surrogates](https://arxiv.org/abs/2608.05437) gives a closer starting point. For a constrained linear elastic system with positive definite stiffness, the discrete potential gap equals half the squared error in the stiffness norm. The note also gives a counterexample to carrying a latent separation argument across geometries.

Try this only with a displacement decoder for all necessary free degrees of freedom and a consistent Rust stiffness and load evaluation. A four-corner readout is insufficient. Count assembly and matrix products. Compare with direct supervision and a conventional solve. Exclude mechanisms and test predictions for rare local failures independently.

### Lower priority

[Semigroup-JEPA](https://arxiv.org/abs/2609.10464) backpropagates through several predicted steps. It is relevant when later actions depend on intermediate states, as in sequential repairs. For independent brace placements in a fixed linear model, require identical final predictions under different orderings of the same set of edits first. [LeJEPA](https://arxiv.org/abs/2511.08544) offers a simpler regularizer to compare with the moving-average teacher. A [December counterexample](https://arxiv.org/abs/2612.26987) shows why a nonconstant, well-regularized representation alone cannot guarantee retention of a particular downstream signal. Keep the solver-based ranking and local failure tests in every comparison.
