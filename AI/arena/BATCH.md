# A failed design can rule out other designs

The [two-edit forecast](PLANNING.md) needs the response to each change in
isolation. An alternative starts with the biggest saving, tests it, then
asks which of the remaining candidates fail under the same conditions.
The new search runs directly from geometry and tube sizes. It needs no
training, saved solver tables or precomputed single-edit responses.

## How the challenger works

1. Enumerate all cheaper pairs of one-grade changes to distinct groups.
   A group is one transverse bar or two corresponding bars on the trusses.
   Compute the purchased mass for 12 m sticks with a 4 mm gap.
2. Try the lowest purchased mass first. Preserve enumeration order for
   savings tied after rounding to a milligram. Check every spatial case
   and both planar directions.
3. If it fails, take the worst incident and solve **that incident again
   on every remaining candidate**, including the change in self-weight.
   Discard proposals with a recomputed ratio above 1.0000001. Uncertain
   numerical results stay in the queue. The first proposal already had
   a full check, so its failure stands even inside the tolerance.
4. Repeat until the first fully passing candidate or exhaustion. This
   proves the best static result among those pairs up to numerical
   tolerances. It gives no bound on three edits, changes of connectivity,
   different catalogue sizes or alternative starting designs.

Each candidate changes up to four bars. For one fixed incident, let H
contain the compatibility rows of those bars, D their diagonal stiffness
changes, and K the original stiffness after any loss. The candidate
stiffness is K + HᵀDH. For the candidate load f, compute u₀ = K⁻¹f.
Solve (I + HK⁻¹HᵀD)e = Hu₀ for the new extensions. Recover displacements
as u = u₀ − K⁻¹HᵀDe. A changed bar absent in that incident contributes
neither stiffness nor gravity. The [implementation](loss_batch.py)
checks equilibrium and recomputes force, movement and resistance. The
[tests](test_batch.py) compare all 490 cases on six assignments, including
mirrored edits, lifting restraints, both wind directions and removed bars.

## Live comparison

We used 64 new 30–33 m six-bay truss pairs (seeds 2400000–2400063).
Each starts at the same local minimum under single changes. We removed
the earlier restriction that the two edits must have a tube size in common.
We found a better pair on 23 briefs. Three of those had no improvement
under the earlier restriction.

For example, on seed 2400037, changing two mirrored 139.7 × 5.0 mm bars
to 114.3 × 4.0 mm and enlarging a 76.1 × 4.0 mm tie to 88.9 × 4.0 mm
saved 53.59 kg of purchased steel. These are different sizes throughout.
The original filter would never have presented the combination to any
of the policies.

The [benchmark](batch_study.py) costs out the pairs separately for each
method, shuffles method order for each seed and starts each with empty
response caches. The exhaustive control checks every assignment. The
early-stop control skips spatial checks on planar failures, caches planar
responses and stops at the first passing pair in the same order as the
batch method. The code compares the selected indices and checks that no
discarded pair passes the full static screen.

| Median elapsed time on one CPU | Search including enumeration | With common setup |
| --- | ---: | ---: |
| Exhaustive | 1,300 ms | 1,477 ms |
| Price order and early stopping | 462 ms | 667 ms |
| Batched incidents | 135 ms | 329 ms |

All three selected the same pair or found no improvement on all 64 briefs.
The batch method was faster on all 64. Taking the median of the per-brief
time ratios **including setup**, it was 4.34× faster than exhaustive
search and 1.93× faster than price-ordered early stopping. The median
of ratios differs from the ratio of medians. Setup covers geometry,
bracing, initial sizing and descent under single changes. The timing used
one warm-up brief and one trial per method per seed, with other CPU jobs
running. It excludes the independent Rust audit and applies only to this
search and machine.

The [counts](../reference/arena/batch.json) cover 103,619 candidate pairs.
Batch search ran 1,082 full envelopes and 696,630 targeted incident
evaluations. The early-stop method reached the full spatial check 19,964
times. Its other candidates either failed the planar check or were left
unexamined after a better option passed.

## When to start trying pairs

We [continued each route](sequence.py) to a local minimum. Single-first
exhausts one-group improvements before each pair search. Combined chooses
the greatest immediate saving across both one- and two-group changes at
every step. Both keep only static passes. Neither method considers an
intermediate increase in cost. Both can get stuck.

| Across the same 64 briefs | Mean purchased kg |
| --- | ---: |
| Singles only | 10,156.53 |
| Singles first, then pairs and further single changes | 10,101.16 |
| Singles and pairs from the start | 10,088.45 |

Combined beat single-first on seven briefs and tied on 57. It improved on
singles alone on 26 briefs. The [largest gap](../reference/arena/sequence.json)
was seed 2400042, span 30.43 m. Both methods started at 11,866.26 kg.
Single-first finished at 11,049.02 kg. Eight accepted steps with pairs
available from the beginning finished at 10,703.84 kg. The static peak
ratios were 0.9998 and 0.9962. Small changes in assumptions could reverse
these outcomes. The last panel of the [offline gallery](README.md#replay-the-findings)
shows each step and groups consecutive single changes on the first route.

Rust independently rebuilt the 109 distinct final assignments, checking
14,606 planar cases and 38,804 spatial static and linear buckling cases.
The cutting solver checked the resulting orders. Solver warnings
`BU-ACCURACY` and `LIN-SECOND-ORDER-UNBOUNDED` remain. Intermediate steps
are static design proposals. Connections, nonlinear behavior, erection
and engineering compliance are outside these synthetic studies.

Use `python pipeline.py arena-batch --shed-workers 4` from `AI/` for the
whole comparison. With both Rust examples built as described in the
[replay instructions](README.md#reproduce-the-two-edit-studies), run
`python -m arena.sequence --seed 2400042` to reproduce just this example.
The full path and replay record go to `runs/arena/sequences/2400042.json`.
