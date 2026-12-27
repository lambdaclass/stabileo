# AlphaStructure v2

## Protocol frozen before evaluation

Can the [policy and value tree](DESIGN_TREE.md) spend checks left over
after a physics proof better than an untrained tree? Follow the
[Milestone 7 proposal](MILESTONE7.md) to change web connectivity after
an early catalogue proof. Retain the verified incumbent and the full
physics query prefix. Each arm gets at most 12 complete verifications
per roof, including failures, with checkpoints at 3, 6 and 12. No
queries are reserved at the expense of finding the initial design.

Generate 256 planar and 256 spatial training roofs from held-out generator
indices beginning at 810000 and 820000. Test on 192 fresh planar and
192 fresh spatial roofs beginning at 830000 and 840000. Cycle through all
16 factor combinations and both panel parities. As in Milestone 7,
spatial training uses widths 4–6 m and wind fractions 0.04–0.10, while
the test ranges are 6.2–7.5 m and 0.11–0.18. Retain all roofs, including
failed searches and roofs without a proof.

Generate noncatalogue alternatives by editing single panels, mirrored
pairs or multiple panels together. Allow a one-step reduction of one
tube group. Exclude new hubs to avoid assuming free planar restraint.
Only strictly lighter proposals qualify. Freeze the candidate pool
before observing any edit outcomes. Compare the original pruned physics
search, mass order, an untrained PUCT tree, the learned prior alone and
the learned policy/value tree. Fit only on training roofs, with separate
seeds 11, 23 and 47. Train from verified edit targets. Keep the same
candidate pool and verification cap across edit methods.

The primary endpoint is **mean percentage of verified physics mass saved
by the learned tree minus the untrained tree on spatial roofs at 12
checks**. Assign zero savings to roofs without a passing physics design.
Average seeds within each roof and resample whole roofs in 10,000 paired
bootstrap draws for a percentile 95% interval. Report passes, strict
improvements, calls, kilograms saved, other arms, budgets and dimensions
as secondary. Count a win only for a relative reduction above 1e-9.
Measure the ceiling by exhausting the generated pool separately after
search. It gives no guarantee outside that pool. Independently replay
every distinct improved spatial finalist from the learned tree in Rust.

## Results

**Use remaining checks for lighter web proposals if the budget permits.
Start with lightest first.** On 192 spatial roofs the learned tree saved
0.27132446% of physics mass on average. Its primary advantage over the
untrained tree was **0.00881979 percentage points**, with a paired 95%
interval of **0 to 0.02645937**. There is no clear spatial advantage from learning.
Only two of 192 roofs differed between the trees (840048 and 840155).
Roof 840155 contributed about 80% of the mean difference. About 13.4%
of bootstrap samples omit both roofs, so the lower percentile must be
zero. This sparse comparison gives little information about the effect.
Only four spatial roofs differed between the learned tree and mass order. Ranking by mass saved 0.28972988% with fewer checks.
The learned tree minus mass difference was −0.01840542 points
[−0.06666120, +0.01753941]. At 12 checks the learned prior alone returned
the same final mass as the learned tree on every roof for every seed.

The tables show mean percent saved across all roofs, including zeroes.
Each column uses the same run truncated at the specified check. Three-seed
results average within roof. A verified candidate can only replace a
heavier passing design. The preserved physics prefix therefore guarantees
the same pass count at every checkpoint.

| Search after physics | 2D at 3 | 2D at 6 | 2D at 12 | 3D at 3 | 3D at 6 | 3D at 12 |
|---|---:|---:|---:|---:|---:|---:|
| Stop after proof | 0 | 0 | 0 | 0 | 0 | 0 |
| Lightest first | 0.292375 | 0.520117 | 1.097368 | 0.052390 | 0.114736 | 0.289730 |
| Untrained tree | 0.095059 | 0.407078 | 0.953930 | 0.027568 | 0.090667 | 0.262505 |
| Learned prior | 0.366392 | 0.537641 | 1.112299 | 0.068030 | 0.103684 | 0.271324 |
| Learned tree | 0.362271 | 0.532461 | 1.112299 | 0.067082 | 0.103684 | 0.271324 |

Pass counts at 3, 6 and 12 checks were 180, 188 and 191 in 2D and
181, 188 and 190 in 3D. Below, a win means a strictly lighter passing
design than physics on that roof. Calls include the physics prefix and
all failed trials. Kilograms are summed across each cohort. Slash-separated
counts follow seeds 11, 23 and 47. The learned arms share the same
kilogram totals at the final checkpoint.

| Search | 2D wins | 2D calls | 2D kg saved | 3D wins | 3D calls | 3D kg saved |
|---|---:|---:|---:|---:|---:|---:|
| Physics | 0 | 1,563 | 0 | 0 | 1,692 | 0 |
| Lightest first | 46 | 1,665 | 4,018.80 | 28 | 1,758 | 5,057.15 |
| Untrained tree | 46 | 1,753 | 3,460.03 | 28 | 1,798 | 4,544.51 |
| Learned prior | 47/48/48 | 1,676/1,678/1,677 | 3,974.29/4,083.45/4,086.98 | 28/29/28 | 1,767/1,769/1,768 | 4,699.55/4,798.85/4,699.55 |
| Learned tree | 47/48/48 | 1,676/1,678/1,678 | 3,974.29/4,083.45/4,086.98 | 28/29/28 | 1,764/1,768/1,770 | 4,699.55/4,798.85/4,699.55 |

The planar tree advantage over the untrained tree was +0.15836953 points
[+0.05251936, +0.29365892]. Against mass order it was +0.01493102
[−0.05491107, +0.09318548]. The uncertainty intervals condition on these
models and this generator. Secondary comparisons are exploratory.
Nine planar roofs differed against the untrained tree and five against
mass order. The uniform tree starts with zero value and flat priors.
The learned tree also uses known mass savings in its initial values and
mass ratio as an input. The tree comparison therefore combines learning
with access to mass information before verification. The mass baseline
is important when judging the incremental benefit of learning.

## Where the gains came from

Physics proved the catalogue minimum on 85 planar and 74 spatial roofs.
Only 78 and 66 proofs respectively came before the twelfth check. Just
51 and 33 roofs had a lighter edit available. Exhausting those pools
covered 1,006 and 711 proposals, with a feasible improvement on 48 and
30 roofs. The corresponding pool ceilings were 1.150063% and 0.323026%
mean savings. The algorithm cannot rescue a failed physics search.

A new web is relative to the five patterns in that roof's catalogue.
Of the learned tree's wins, 20 planar and 16 spatial per seed recovered
a pattern available by reversing the original web orientation. The other
27/28/28 planar and 12/13/12 spatial winners fell outside both orientations.
A larger catalogue could capture some of the benefit without learning.

For example, [roof 840062](../reference/alpha-v2/example.json) had the
largest spatial saving for seed 11. Seven checks proved a minimum of
10,258.68 kg with web `UXUUXUDXDDXD`. The next check gave 9,783.37 kg
with `DDDDDDUUUUUU` at the same tube sizes. The 475.32 kg saving also
appeared under mass order. This selected example is an orientation change.

## Implementation and checks

[Live search](alpha_structure.py) keeps the original solver and
[Milestone 7 load cases and limitations](MILESTONE7.md). Generate D, U
and X substitutions, mirror selected changes, or substitute contiguous
runs of shorter or reversed diagonals. Remove duplicates, fixed catalogue
patterns and options that cannot beat the verified mass by more than
one part in a billion. The pool stays fixed after the proof. Further
passes mask every remaining option at or above the new mass within
that tolerance. A proof applies to the 135 catalogue choices only.

Of 512 training roofs, 117 had an eligible pool. After 4,221 physics
checks the trainer screened 2,322 edits, including 1,879 passes. Each
38-feature vector contains brief and beam summaries, incumbent sizes
and verified response, query count, edit kind, locations and mass ratio.
The shared 48/32-unit network fits a policy distribution proportional to
verified mass saved on each roof with a passing edit, plus a binary
pass loss on every candidate. Training uses 80 full-batch AdamW steps
at 0.008. This is supervised learning from solver outcomes. No self-play
or held-out labels enter training.

The tree chooses a tube group, edit operation and concrete design.
At each level it sums the remaining leaf prior probabilities per branch.
Its value estimate averages pass probability times normalized potential
mass saving under those priors. A verified pass backs up the realized
saving divided by the largest proposed saving, while failure earns zero.
PUCT uses one value pseudocount and exploration coefficient 1.5.
The untrained control assigns equal prior to each leaf and zero initial
value. Scores charge visits per arm even when the evaluator reuses the
same deterministic calculation across arms. Model inference, training
and the separate exhaustive audit are outside the verification budget.

Rust independently reassembled all 29 distinct improved spatial tree
finalists across the three seeds. All 116 load cases passed the force,
motion and inverse buckling comparisons. The largest absolute inverse
factor error was 7.22 × 10⁻¹⁶. Every design retained `BU-ACCURACY` and
`LIN-SECOND-ORDER-UNBOUNDED`. Global stability, connections, full load
combinations and code compliance remain open. These are synthetic screens.

## Reproduction

Install the [CPU requirements](../requirements.txt). From the project
root, use the saved weights and [evidence](../reference/alpha-v2/summary.json).

```sh
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
python3 AI/shed/alpha_structure.py AI/reference/alpha-v2/example.json --method tree --seed 11
python3 AI/shed/alpha_structure.py AI/reference/alpha-v2/example.json --method mass
python3 AI/shed/alpha_study.py
python3 AI/shed/test_alpha_structure.py
```

The live command defaults to lightest first and solves only the chosen path. A null pick indicates
no passing design. The default study command reconstructs the candidate
pools, solves every prefix and audit design again, checks the recorded
responses and Rust warning sets, replays the search paths and recounts the
summary. In each checkpoint the totals array gives passes, wins, checks
and kilograms saved per seed. Reproducing training counts and weights
requires a fresh fit with `--run`. For fresh training, evaluation and Rust
replay run the following with a fresh output directory. Substitute the
actual example path if Cargo uses a custom target directory.

```sh
cargo build --release --locked --manifest-path AI/shed/Cargo.toml --example arena_pair
python3 AI/shed/alpha_study.py --run AI/runs/shed/alpha-v2 --workers 6 --rust AI/shed/target/release/examples/arena_pair
```

## Post-review verification

A second fit reproduced all training counts and every parameter of the
three saved models exactly. Fresh Python solves agreed on all 3,255
catalogue checks and 1,717 edits, including the spatial eigenvalue screen.
All ten AlphaStructure tests passed. Across the shed suite, 91 passed
and 12 older integration tests skipped because their generated cases,
models or Rust executables were absent. The independent Rust comparison
above covers the spatial tree finalists only.

The review led to the lightest-first live default, explicit counts of
roofs that separate the methods, and checks for retained warnings, solver
responses, training, planar operation and tree backup. The protocol,
weights, recorded paths and original endpoint estimates are unchanged.
