# Structural self-play research

[One tube, two roofs](FLEET.md) links the 1,000-roof purchasing optimizer, cutting lists and load sensitivity study. Run `python3 -m arena.fleet_view` from `AI/` to build the standalone viewer from the recorded results with the Python standard library.

[Openings and asymmetric supports](OPENINGS.md) compares searching from the start with checking the destination first. Run `python -m arena.opening_example` from `AI/` to see the same skylight with two support conditions, including the cutting order for each.

[Reversing roof diagonals](REWIRE.md) shows why a planner sometimes needs to accept a heavier design. From `AI/`, run `python -m arena.rewire_example` for a live search or add `--method direct` to check only the final reversal. Both work without trained weights.

[The hybrid world model](HYBRID.md) predicts corrections to 22 physical response ratios and compares best-first search with PUCT on up to 24 edits. Run `python -m arena.hybrid_example` from `AI/` to see a case where changing branches saved another 275 kg. The physics example requires no model weights.

[Start with the two-brace counterexample](PLANNING.md) to see why multi-step
search can matter. Run `python pipeline.py arena-witness` from `AI/` to
rebuild both recorded examples and the stiffness controls. Run
`python pipeline.py arena-play --shed-workers 4` for the full two-edit
experiment. The latter builds exhaustive tables, trains nine policies
and checks all selected winners. It can take considerably longer.

This offline experiment starts with a 30 m by 4.5 m rectangle, seven fixed
roof load points, eight circular steel tube sizes and two bearing windows.
The six-bay crossed truss is the conventional control. Independent starts
sample four to seven free joints, prune an admissible ground structure and
optionally use a shared-area equilibrium LP to prioritize retained edges.
The LP ignores compatibility, buckling, handling, damage and discrete sizes.
Its mass is only a relaxation on that ground structure.

Run from `AI/` in a virtual environment with a Rust toolchain installed.

```sh
python -m pip install -r arena/requirements.txt
cargo build --manifest-path shed/Cargo.toml --locked --release --example arena
export ARENA_SOLVER="$PWD/shed/target/release/examples/arena"
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
python -m unittest arena.test_mechanics
python -m arena.optimise --count 32 --steps 250 --workers 4
python -m arena.optimise --count 32 --steps 250 --workers 4 --locked --name locked
```

Set `ARENA_SOLVER` to the actual binary if using a custom Cargo target.
The two runs write `runs/arena/{layouts,locked}.json`. Seeds start at 100.
Every start gets the same number of mutation attempts. Starts and mutations
can take different amounts of work. Each generator may attempt 20 draws per
start and can return a failure. The optimizer alternates discrete inverse
sizing with reanalysis and tries local section, geometry, support and connectivity
changes, including adding and deleting a joint. The Rust adjoint supplies a
direction for the combined mass and midpoint movement step. The objective
used to retain incumbents is steel mass subject to the complete planar screen.

## What a passing screen means

Units are m, kN and kg. Static loads include the surviving bars' weight.
See `mechanics.external` for the exact tributary weights. The intact cases
are 9 kN/m downward, 12 kN/m tapered uplift from either side, half the roof clad
and a self-weight lift at two roof nodes. The lift uses an idealized pin and
roller. The damage set removes each bar separately under half downward and
half left-tapered uplift loading. The fast solver rejects a loss of rank and
checks every loss by a rank-one stiffness update. Rust builds a fresh model
for each replay, without that bar or its gravity load. Both implementations
check vertical movement (45 mm), absolute axial stress (160 MPa) and axial
resistance with the engine's EC3 assumptions (S235, class 1 CHS, gross area,
curve c, effective length equal to member length). The limits and cases are
synthetic. A single failed check rejects the candidate.

Roof nodes cannot move. Free nodes stay inside the box, with 0.45 m minimum
spacing. Bars are at most 9.5 m long and avoid passing within 80 mm of another
joint along their interior. Crossings have no connection. There is no check for
tube clashes, usable connection geometry, connection forces or cost, support
capacity, fatigue, dynamics, fire, code combinations or erection safety.
The planar model omits out-of-plane behavior and second-order effects.
Warnings, including the inability to bound second-order effects, remain in
the replay. No result establishes design compliance or construction readiness.

## Replay the findings

[Results, assumptions and comparisons](RESULTS.md) include the 3D failures
of the original shortlist and the independent self-play benchmark.
From `AI/`, after installing the dependencies above, use these commands.

```sh
# Build the Rust examples where necessary, run tests and render the frozen results.
python pipeline.py arena
# Regenerate both 32-seed searches, initial 3D screen and shortlist locally.
python pipeline.py arena-search --shed-workers 4
# Rerun every static and buckling case for the frozen repaired pairs.
python -m arena.robust --workers 4
# Train four methods with three seeds and compare the last checkpoints.
python pipeline.py arena-train --shed-workers 4
# Reuse those checkpoints on new briefs with a common candidate cap.
python -m arena.anytime --workers 4
```

Open `runs/arena/index.html` locally to switch between elevation, original
3D and repaired 3D views. The quick replay checks all repaired cases in
NumPy and calls Rust for each repaired pair's highest ratio and lowest
factor. The full replay calls Rust for every case. Direct module commands
use `SOLVER` for the engine's release `solve_json` example and `ARENA_SOLVER`
for the shed example. Set both explicitly for nondefault build directories.
The training commands use CPU PyTorch and keep weights under ignored
`runs/arena/`. Frozen inputs and compact reports live in
[`reference/arena/`](../reference/arena/). Regeneration leaves those files unchanged.

## Choose a research question

- [Can we use less bracing and keep two lateral paths?](BRACING.md) The graph
  cut removes redundant bars. Full static and buckling replay follows sizing.
- [Does a learned policy buy anything at three checks?](LEARNING.md) Train
  on all attempted alternatives. Compare with a tuned force projection.
- [What did the original self-play game miss?](RESULTS.md) A winning move
  can still fail another incident.

The initial shortlist, full X repair and shorter bracing are distinct
design stages. The gallery defaults to the shorter bracing. The quick
replay recomputes 5,948 single-loss and intact spatial cases for the two
repairs and compares the governing static and buckling cases with Rust.
Run the full studies from `AI/` using the solver paths above.

```sh
python -m arena.sparse --workers 4
python pipeline.py arena-learn --shed-workers 4
python pipeline.py arena-transfer --shed-workers 4
```

The learning stage generates a new set of 4,096 training briefs, saves
compressed state/action examples, trains 12 graph models and a compact
model, then runs the comparisons. The transfer stage needs these local
checkpoints and builds the batch verifier. For individual stages see
`arena.counterfactual`, `arena.imitation`, `arena.compare`, `arena.confirm`,
`arena.tiny` and `arena.confirm --compact`. No training is required to
inspect existing examples.

## Local tools for an LLM

`python -m arena.tools --schema` prints function definitions. A caller
selects a tool and sends one JSON request on standard input. The CLI
accepts bounded parameters and reads only the local experiment files.
It makes no network calls and requires no language model or API key.

```sh
echo '{"name":"compare","arguments":{}}' | python -m arena.tools
echo '{"name":"challenge","arguments":{"layout":"A"}}' | python -m arena.tools
echo '{"name":"inspect","arguments":{"layout":"A","member":5,"load":"gravity"}}' | python -m arena.tools
echo '{"name":"trial","arguments":{"layout":"D","member":2,"tube":0}}' | python -m arena.tools
echo '{"name":"propose","arguments":{"layout":"A","method":"tiny","budget":3}}' | python -m arena.tools
```

The examples use the shorter bracing layouts. Member and tube indices start
at zero. The two truss copies come first, followed by the selected transverse
members. Resizing a truss bar resizes its twin. The optional `estimate`
operation multiplies the measured mass and joint count by caller-supplied
prices and the steel mass by a caller-supplied emissions factor. The simple
proxy excludes connections, fabrication details, transport and waste.

`propose` accepts the physical rule (`risk`), the frozen compact ranker
(`tiny`) and local self-play checkpoints (`direct` or `jepa` after
`arena-train`). The budget covers planar candidate assignments. The tool
then re-optimizes the bracing and tries to size the pair. The live tools
report the complete static envelope and reassemble one requested or governing
case in Rust. A static pass leaves full independent replay and stability
verification outstanding for any new proposal. No tool approves a structure.

## Stock lengths and cutting

[Stock purchase study](STOCK.md) measures how the required stock length
changes the ordering of alternatives. It includes a repeatable cutting-plan
optimizer and a separate tube revision search. Use the stock length buttons
in the local gallery to inspect the tradeoff.

## Reproduce the two-edit studies

Run from `AI/` with the dependencies above. The commands keep training
tables and model weights in `runs/arena/packing/`. The Rust batch example
can also be supplied with `PAIR_SOLVER` for a custom Cargo target.

```sh
# Short replay of two frozen designs. No model checkpoints or tables required.
python pipeline.py arena-witness
# Live batch search, exhaustive comparison and multi-step Rust replay.
python pipeline.py arena-batch --shed-workers 4
# Train the two-edit policies and check the first test set, then replicate.
python pipeline.py arena-play --shed-workers 4
python pipeline.py arena-replicate --shed-workers 4
```

The last two commands are substantial CPU experiments. The replication
uses the three PUCT checkpoints from the preceding command. The live batch
search is independent of training. The timing loop runs serially. The
worker flag controls the independent sequence replays in that command.
