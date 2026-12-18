# Structural design experiments

Can a model use one finite-element analysis of an unbraced building to pick promising places for X braces? This offline pipeline compares a motion rule, a feedforward network and graph networks with and without an auxiliary joint-embedding predictive architecture (JEPA) loss.

The paired benchmark asks for **three of 15 equal-mass layouts**. On 120 larger buildings, both graph methods included a layout within 1% of the minimum peak drift in 89.4% of cases. The motion rule achieved 79.2%. These results support further work on shortlisting. They show no clear advantage for the JEPA loss.

This is a synthetic research benchmark. Stabileo's [interactive AI assistant](../docs/AI_MODELING_WORKFLOW.md) runs separately. The experiments do not establish code compliance, optimize concrete or steel quantities under design constraints, or measure production speedups.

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
| `sweep` | Solve 27 steel section combinations on a 2D frame, without training | `variants.csv` |
| `single` | Generate 304 buildings, train six networks and replay predictions | `single/` |
| `pairs` | Generate 536 buildings, train nine networks, evaluate and build the demo | `pairs/` |
| `shortlist` | Use the trained paired JEPA model on a fresh frame, then solve three alternatives | `pairs/shortlist.json` |
| `planner` | Generate all reachable layouts, train six policies and test three-step searches | `planner/` |
| `plan` | Run the trained JEPA policy on a fresh synthetic building | `planner/live.json` |
| `benchmark` | Check equivalence and time independent versus batched Rust solves | Terminal output |
| `verify` | Replay saved 3D runs and check their demos without Cargo or training | Single and pairs required, planner if present |
| `demo` | Rebuild the paired demo and the planner demo if available | `pairs/demo.html` |

The default `all` runs the sweep and all three experiments, including both inference examples and demos. Rerunning a task replaces its local outputs. Git ignores `runs/` and the virtual environment. The small [reference results](reference/README.md) stay in the repository for comparison.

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
