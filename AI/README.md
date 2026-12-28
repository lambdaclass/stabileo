# Structural design experiments

**Can a world model plan sequences of edits near buckling?** [Milestone 9](shed/EDIT_WORLD.md) cut wrong pass or fail calls near buckling from 1.39% to 0.43% against strong physics on 512 fresh roofs. Its designs were not measurably lighter there, so physics remains the default planner.

**Does a richer sizing space give search more to do?** [Zoned section edits](shed/ZONED_EDITS.md) split each truss into eight tube zones. On 192 fresh spatial roofs, switching to zone edits after six checks gave designs averaging 3.79% lighter than lightest-first web edits.

**Can a learned tree improve a proven catalogue minimum?** [AlphaStructure v2](shed/ALPHASTRUCTURE.md) uses the remaining solver budget for web edits on 384 fresh roofs. Lightest-first edits were competitive with the trained tree.

**Can search invent lighter webs and choose its own strategy?** [Milestone 7](shed/MILESTONE7.md) tests pruning on fresh roofs, evolves asymmetric trusses and evaluates a learned selector on wider 3D roofs.

**Can a learned tree beat physics feedback?** [Compare six search strategies](shed/DESIGN_TREE.md) on 135 tube and layout choices per roof, including a shared-budget portfolio and a live search with mass pruning.

**How well do three checks transfer to unfamiliar trusses?** The [matched transfer study](shed/TRANSFER_STUDY.md) varies panel counts, webs, bearings and loads. Run its adaptive beam search on a new brief without training.

**Can three checks find a light passing shed?** The [structural learning dataset](shed/LEARNING.md) separates graph inputs from solver targets for 113 briefs and includes a fixed-budget ranking benchmark.

**Can 1,000 roofs share an order?** The [portfolio study](arena/FLEET.md) traces 89,019 members to 12 m tubes. Pooling cuts for the same designs saved 239.9 t in this synthetic run. From `AI/`, run `python3 -m arena.fleet_view` and open `runs/arena/fleet.html` to follow a cut between two roofs or vary the loads.

**What changes when a roof needs a skylight?** The [opening experiment](arena/OPENINGS.md) compares nine planners and rankings on 192 new roofs. A matched support study shows a case where the lighter roof needs 329 kg more steel from the supplier.

**Can a heavier design lead to a lighter roof?** On 42 of 43 improvable truss pairs, every passing route first added steel. The [roof study](arena/REWIRE.md) compares a learned queue, an AlphaZero-style tree and a simple rule suggested by the policy. Run `python -m arena.rewire_example` from `AI/` to try the rule without training.

**Five truss pairs, tested after a member loss.** The [shorter bracing study](arena/BRACING.md) connects each free joint to a restraint by two independent paths. The lightest selected 30 m pair weighed 5,910 kg after repair, compared with 7,307 kg for the reference with the same bracing optimization. Run `python AI/pipeline.py arena` after installing [the extra dependencies](arena/README.md) to reproduce the checks and generate a standalone gallery.

**Which option needs the least steel from a supplier?** The [stock purchase study](arena/STOCK.md) changes the winner when stock length changes. Includes illustrative cutting plans and fresh 3D checks after resizing.

**Does self-play improve the design?** The [three-turn game](arena/RESULTS.md) missed failures outside the selected attack. [Learning from every alternative](arena/LEARNING.md) improved ranking at small candidate budgets. The compact policy is available without training. The experiments have yet to demonstrate an advantage from paired JEPA targets.

**Does planning improve with more choices?** The [hybrid physics and JEPA study](arena/HYBRID.md) tested 12 and 24 decisions. Learned corrections reduced response error slightly. The tree occasionally escaped a poor branch. Best-first search remained the stronger default. The study includes a one-case replay and a full training command.

**When does it pay to change two parts together?** On one 31.91 m truss pair, making either diagonal smaller failed the damage screen. Changing both redistributed the force and saved 62.5 kg of purchased steel. [See the four solver results](arena/PLANNING.md) or run `python AI/pipeline.py arena-witness`. A [second study](arena/BATCH.md) reuses each failure to check other proposals and compares two ways to plan a longer sequence.

**How much steel does a repair need?** In the [designer and challenger experiment](shed/DUEL.md), broader testing overturned 7 of 24 original selections. Six had an equal-mass alternative. The standalone search found the lightest layouts in the expanded catalogue with 3,690 checks out of 54,744 possible. Run `python3 AI/shed/duel_search.py` with NumPy and the built Rust solver.

**Six Rust solves instead of 66.** On a 30 m shed, the [3D bracing search](shed/SPATIAL.md) found the same lightest layout as exhaustive search in 97 ms at the median. A layout with 359 kg more steel still missed the uplift threshold. Run `AI/.venv/bin/python AI/pipeline.py shed-spatial` to see which placements made the difference.

**What if one brace is missing?** The [challenge and repair study](shed/CHALLENGE.md) found 14 failures in 39 cases for that winner. A reconfiguration added 137 kg and cleared all 48 of its cases. An add-only option cleared all 45 of its cases with 146 kg of extra steel. Both remain research examples.

**What if three things change at once?** In the [combined study](shed/RESTRAINTS.md) the add-only repair fell below the cutoff in 7 of 130 cases. Each required a missing diagonal, a softer bearing and a side load together. The redesign stayed above the cutoff in all 130 cases tested for it.

**Can we find those combinations faster?** In [18,000 synthetic cases](shed/INTERACTIONS.md), we compared five rankings and random search. On fresh geometries, a table of past hit rates found a three-way interaction in 33 of 33 positive layout tests. JEPA found 32 and direct prediction found 31. Each search used 11 initial cases and up to eight additional checks, including controls.

**Can a graph model handle twice as many panels?** The [variable-panel study](shed/GRAPH_SEARCH.md) trained on 8- and 10-panel trusses. On 32 fresh 16-panel layouts, two proposals from a supervised graph network recovered 85.4% of the widest three-way interaction range on average. The JEPA variant recovered 55.3%. Run `AI/.venv/bin/python AI/shed/graph_replay.py --example` with the built solver for the 42 m example.

For the neural comparison, start with **Three tries to save steel**. Two models and a fixed list suggest tube sizes for a 3D frame. Rust checks the trials and keeps the original when all three fail. See [three checked proposals](sizing/PROPOSALS.md) and [what happens when the wind turns](sizing/README.md).

Try the [structural world model](world/README.md) in the offline gallery. Add a brace, turn the wind and compare movement with Rust. On 192 unseen synthetic frames, the four-step JEPA planner found a layout within 1% of the lowest worst-case drift on 184 frames using three checked layouts per frame.

The [research priorities](ROADMAP.md#research-priorities) start with constraints, Rust sensitivities and topology generation. Run the [five-family benchmark](shed/README.md#five-web-families) to compare 52,488 choices for the [30 m shed](../research/ROADMAP.md#five-alternatives-for-the-30-m-shed).

Can a model use one finite-element analysis of an unbraced building to pick promising places for X braces? This offline pipeline compares a motion rule, a feedforward network and graph networks with and without an auxiliary joint-embedding predictive architecture (JEPA) loss.

The original paired benchmark asks for **three of 15 equal-mass layouts**. On 120 larger buildings, both graph methods included a layout within 1% of the minimum peak drift in 89.4% of cases. The motion rule achieved 79.2%. These results support further work on shortlisting. They show no clear advantage for the JEPA loss.

The [larger graph transformer experiment](TRANSFER.md#results) asks what happens when there are 70 layouts and the model has never seen an edit this large. On 1,024 fresh frames, adding JEPA to the ranking loss raised the three-check hit rate to **78.22%**, versus **64.03%** with direct motion prediction. Training on the exact stack count reached **92.06%** at the same simulation cost. The study includes a harder test with 924 layouts.

This is a synthetic research benchmark. Stabileo's [interactive AI assistant](../docs/AI_MODELING_WORKFLOW.md) runs separately. The sizing studies minimize brace mass under limited research screens. They establish no code compliance, whole-building material savings or production speedups.

The [924-layout comparison](SHORTLIST.md) tests a team of two models and a motion rule. Replacing the second model’s direct target with JEPA improved the three-check hit rate from 64.76% to 68.84% on 384 fresh frames. Three independently trained four-stack models reached 73.52%. See [recent JEPA research and the load reuse test](../research/JEPA.md).

The [review experiment](world/REVIEW.md) asks which predictions need a second look. Open `AI/runs/priority.html` after building the gallery. Switch from **Equal per building** to **One each, then by score** and inspect the largest missed error in 3D.

## Open a demo without training

Run `python3 AI/pipeline.py gallery` from the repository root. Open `AI/runs/index.html` locally. A fresh checkout needs only the Python standard library to package the [3D bracing comparison](TRANSFER.md), a [revision review](MEMBER_REVIEW.md#compare-revisions-before-guessing-intent), an [adaptive sensor replay](ACTIVE_READINGS.md), a [30 m shed comparison](shed/README.md), three saved roof-reading cases and an interactive comparison of 1,024 test frames. To share a copy, extract `AI/runs/stabileo-demos.zip` and open `index.html`. Existing trained demos appear automatically the next time you run `gallery`.

Open **Three tries to save steel** for frame 690000. Select trial 3 to see why the lightest design lost. The next frame shows all three changes failing. Open **How light can the braces go?** for the larger search. Switch from matching one peak to matching every load, then try splitting the tube sizes by height.

The [one-observation study](world/UPDATE.md) tests a different use of solver feedback. One observed brace move improves predictions for fifteen remaining moves. A simple correction handles many of the largest errors.

Open **Which three layouts would you check?** for the 924-layout comparison. Choose a frame, change who proposes the second option and reveal the best result. Both story groups include every tested frame.

Open **Can a model learn where to put braces?** Each full-height stack adds X braces to one bay on every floor. Choose a model to see its three proposals. Rotate the building, select a proposal and reveal the best of all 70. Use the gain and loss buttons to see cases where the models disagree. The controls below show how much extra checks help.

Open **Why won’t this frame solve?** Restore the original beam connection. Rust still reports a mechanism. Connect the brace to joint 71, then toggle the beam connection again. Look at the change in end moment. Reading the opening approval explains two missing braces without changing any forces.

Open **Where should we measure next?** and take a second reading on frame 47025. Switch to the unchanged control or change the load assumptions. The comparison below the frame shows how often the suggestions are right, wrong or withheld. The independent confirmation panel tests whether a changed load could explain the readings. [Ask for the next joint](ACTIVE_READINGS.md#ask-for-a-joint-on-one-model) to try the read-only workflow on a generated model.

Open **What does clearance cost?** to compare 6,912 designs per opening. Start with the 1,700 kg cap. The flat truss can meet it with several sizes. Requiring a single size rules out every option below the cap. Require 5% more roof load, then raise the centre by 0.75 m. The minimum mass falls in the six-size catalogue. Expand the size comparison to see the ranking reverse when more areas are available. The final panel compares JEPA, direct supervision and equilibrium with a limited number of checks. Change the test span range to see how [training sample coverage](shed/README.md#fresh-sampling-results) affects longer spans. Run `python3 AI/pipeline.py shed` to regenerate the opening comparison with Rust. [Try a different brief](shed/README.md#try-a-different-brief) to export the selected cases as Rust solver inputs.

In the roof-reading demo, start with frame **34009**. The orange segment is a proposed addition. Choose a different row to see another hypothesis. Compare the error in millimeters with the noise threshold, then reveal the answer. Try **34003** for a misleading reading and **34000** for a hidden omission that barely changes the readings.

Open **When should the model withhold a guess?** to compare results on fresh frames. Switch from matched loads to increased load on one side. Compare always choosing a member with requiring an error within the noise threshold. Move the omission-rate slider to see how rare omissions change the fraction of correct suggestions.

## Find an omission from four roof readings

[Try the sensor experiment](ROOF_READINGS.md). The model compares a synthetic frame with four simulated roof displacements, shortlists three possible missing members and checks each with Rust. With 0.01 mm simulated noise and known loads, the correct gap appeared in the first three on 1,004 of 1,024 irregular frames. Changing the spatial load pattern triggered the noise screen on every unchanged control in a separate experiment. Run `AI/.venv/bin/python AI/pipeline.py sensors --resume` after setup and open `AI/runs/members/sensors.html`.

## Review beams and columns

The [beam and column experiment](MEMBER_REVIEW.md) compares two rankings from a single analysis. One looks for a missing member. The other finds which hypothetical addition changes load-weighted movement the most. Run `AI/.venv/bin/python AI/pipeline.py members` after setup and open `AI/runs/members/demo.html`. This larger sweep runs separately from the default experiments.

## Find a missing brace

Run the [masked graph experiment](bracing/debug_model.py) after installing the dependencies below.

```sh
AI/.venv/bin/python AI/pipeline.py debugger
AI/.venv/bin/python AI/pipeline.py diagnose
AI/.venv/bin/python AI/pipeline.py diagnose --model AI/runs/debugger/example.json --opening East 6 3
```

Open `AI/runs/debugger/demo.html`. Start on building **13000**. Select **Reveal answer**, then **Mark planned openings**. The first guess moves from a deliberate opening at story 6 to the missing brace at story 4. Switch to **Intended design** to see what the same search suggests on an intact frame. The first 12 examples use regular patterns. The next 12 come from the harder test with more openings and possible offsets between stories.

The [review command](bracing/debug_review.py) returns up to three missing-diagonal candidates with node IDs. It leaves the input unchanged. It accepts a raw Rust `solve_json` 3D model like the generated example. Use a complete axis-aligned grid with four to six stories, three to five bays along each axis, equal bay counts in X and Y, and exterior truss diagonals spanning one bay and one story. This reader looks at brace patterns only. It assumes Z is vertical, south and west are the minimum Y and X faces, and north and east are the maximum Y and X faces. Stories start at 1 above the base. Count bays from 1 in increasing X on the south and north faces or increasing Y on the west and east faces.

Repeat `--opening SIDE STORY BAY` to exclude known openings. This suppresses **both** possible diagonals in the panel. Review suggestions manually. The command can suggest changes on an intact frame. The [results](reference/README.md#missing-brace-review) show why automatic warnings remain experimental.

## Compare corner motion

The [corner model](bracing/corner_model.py) tracks how far each corner moves relative to the story below in both horizontal directions. This preserves differences between corners when a building twists. The model ranks all 20 three-bay layouts from one unbraced analysis. The Rust solver then checks six.

On [800 fresh buildings](reference/README.md#corner-motion), the new JEPA model reached within 1% of the lowest drift on 765 buildings. Reserving three checks for different distributions of braces around the perimeter raised that to 776. The same model trained without the JEPA objective reached 778 with the same search rule.

Run `AI/.venv/bin/python AI/pipeline.py corners` after installing the dependencies below. Open `AI/runs/corners/demo.html`. Compare **Corners · JEPA · varied** and **Physics with feedback** on buildings 6014 and 6035. Each method wins one of those examples. **Find a miss above 1%** jumps to a case where the selected method missed the target.

## Review one building

Run `python3 AI/pipeline.py review` from the repository root with the Rust toolchain and Python 3.12. This needs one Rust analysis and no training. For each story of synthetic frame 5000, the [review](bracing/story_review.py) finds the column with the largest horizontal movement of its top relative to its bottom. Story 2 peaks at 0.787 mm on column 56 in the reference run. That locates the movement. It cannot identify a modeling error or its cause.

For an interactive comparison, run the `hybrid` benchmark below and open `AI/runs/hybrid/demo.html`. Click **Show original**, choose a story, and look for the orange column. Click **Show braces** to see whether the peak moved to another column. The bars use the same scale. The frame shows member locations without magnifying displacements.

## Spend six solves on a design search

The [new search](bracing/hybrid.py) checks one unbraced frame and six edits. Its default rule looks for the diagonal lines that would stretch or shorten most under the current load. It solves one addition, then a second, updating the motion after each. It spends the remaining four solves on complete designs. One continues the first two additions. Three can change any bay. Rust chooses the lowest measured drift among the four.

On [400 new synthetic buildings](reference/README.md#six-solve-comparison), this rule reached within 1% of the best of 20 equal-mass layouts on **372** buildings. The best hybrid from validation reached **362**. The supervised graph network found the exact minimum most often. The default prioritizes the within-1% rate.

## Follow the planner

In the [three-step experiment](reference/README.md#three-successive-edits), the planner adds braces in one more bay at each step. A bay is the space between adjacent columns. The Rust solver recomputes movement after each edit. The planner follows two paths, then picks the one with less final movement. On 120 held-out frames, the simple rule using the latest solver response had the highest observed rate of finishing within 1% of the minimum, at 90.8%.

Open `AI/runs/planner/demo.html` after running the pipeline. Start with **No braces**. Select **Add braces** three times. Each X spans a bay. The value in millimeters is the largest horizontal movement of one floor relative to the floor below it. The diagram shows the brace locations, with the solver result alongside. Expand **Compare the second path** to see the alternative.

## Run the pipeline

Use the repository's Rust toolchain, Python 3.12, uv and Node.js. Training runs on CPU. The commands below start at the repository root.

```sh
uv venv --python 3.12 AI/.venv
uv pip install --python AI/.venv/bin/python -r AI/requirements.txt
AI/.venv/bin/python AI/pipeline.py
```

The runner builds the [Rust solver CLI](../engine/examples/solve_json.rs) in release mode with Cargo. To use an existing executable, set `SOLVER` to the path of a build supporting `--3d-batch`. The final step prints a file URL. Open `AI/runs/pairs/demo.html` in a browser to rotate the frames, compare methods and see missed alternatives. The demo replays the first training seed on 216 held-out frames.

For a partial run, append an argument to the last command.

| Argument | Work | Output under `AI/runs/` |
|---|---|---|
| `preview` | Build a three-frame replay from reference data with standard Python | `preview.html` |
| `gallery` | Package the available offline demos, falling back to the preview | `index.html`, `stabileo-demos.zip` |
| `shed-families` | Enumerate five bracing families on one grid, including redundant webs | `shed/families.json` |
| `shed-duel` | Train a designer and a challenger, verify every minimum and expand the damage cases | `shed/duel/report.json` |
| `shed-graph` | Train variable-size graph rankers and verify interactions on unseen panel counts | `shed/graph-shed/report.json` |
| `shed-interactions` | Train and test action rankings, hold out layouts and replicate with frozen weights | `shed/interactions/summary.json` |
| `shed-restraints` | Test 390 combinations and replay a three-way interaction with seven controls | `shed/restraints/report.json` |
| `shed-challenge` | Challenge the original shed, compare removal rankings, reselect and test add-only repairs | `shed/challenge/report.json` |
| `shed-spatial` | Find the lightest lower bracing pattern that clears both synthetic 3D buckling thresholds | `shed/spatial.json` |
| `shed-tubes` | Check [tube sections and buckling length assumptions](shed/TUBES.md) for three clearances with independent Rust replays | `shed/tubes-*.json` |
| `shed` | Check all 6,912 layouts and sizes at three openings and three roof load levels. Add `--resume` to reuse tables | `shed.html` |
| `revisions` | Compare approved openings and unintended changes across model revisions | `revisions/report.json` |
| `active` | Select the next measurement on a 3D frame and replay three examples | `active.html` |
| `confirm-active` | Evaluate load and stiffness corrections on independent frames | `members/active/robust/confirmation.json` |
| `sweep` | Solve 27 steel section combinations on a 2D frame, without training | `variants.csv` |
| `single` | Generate 304 buildings, train six networks and replay predictions | `single/` |
| `policy` | After transfer training, run the [matched 924-layout comparison](SHORTLIST.md) and rotated-load check | `policy.html`, `transfer/policy-report.json`, `transfer/loads.json` |
| `transfer` | Run the [full CPU transfer study](TRANSFER.md), including fresh seeds and exhaustive tests of up to 924 layouts. This is a separate long run. | `transfer.html`, `transfer/report.json` |
| `pairs` | Generate 536 buildings, train nine networks, evaluate and build the demo | `pairs/` |
| `shortlist` | Use the trained paired JEPA model on a fresh frame, then solve three alternatives | `pairs/shortlist.json` |
| `planner` | Generate all reachable layouts, train six policies and test three-step searches | `planner/` |
| `plan` | Run the trained JEPA policy on a fresh synthetic building | `planner/live.json` |
| `review` | Report story peaks from one solve, without training | `hybrid/review.json` |
| `hybrid` | Reuse or generate planner training data and policies, train full-layout models, select and test search strategies, build the review | `hybrid/` |
| `search` | Run the validation winner on frame 5000 after `hybrid` | `hybrid/live.json` |
| `search --strategy hybrid` | Run the highest-scoring hybrid from validation on that same frame | `hybrid/live-hybrid.json` |
| `corners` | Train the corner models, select a JEPA weight, test on 800 fresh frames and build a demo. Runs `hybrid` first if needed | `corners/` |
| `search --strategy corners` | Solve the six highest-ranked layouts for frame 5000 with the new JEPA model | `corners/live.json` |
| `search --strategy corners-diverse` | Reserve three checks for distinct distributions of braces across the four sides | `corners/live-diverse.json` |
| `debugger` | Pretrain the masked models, test missing-brace localization and build 24 paired Rust examples | `debugger/` |
| `diagnose` | Rank possible missing diagonals in the generated example or a compatible `--model` file | `debugger/review.json` |
| `members` | Run the optional beam and column study. Add `--resume` to reuse compatible archives | `members/` |
| `sensors` | Train and test the optional roof response models, building member data if needed | `members/sensors.html` |
| `stopping` | Measure what happens when the first suggestion ends the measurement sequence | `members/active/robust/stopping.json` |
| `audit-match` | After `projected`, compare 576 live queries to batched evaluation using Rust | Terminal output |
| `time-match` | Compare timings and solver counts for shortlisting and exhaustive checks after `sensors` | `members/match-timing.json` |
| `match` | Compare a model and four roof readings after `sensors` | `members/match.json` |
| `projected` | Train and evaluate two-factor load-adjusted ranking on an independent test cohort | `members/projected-metrics.json` |
| `load-study` | Test three load assumptions on fresh frames | `members/load-metrics.json` |
| `inspect` | Review a synthetic or compatible `--model` frame after `members` | `members/review.json` |
| `benchmark` | Check equivalence and time independent versus batched Rust solves | Terminal output |
| `verify` | Replay saved 3D runs, check local shed catalogues and test the demos without Cargo or training | Available experiments |
| `demo` | Rebuild all available demos | `demo.html` in each experiment folder |

The default `all` runs the sweep and the six original experiments, including inference examples and demos. Rerunning a task replaces its local outputs. Git ignores `runs/` and the virtual environment. The small [reference results](reference/README.md) stay in the repository for comparison.

## Try a new design search

After training, run `AI/.venv/bin/python AI/pipeline.py shortlist`. The [inference example](bracing/shortlist.py) uses frame 536, outside all training and test sets. It solves the unbraced frame once, ranks 15 pairs from six candidate bays, and solves only its top three choices. The saved JSON includes the input, brace endpoints, nodal translations, drift ratios, solver warnings and the best of those three. The other 12 alternatives remain unevaluated in this example.

The [integration test](bracing/test_shortlist.py) replays two benchmark buildings and checks that the four solver calls reproduce the corresponding results of the exhaustive sweep. Run it after the paired benchmark.

```sh
(cd AI/runs/pairs && ../../.venv/bin/python ../../bracing/test_shortlist.py)
```

For a three-step search, run `AI/.venv/bin/python AI/pipeline.py plan` after the planner benchmark. The [planner test](bracing/test_planner.py) checks that each method evaluates two distinct branches over three rounds and matches the corresponding solutions in the full sweep.

```sh
(cd AI/runs/planner && ../../.venv/bin/python ../../bracing/test_planner.py)
```

## How the paired experiment works

1. [Generate](bracing/generate.py) two- and three-story frames with fixed bases, idealized square hollow steel sections, gravity and eccentric horizontal loads. Check reaction balance along all three axes.
2. Solve the unbraced model and every candidate with Stabileo. A [paired case](bracing/pairs_generate.py) varies the stiffness of one column line and selects six exterior bays before solving. Each combination of two bays adds full-height stacks of elastic axial braces.
3. [Train](bracing/pairs_train.py) each ranker on the same building split with three initializations. The objective favors smaller peak interstory drift, measured as the largest horizontal displacement difference across a column divided by story height. The JEPA variant also predicts an embedding of the modified, solved frame. Its teacher is a moving average of the graph encoder.
4. [Evaluate](bracing/pairs_eval.py) using only the original model, unbraced response and candidate locations as inputs. All variants of one building stay in the same split. Compare the best solver result among the top three against the minimum across all 15. The full sweep is needed to measure misses.
5. [Build the demo](demo/pairs_demo.py) from the held-out solutions and rankings. The Node test exercises the controls and projected geometry without a browser.

**Engineering limits.** Every reference 3D analysis raised a warning about unbounded second-order effects. The pipeline preserves those warnings. These are first-order elastic comparisons under one load case per building. They omit second-order response, member buckling, connection checks, load combinations and design-code verification. The model only ranks alternatives.
