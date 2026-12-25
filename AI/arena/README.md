# Structural self-play research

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
