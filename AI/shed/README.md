# The 30 m shed

This offline experiment asks how much extra steel a single area size costs and how that premium changes as a central opening rises. Every comparison uses the same two synthetic load patterns and a linear planar model. **Passing the two numerical filters has no design or safety meaning.** The original areas have no associated section shape. The [tube follow-up](TUBES.md) introduces explicit geometry and selected axial member checks.

## Try the saved results

Run `python3 AI/pipeline.py gallery` and open `AI/runs/shed.html`. Change the lift and required roof loads, compare the four sizing rules and move the panel cut. The diagram, forces and one-kilogram edits use the largest required percentage. Select **Isolate one side** and try both sides of the same cut. The crossing forces reverse and both free bodies balance. The final slider tests a mass cap with a one-size rule. A missing solution is conclusive only for this finite catalogue and these numerical filters.

| Lift | Passing designs | Conventional | Any layout | Up to two sizes | One size |
| --- | ---: | ---: | ---: | ---: | ---: |
| 0 m | 1,561 | 1,779 kg | 1,616 kg | 1,779 kg | 1,828 kg |
| 0.75 m | 1,142 | 2,334 kg | 2,102 kg | 2,102 kg | 2,591 kg |
| 1.5 m | 367 | 3,200 kg | 2,541 kg | 2,541 kg | 3,670 kg |

At zero lift a cap of 1,700 kg conflicts with the one-size requirement. Dropping either rule gives a concrete witness in the table. A 1,500 kg cap rules out every layout by itself. The demo never relaxes a requirement on its own.

The lightest layouts are 2, 1 and 5 in increasing lift order. All three fail at least one filter when the external roof loads in each case increase by 5%. The conventional option at 0.75 m still passes at 10% more load. The challenge table keeps the chosen design fixed. The selector at the top instead changes the requirements and repeats the search.

## Five web families

Run `OPENBLAS_NUM_THREADS=1 AI/.venv/bin/python AI/pipeline.py shed-families` with NumPy and Cargo. The command checks the [reference results](../reference/shed-families.json) and writes `AI/runs/shed/families.json`. For a different brief use `AI/.venv/bin/python AI/shed/families.py --solver target/release/examples/solve_json --lift 0.75` with a built solver. The same span, depth, lift, gravity and uplift ranges as the [brief tool](#try-a-different-brief) apply.

[The search](families.py) gives each mirrored panel pair three options. Read from eave to ridge. D slopes down, U slopes up and X includes both diagonals without a joint where they cross. The outer zone covers the first two pairs, the inner zone the remaining three. This partitions all 243 webs into five disjoint families before scoring. Each web has the same 216 area triples. Both diagonals can carry compression in this idealization.

| Where X panels occur | Passing / tested | Lightest web | Members | Mass (kg) |
|---|---:|---|---:|---:|
| None | 1,561 / 6,912 | DUDDD | 41 | 1,616.35 |
| Outer zone only | 2,267 / 8,640 | XDUDD | 43 | 1,526.84 |
| Inner zone only | 3,584 / 16,416 | DDXDD | 43 | 1,695.20 |
| Both zones, partial coverage | 5,203 / 20,304 | XDXDD | 45 | 1,605.09 |
| Every panel | 64 / 216 | XXXXX | 51 | 1,855.27 |

For the 30 m flat-bottom reference, the outer winner adds two members and changes the diagonal pattern. Its bottom chord drops from 2,200 to 1,500 mm² with the same top chord and web areas. The truss is 89.51 kg lighter. Fully crossing the truss adds mass. At 1.5 m lift the mixed web wins at 2,437.99 kg. These are minima within five planar bracing families on one fixed grid. A family with no matches returns an empty result.

Crossed webs introduce redundancy. The search solves elastic stiffness equations with updated self-weight for each candidate. The tests compare every original single-diagonal case with independent equilibrium and compatibility. Each winner is rebuilt for gravity and uplift using Rust. Every member force and vertical displacement must agree within 10⁻⁷ kN and 10⁻⁹ m respectively. The search stops on unresolved filter boundaries or unexpected diagnostics.

All ten reference replays flag unbounded second-order effects. The screen omits stability, connection detailing at crossings, lateral restraints, support capacity and code compliance. The [tube experiment](TUBES.md) adds physical sections, a record of axial checks and a test of bottom chord restraints. See the [remaining checks](../../research/ROADMAP.md#five-alternatives-for-the-30-m-shed) before testing search policies.

## Does more clearance always cost steel?

Choose **Original and +5%**, then compare **Any layout** for a flat bottom chord and a 0.75 m lift. With the six original areas, the raised version weighs **42.5 kg less**. Expand **Would more area sizes change the result?** to see why this conclusion depends on the catalogue.

| Required roof loads | Flat | Lift 0.75 m | Lift 1.50 m |
| --- | ---: | ---: | ---: |
| Original | 1,616.35 kg | 2,102.12 kg | 2,540.77 kg |
| Original and +5% | 2,149.21 kg | 2,106.68 kg | 2,867.17 kg |
| Original, +5% and +10% | 2,149.21 kg | 2,106.68 kg | 2,871.52 kg |

Check both load patterns at **every** selected percentage, with the same self-weight for each design. The three percentages are illustrative scenarios. They do not cover arbitrary loading or establish a safety margin. The additional six catalogues are demonstration cases outside all learning and evaluation splits.

At +5%, all 2,740 lighter flat alternatives exceed 160 MPa in a required case. The winning flat and 0.75 m designs both use 2,200, 2,200 and 1,500 mm². The raised version has less total mass at these same areas. In the raised design, changing from layout 1 to layout 5 adds 4.56 kg and reduces peak vertical movement at +5% from 45.51 to 42.84 mm. The exclusion counts under each card check stress first, then movement for designs that meet the stress limit.

To isolate the effect of size choices, insert the midpoint of each adjacent pair of areas, then repeat once. Keep the geometry, layouts, material, load patterns and limits fixed.

| Sizes per group | Designs per opening | Flat with +5% required | Lift 0.75 m with +5% required | Change for lift |
| ---: | ---: | ---: | ---: | ---: |
| 6 | 6,912 | 2,149.21 kg | 2,106.68 kg | −42.5 kg |
| 11 | 42,592 | 1,724.01 kg | 1,929.07 kg | +205.1 kg |
| 21 | 296,352 | 1,630.38 kg | 1,899.34 kg | +269.0 kg |

Adding intermediate areas reverses the comparison. A design tool should show the available sizes next to a claim about material savings. These synthetic areas have no associated section geometry, price or stock availability.

[Reproduce the finer grids](refinement.py) with NumPy and the Rust solver example. The independent calculation below screens each grid. The six-size result must reproduce the original Rust counts and winners. Each selected design is rebuilt using an elastic stiffness matrix and checked member by member against Rust for all required cases. The [saved comparison](../reference/shed-refinement.json) contains all 27 minima.

```sh
cargo build --locked --release -p dedaliano-engine --example solve_json
OPENBLAS_NUM_THREADS=1 AI/.venv/bin/python AI/shed/refinement.py --solver target/release/examples/solve_json
```

## Try a different brief

With NumPy and the Rust toolchain installed, run one of the following from the repository root. Each run replaces `AI/runs/shed/brief.zip` after a successful comparison.

```sh
AI/.venv/bin/python AI/shed/brief.py --span 33.4 --depth 4.2 --lift 0.9 --max-sizes 2
AI/.venv/bin/python AI/shed/brief.py --max-kg 1700 --max-sizes 1
AI/.venv/bin/python AI/shed/brief.py --lift 0.75 --roof-percent 110 --max-kg 2110
```

The first command changes the envelope. The second reproduces the conflict above. The third exports both load cases at 100%, 105% and 110%. All applied roof load magnitudes must remain within the supported range after scaling. The report distinguishes the selected design, a conventional control when one fits and hypothetical witnesses for an unmet brief. Each reported case includes the governing member, governing joint, warnings and a link to a Rust solver input inside the archive. The tests in `AI/shed/test_brief.py --live` replay those inputs with the `solve_json --2d` example.

Supported inputs are span 20–40 m, depth at the eaves 2.5–6 m, lift 0–2 m, positive gravity and uplift magnitudes of 1–50 kN/m, a positive optional mass cap in kg and at most one, two or three different areas. The lifted region always covers the middle two panels. This command uses the independent matrix calculation below to screen all 6,912 choices. It checks near-boundary comparisons and the returned candidates with Rust. Use the exhaustive run below to check every candidate with Rust on the standard briefs.

## Reproduce the catalogue

From the repository root, in the development shell, run

```sh
cargo test --locked --release --manifest-path AI/shed/Cargo.toml
python3 AI/pipeline.py shed
```

The isolated Rust package links the local engine. Python uses only the standard library for enumeration. Node runs the offline interaction tests. The second command performs 124,416 linear analyses, then independently replays the displayed choices, single-member edits and load changes. Results stay in `AI/runs/shed/catalogues`. Use `--resume` to reuse complete tables after an interruption. Each file includes the brief, a source fingerprint, diagnostic counts and a checksum. Missing or incompatible rows stop the comparison. Rerun without `--resume` to regenerate.

The optional `python3 AI/shed/catalogue.py --full --resume --workers 4` run adds **704 briefs and 9,732,096 linear analyses**. This is a substantial CPU job. The named splits reserve 384 briefs for training, 64 for model selection, 128 for testing on fresh 24–32 m spans and 128 for testing on longer 33–37 m spans. Keep all designs for each brief together. The three original 30 m demonstrations are separate. The full learning run does not generate or use the six increased-load catalogues.

## Fixed assumptions

- Eleven stations divide the horizontal span equally. Bottom joints 0–10 are at elevation zero except joints 4–6, raised by 0, 0.75 or 1.5 m. The central 6 m is clear below that elevation in the centreline model. The adjacent bottom panels slope up to the opening. Joint 0 is pinned and joint 10 can slide horizontally.
- Roof joints 11–21 start at 3.5 m and rise 0.24 m per panel to the centre before descending symmetrically. Every panel has both chords and one diagonal. Every station has a vertical. The five bits of the layout number reverse the five diagonals on the left, mirrored on the right. Layout 0 slopes down towards midspan from either eave.
- Top chord, bottom chord and webs independently take 600, 1000, 1500, 2200, 3200 or 4600 mm². All 6,912 tuples are enumerated in that order within each brief, web varying fastest. Density is 7,850 kg/m³ and E is 200,000 MPa. Linear truss elements carry axial forces only.
- The roof receives either 9 kN/m downward over the whole horizontal span or 12 kN/m upward over the left half and 4.8 kN/m upward over the right. Half each panel's load goes to each roof end. Both cases add the current member weights downward in equal halves at their ends, using 9.81 m/s². Uplift assumes bilateral supports.
- Each row contains mass in kg followed by peak absolute axial stress in MPa and peak absolute vertical displacement in mm for each case, gravity first. Use the unrounded values for both filters, 160 MPa and 45 mm. These are illustrative choices. Equal mass is resolved by catalogue order.
- A missing response, unrecognized warning, solver failure or joint imbalance over 0.000001 kN aborts the run. Retain the engine warnings about unrestrained truss rotations and unbounded second-order effects. The experiment does not assess buckling, lateral restraint, support uplift capacity, connections, second-order response, serviceability requirements or code compliance. Changing the opening may also require new details and an erection sequence.

## What one extra kilogram does

The output of interest is signed upward displacement at roof joint 16. Solve a second system with a unit upward load there and no self-weight. Let N be a member force in the real solution, n the corresponding force under the unit load, and v the virtual vertical displacements. With force in kN, E in kN/m² and area in m², the derivative in m/kg is

```text
-N n / (E A² density) − 0.00981 (v_i + v_j) / 2
```

The first term accounts for stiffness and the second for the added weight. The test compares central differences at relative area steps 0.001 and 0.0001 on every member of three layouts under both loads. The tolerance is 0.0000002 mm/kg plus 0.000002 times the absolute derivative. A separate edit adds a full kilogram to a single bar and recomputes the response. This continuous sensitivity breaks the catalogue grouping and says nothing about deleting a bar or changing the critical load case.

The other Rust tests check tributary loads, weight, an unstable removal and the first panel under a 60 kN downward load at the ridge. The left reaction is 30 kN. Taking moments about the second bottom joint gives a top chord horizontal component of −90/3.74 kN, unchanged after reversing every member.

### Does the ranking survive a larger edit?

Run `python3 AI/shed/sensitivity.py` to reproduce the [Rust comparison](examples/sensitivity.rs) on the 256 held-out briefs. Cycle through all 32 masks in order with starting areas 2,200, 2,200 and 1,500 mm². Test gravity and uplift separately. The objective here is the reduction in absolute **roof-centre** vertical movement. The catalogue filter uses the maximum across all joints, a different objective.

| Test | Gravity | Uplift |
| --- | ---: | ---: |
| Sensitivity chooses a bar within 1% of the best 1 kg improvement | 256/256 | 256/256 |
| Highest absolute stress chooses a bar within 1% | 26/256 | 54/256 |
| Summed sensitivities choose a group within 1% of the best improvement per kg at the next size up | 256/256 | 256/256 |
| Next size down appears within 45 mm at the centre but exceeds it on replay | 33/382 predicted passes | 22/530 predicted passes |

Compare all 41 single-bar edits and six group changes against fresh solves. For each group, sum the per-bar gradients times the actual mass changes. Moving down one size reduces the chord areas from 2,200 to 1,500 mm² or the webs from 1,500 to 1,000 mm². Of 1,536 reductions, the linear prediction put 912 within the illustrative limit. **55 of those crossed it on replay**, by up to 2.95 mm. Use a gradient to choose what to check. Rebuild the actual edit before reporting its response.

The sweep uses 109,056 full load-case solves including the finite-difference controls. The maximum absolute derivative error was below 0.00000019 mm/kg. On the development machine the median times after the baseline were 2.32 ms for the extra unit load and gradient calculation, and 402 ms for 164 full solves at two central-difference steps. These are whole-operation timings with concurrent workloads. Factorization reuse and separate back-solve timings remain open.

## An independent calculation

Run `OPENBLAS_NUM_THREADS=1 AI/.venv/bin/python AI/shed/statics.py` after creating the tables. Add `--full` after the larger run. This checks every mass, stress and displacement maximum, both filters and the identity of each minimum against Rust. It reruns the selected designs in Rust as a separate step. Each maximum must agree within 0.000001 in its reported units.

In this particular catalogue the matrix B mapping free translations to bar extensions is square, with 41 rows and 41 columns. Recover bar forces from equilibrium BᵀN = f, then obtain displacements from Bu = NL/(EA). The same inverse works across all 216 sizing choices on one layout. The script constructs its own geometry, tributary loads and self-weight. Its timer excludes file access, Rust, validation and compilation. The method requires a nonsingular square matrix. It cannot rank general redundant frames this way.

## A tempting lower bound that fails replay

The optional [continuous study](relaxation.py) needs SciPy in addition to NumPy. The run here used SciPy 1.18.1 and HiGHS. Build the solver example, then pass its executable path.

```sh
cargo build --locked --release -p dedaliano-engine --example solve_json
python3 AI/shed/relaxation.py --solver target/release/examples/solve_json
```

Start from 51 possible bars, including both diagonals of every panel. They can cross without connecting. Minimize mass over shared nonnegative areas and independent signed forces in each load case. Include area-dependent weight in equilibrium. Bound each absolute axial force by area times 160 MPa. The relaxation removes symmetry, grouping, discrete areas, displacement limits and elastic compatibility. It is a lower bound on the example catalogue under its original loads.

A two-bar check recovers the closed-form areas and opposite force signs for downward and upward loads. For the shed, the script checks equilibrium and stress residuals, then verifies a dual bound. In mm² and kN write equilibrium as Wa + BᵀN = f with weight moved to the left. For each area, the sum over cases of Wᵀy + 0.16 |By| must be at most its mass per unit area. Multiplying equilibrium by y and applying the stress bounds then gives a lower bound on mass. Scale the returned multipliers down uniformly if necessary and check agreement with the objective within 0.000001 kg.

| Lift | Continuous bound | Elastic peak stress | Elastic vertical movement |
| --- | ---: | ---: | ---: |
| 0 m | 703 kg | 239 MPa | 62 mm |
| 0.75 m | 778 kg | 192 MPa | 68 mm |
| 1.5 m | 908 kg | 231 MPa | 82 mm |

Each reported solution uses 45 bars above 0.000001 mm². With more bars than free translations, equilibrium alone allows multiple force distributions. Rebuilding the active bars and solving for compatible elastic displacements gives the peaks above. All three violate both filters. The script checks the assembled stiffness solution against Rust, member by member. Alternative optimal area allocations can give different elastic results. These layouts stay outside the gallery comparison.

The report lists warning counts separately for gravity and uplift. Replaying the same six cases with solver revision `2b6ea623a4` reproduced the elastic peaks. It also flagged near-threshold second-order effects twice and significant second-order effects four times, alongside the existing unbounded warnings. Only the continuous lower-bound replay retains these additional flags to diagnose the failed examples. They stop a finer-grid comparison. The exported truss inputs use a placeholder inertia for the linear solver. They cannot support a stability assessment.

## Can a learned shortlist save work?

The [search experiment](search.py) starts from conventional layout 0 with top, bottom and web areas of 2,200, 2,200 and 1,500 mm². Its two Rust load cases supply the starting response. Predict the four log ratios of peak stress and movement to their limits after a proposed change. All methods know the mass from geometry and areas.

Run after the full catalogue generation with the AI Python environment. The models stay in `AI/runs/shed/search`.

```sh
export OPENBLAS_NUM_THREADS=1
AI/.venv/bin/python AI/shed/test_search.py
AI/.venv/bin/python AI/shed/search.py train
AI/.venv/bin/python AI/shed/search.py evaluate --live
AI/.venv/bin/python AI/shed/search.py check
```

Both neural methods encode the starting response, brief, five diagonal choices and three log areas. One uses direct supervision. The second has an auxiliary JEPA loss predicting the embedding of the resulting four response quantities. Its target encoder is an exponential moving average of the response encoder. Only the training loss sees the target. This small model uses a fixed layout encoding. Testing a graph encoder on unfamiliar grids remains separate.

Each ensemble uses seeds 11, 23 and 47 with 24 epochs over 384 × 6,912 labelled designs. Choose a predicted margin separately per ensemble by maximizing the number of validation briefs within 1% of the best mass after three checks. Break ties in favor of smaller margins. Try margins of 0, 1, 2, 4, 8 and 12%. Rank predicted passes by mass and remaining candidates by largest predicted violation, then mass. The baseline stays eligible if it passed.

Compare one, three and eight additional designs against the exact conventional shortlist, independent statics ignoring weight during ranking, and independent statics including weight. Each trial uses the original weighted Rust response for acceptance. Every method uses the same recorded cases. The live replay also rebuilds the initial design, all eight shortlisted designs and the best passing choice after three trials where one exists. Each replayed design costs two Rust load cases. Test counts include passing designs found, designs within 1% and catalogue minima. Report briefs with zero passing options separately. The selection timer excludes training, initial response, mass calculation, file access and Rust checks.

### Results on held-out briefs

The full run generated 4,886,784 designs across 707 briefs, including the three demonstrations, and 9,773,568 Rust load cases. The independent matrix calculation agreed on every filter decision and winner, with maximum absolute differences below 0.000001 in each reported unit. It found a passing design on 697 briefs and replayed each minimum in Rust. Its median calculation time was 10.15 ms per brief during this run.

Both neural ensembles selected zero additional margin on validation. Each table entry below counts briefs **within 1% of the minimum passing mass**. The number of trials excludes the known initial response. All 128 regular test briefs have a match. Only 119 of the 128 longer spans have one. The other nine have no passing design in this catalogue. The starting design passes on 105 regular and 20 longer-span briefs.

| Shortlist | Regular 1 | Regular 3 | Regular 8 | Longer 1 | Longer 3 | Longer 8 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Conventional only | 64 | 64 | 64 | 12 | 12 | 12 |
| Direct mechanics ignoring weight during selection | 60 | 72 | 84 | 21 | 26 | 44 |
| Supervised | 113 | 118 | 122 | 94 | 113 | 113 |
| JEPA auxiliary loss | 115 | 117 | 123 | 93 | 112 | 114 |
| Direct mechanics including weight | 128 | 128 | 128 | 119 | 119 | 119 |

The [saved counts](../reference/shed-search.json) also give the number of passing choices and exact minima, in that order around the within-1% count. All 24,522 additional Rust load cases for the live shortlist replay matched their stored rows. Training the six networks took 433.6 s including data loading. Median shortlist selection on the regular cohort took 6.03 ms for supervision, 6.07 ms for JEPA and 11.50 ms for direct mechanics. Timings are local observations with concurrent work. The absolute time differences are small and the direct method consistently finds the minimum. Prefer it within this family. The relative ordering of the neural methods changes with the check budget.

## Which briefs should we solve next?

### Acquisition protocol

Treat a whole synthetic brief as the acquisition unit. Hide all responses in the 384 training catalogues except the starting design. Charge two load cases for each starting response and two per additional design in each acquired catalogue. This simulates a labelling budget using stored Rust results. No test responses enter acquisition. The test cohorts have been reported previously, so this is exploratory.

Start every method with the same 24 training briefs, the first entries of a NumPy permutation with seed 20261218. Expand to 48 and 96 briefs. Keep each selection nested.

- **Random** continues the permutation.
- **Coverage** repeatedly picks the brief farthest from its closest selected neighbor, using Euclidean distance on the five brief inputs scaled by their half-ranges.
- **Disagreement** uses three directly supervised networks from the previous round. Take their eight shortlisted designs per unlabelled brief. For each design compute each network’s maximum log response-to-limit ratio. Score a brief by the largest standard deviation across networks among its eight designs. Acquire the highest scores as a batch. Use this same set for direct and JEPA training.

Refit both ensembles from scratch at each budget using the original architecture, training seeds and 24 epochs. Fix the selection margin at zero for all runs. Reuse the known starting design and allow three more catalogue checks. The main comparison is the number of the 247 solvable test briefs within 1% of the minimum at 96 acquired briefs. Also report the two span ranges separately, passing choices and exact minima. A single starting permutation cannot establish that one acquisition strategy wins in general. The direct equilibrium method remains available for all these structures.

Before scoring the test cohorts, add two sensitivity runs with permutation seeds 20261219 and 20261220. Keep the primary permutation and method definitions fixed. The repeats measure dependence on the initial sample. They reuse the same evaluation buildings.

### Reproduce the sampling comparison

Run after generating the full 707 catalogues. The acquisition scripts reuse their checksums and existing responses. They read the training pool to simulate acquisition, expose only the starting response to the scoring function and slice the labelled rows before training. The held-out tables load only after every selection and fit in the run has finished.

```sh
export OPENBLAS_NUM_THREADS=1
AI/.venv/bin/python AI/shed/test_acquisition.py
for seed in 20261218 20261219 20261220
do
  AI/.venv/bin/python AI/shed/acquisition.py --permutation "$seed"
done
AI/.venv/bin/python AI/shed/acquisition.py --check
```

The check replays selection and evaluation from the saved ensembles. It checks chosen training indices, network seeds, solver source and all recorded counts. The main `verify` task includes it when sampling results are available.

The 24, 48 and 96 brief budgets represent 332,496, 664,224 and 1,327,680 Rust load cases. Generating all 384 training catalogues costs 5,308,416. These charges include an initial response on every pool member, even though random and coverage selection do not need those responses outside the chosen subset. The costs describe training labels for one policy. The replay already has the full pool on disk. Training time, validation and test cases are separate.

### Exploratory sampling results

The [saved acquisitions](../reference/shed-acquisition.json) record the selected training indices, simulated label cost and results by span range. Entries below count test briefs within 1% after three additional checks. The denominator is 247. Each triple uses the three starting permutations in order.

| Training briefs | Selection | Direct supervision | JEPA |
| ---: | --- | --- | --- |
| 24 | Shared start | 175 / 170 / 181 | 164 / 171 / 175 |
| 48 | Random | 195 / 201 / 200 | 191 / 200 / 196 |
| 48 | Coverage | 197 / 202 / 205 | 198 / 207 / 206 |
| 48 | Disagreement | 193 / 200 / 206 | 201 / 201 / 197 |
| 96 | Random | 216 / 215 / 216 | 206 / 212 / 209 |
| 96 | Coverage | 219 / 215 / 211 | 221 / 218 / 217 |
| 96 | Disagreement | 215 / 218 / 212 | 212 / 207 / 208 |

Coverage beat random sampling for JEPA on all three 96-brief runs. The effect was inconsistent for direct supervision. Ranking by network disagreement did not consistently improve on random selection. Use this comparison to choose a hypothesis for a fresh test. The original full-pool results use the same 247 eligible briefs.

### Fresh sampling test protocol

The existing holdouts suggested a benefit from coverage sampling for JEPA at 96 training briefs. Before generating new evaluation cases, freeze all choices and compare **coverage against random sampling with JEPA** at that budget. As a secondary comparison, use direct supervision with the same coverage samples. Keep all three starting permutations, fitting seeds, checkpoints, zero margins and three-trial search rules unchanged. Do not tune on this test.

Use 512 fresh briefs per span range, drawn from the same five uniform distributions with a new random stream keyed by `shed-confirm-1/{group}-{index}`. Use independent statics for all 6,912 catalogue entries. Verify the baseline, shortlisted choices and identified minimum for each brief with Rust, including borderline filter cases. Reuse identical Rust checks within one brief. Count briefs with no passing design separately.

For each solvable brief, average the binary within-1% outcome over the three permutations. Compare methods on those paired averages, resampling whole briefs within each span range for a 95% interval. Also report pass rates and exact minima. This tests transfer to new synthetic inputs from the same generator family and uses an already trained set of models.

### Fresh sampling results

Run `AI/.venv/bin/python AI/shed/confirm_sampling.py` after all three acquisitions. The default builds the Rust shed executable. Use `--solver` to select an existing build or `--check` to replay the saved counts using the independent matrix calculation. In the offline shed demo open **What if we train on a quarter of the briefs?** and change the test span range.

The [fresh results](../reference/shed-confirmation.json) cover 1,024 new briefs. All 512 regular and 461 of 512 longer briefs had at least one passing design. The independent matrix calculation screened 7,077,888 designs. The Rust recheck took 11,758 load cases, sharing duplicate design requests within a brief. The table reports the mean across the three training permutations. Each rate uses only eligible briefs.

| 96-brief training policy | Any pass | Within 1% | Exact minimum | Within 1%, regular | Within 1%, longer |
| --- | ---: | ---: | ---: | ---: | ---: |
| Random, JEPA | 95.51% | 87.87% | 81.74% | 91.47% | 83.88% |
| Coverage, JEPA | 96.54% | 89.48% | 85.65% | 91.02% | 87.78% |
| Coverage, direct supervision | 98.08% | 90.44% | 84.45% | 90.62% | 90.24% |

**Coverage improved JEPA by 1.61 percentage points** on the within-1% measure. The paired 95% interval from 5,000 resamples was +0.75 to +2.50 points. The improvement came from longer spans. Direct supervision with the same coverage led JEPA by 0.96 points on this measure, with an interval of +0.03 to +1.92 points. JEPA found more exact minima but also missed more passing designs. These intervals reflect variation across briefs for fixed trained models. More runs would be needed to quantify variation across training seeds and sampling strategies.

Use coverage as a baseline when choosing expensive training cases. Keep the independent equilibrium calculation for this particular truss family. It finds the minimum directly. A comparison on redundant frames where this shortcut no longer applies remains open.

### Does combining the forecasts help?

On a separate set of 1,024 synthetic briefs, we averaged the two models’ predictions in log space before ranking. Each method used the same starting design and three extra trials. Both models used the same 96 training briefs within each of three coverage selections. The blend requires both sets of predictions.

Of the 1,024 briefs, 975 had a passing design. Across the three selections, the shortlist came within 1% of minimum mass on **89.23%** with JEPA, **89.40%** with direct supervision and **89.85%** with the blend. The paired 95% interval for the blend’s gain over direct supervision was −0.14 to +1.03 percentage points. Keep direct supervision as the simpler learned baseline. This exploratory comparison gives little reason to run both models.

After the three acquisition runs, execute `AI/.venv/bin/python AI/shed/blend.py` from the repository root. The [experiment](blend.py) uses indices 10000–10511 in each span group, rejects duplicates and checks selected designs and catalogue minima in Rust. The run used 10,844 load cases after sharing identical requests. Inspect `AI/runs/shed/acquisition/blend.json` for counts by method and permutation. Append `--check` to repeat the matrix calculation against that file without calling Rust.
