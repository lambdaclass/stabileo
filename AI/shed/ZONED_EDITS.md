# Zoned section edits before the structural world model

## Frozen protocol

[AlphaStructure v2](ALPHASTRUCTURE.md) found few opportunities after
catalogue proof. Test one expansion on fresh spatial roofs. Split each
longitudinal truss into top chord, bottom chord, verticals and diagonals.
Split each family again at the quarter points by member midpoint, with
the middle half inclusive. Use identical sections across the two planes.
Reduce any one or two of the eight zones one tube step (minimum index 2
instead of the catalogue's 3). Keep connectivity, loads, transverse
members and restraints fixed, recomputing dead weight. This tests a
richer sizing space, including a smaller tube, not topology discovery.

Use 192 fresh transfer generator indices 850000–850191 with factor bits
floor(i/2) modulo 16 for zero-based cohort position i. Draw width 6.2–7.5 m
then wind fraction 0.11–0.18 with Python Random seeded by
`zones-v1/{index}`. No fitting or tuning. Count every complete screen,
including failed queries, up to 12 per roof per arm. Retain all roofs.

* Compare unmodified pruned physics, v2 post-proof lightest-first and
  Milestone 7 evolution (seeds 11, 23, 47).
* For zoned search stop pruned physics at proof or six checks. If no
  pass yet, continue to first pass or exhaustion. Keep the lightest pass.
  Generate a fixed pool from it. Rank by lightest mass among candidates
  predicted feasible using the anchor's axial forces and the candidate's
  member resistances. Then rank predicted failures by lowest predicted
  peak utilization, breaking ties by mass then zone IDs. No extra solves
  for scoring. Skip options that cannot improve the verified incumbent
  by more than one part in a billion. Also run mass alone on this pool.
* To separate timing from design space, run the zoned force ranking
  after the full pruned proof prefix as well. Count opportunities as
  roofs with a lighter proposal and budget remaining, and meaningful
  opportunities as roofs with a verified edit beating full-budget
  pruned physics. Report losses from switching early.

Primary endpoint is mean percentage mass saved by early force-ranked
zoning versus v2 lightest-first at 12 checks across all roofs. Assign
zero on either failure and report pass counts separately. Report paired
wins, ties, losses (relative tolerance 1e-9), calls, and differences
versus each control, averaging evolution seeds within roof. Resample
whole roofs 10,000 times with NumPy default_rng(850) for percentile 95%
intervals. All other comparisons are exploratory. Independently replay
every improved primary zoned finalist versus physics in Rust. Preserve
anchor, action and response traces as held-out data for Milestone 9.

## Results

**Switch to zone edits early.** Force-ranked zoning gave designs averaging
**3.7929% lighter** than v2 lightest-first on the same roof, across all 192
roofs. The paired 95% interval is **3.4059% to 4.1713%**. It was lighter on 168
roofs, tied on 7 and heavier on 17. Both methods found a passing design
on the same 190 roofs, and zoning used fewer checks.

This is a gain from a larger design space and an earlier switch. The
comparison methods cannot assign different tubes along a truss, so the
result does not show that they search their own space badly.

The table reports mean percent saved, with paired 95% intervals. Positive
values in the last column favour early force-ranked zoning. Each comparison
uses its own method's mass as the denominator, so the two columns do not
subtract exactly. Evolution averages three seeds within each roof.

| Method at 12 checks | Passes | Checks | Saved vs physics | Force zoning advantage |
|---|---:|---:|---:|---:|
| Pruned physics | 190 | 1,828 | 0 | 4.015 [3.667, 4.352] |
| v2 lightest-first webs | 190 | 1,894 | 0.220 [0.113, 0.346] | 3.793 [3.406, 4.171] |
| Evolution | 187.7 | 2,304 | −0.991 [−1.410, −0.604] | 4.834 [4.472, 5.204] |
| Zones by force, after proof | 190 | 2,036 | 0.761 [0.587, 0.945] | 3.253 [2.817, 3.677] |
| Zones by mass, early | 190 | 1,598 | 3.389 [2.966, 3.801] | 0.625 [0.435, 0.830] |
| **Zones by force, early** | 190 | 1,599 | **4.015 [3.667, 4.352]** | 0 |

Edit opportunities rose from 27 roofs with v2 to 190 with early zoning.
Meaningful opportunities, where a verified edit beat full-budget physics,
rose from 21 to 174. Waiting for the catalogue proof left only 52, because
physics used all 12 checks on 140 roofs. The frozen comparison changes
timing and edit type together, so it cannot separate them. The
[exploratory control](#what-the-pool-still-holds) below does.

Switching early also has a cost. Early zoning
finished heavier than full-budget physics on 11 roofs, by up to 6.05%.
On all of them physics found its lighter design between checks 7 and 12.
Pass counts cannot fall, since zoning keeps its passing anchor.

Rust independently replayed all 174 improved finalists. Forces, motion and
inverse buckling factors agreed, with a largest absolute inverse factor
error of 6.18 × 10⁻¹⁶. Every design retained `BU-ACCURACY` and
`LIN-SECOND-ORDER-UNBOUNDED`. Rust receives the assembled loads, so this
replay does not independently check dead weight or member resistance.

[Roof 850013](../reference/zoned/example.json) had the largest gain over
lightest-first, at 7.86%. This is a selected example.

## What the pool still holds

This audit was added after seeing the results and is exploratory. It
solved all 36 edits around each of the 190 anchors, outside the search
budget, and replayed other rankings from those 6,840 labels. The web edit
control and the switch times were added after independent review.

**Timing and edit type both help.** Starting v2's lightest-first web edits
from the same early anchor saved 1.469%, against 0.220% after proof. Zones
ranked by mass, with the same timing and order, saved 3.389%.

| Rule on the same early pool | Saved vs physics | Wins | Losses | False passes |
|---|---:|---:|---:|---:|
| Frozen forces (live rule) | 4.015% | 174 | 11 | 172 |
| Frozen forces and travel | 4.099% | 180 | 10 | 8 |
| Best edit in the pool | 4.102% | 180 | 10 | – |
| Frozen forces, catalogue tubes only | 3.283% | 128 | 12 | – |

* **Smaller tube.** Zones may use tube index 2, which the catalogue
  excludes. Without it the saving is 3.283%, so about four fifths of the
  gain comes from placing existing catalogue tubes by zone.
* **Little ranking headroom.** The live rule is 0.087 points short of the
  best edit in this pool. It ignores travel. Of the 59 checked edits that
  passed its forecast and then failed, 58 failed on travel alone. Holding
  the anchor's member forces fixed also gives a travel estimate with no
  extra full verification. Adding it reached the best edit on every roof
  but one.
* **Checks spent on expected failures.** 369 of the 612 edits checked were
  already forecast to fail, and only 3 of those passed. Stopping there
  would use 243 edit checks and save 3.998% instead of 4.015%.
* **Accurate cheap forecasts.** Median error was 0.76% for peak axial
  utilization and 0.49% for travel. The largest errors were 10.7% and 2.6%.
* **No stability examples.** None of the 6,840 edits failed the elastic
  buckling screen. The largest inverse factor was 0.018 against a limit
  of 1. Axial checks failed 4,127 and travel 1,058, with overlap.

The live rule was also replayed with other switch times, still within 12
checks and never before the first pass.

| Switch after check | 1 | 3 | 5 | 6 (live) | 7 | 8 | 9 | 10 | 11 | 12 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Saved vs physics, % | 2.890 | 3.647 | 3.998 | 4.015 | 4.111 | 4.153 | 4.293 | 4.310 | 4.178 | 0.761 |
| Losses | 34 | 16 | 9 | 11 | 6 | 5 | 2 | 2 | 2 | 0 |

The best switch time for each roof, chosen with hindsight, saves 4.534%.
A later switch works because edits need few checks. The live rule ran out
of lighter options after one or two edits on 107 of the 190 roofs.

## What this means for Milestone 9

The structural world model should predict the consequences of edits. This
experiment sets its baseline and shows where it could help.

1. **Beat frozen forces, including travel.** A learned model that only
   ranks one round of size reductions can gain at most 0.003 points on
   average over that baseline here. That is not a useful target.
2. **Train on edits that move the forces.** Use sequences of zone edits,
   size increases and web changes together, where a single anchor's forces
   go stale. Report error against the number of edits since the last solve.
3. **Learn when to switch.** This has more headroom than ranking. A
   perfect choice per roof would add 0.519 points to the live rule. A fixed
   switch after check 10 already recovers 0.295 of that, so it is the
   baseline to beat, once confirmed on fresh roofs. Ten of the 11 losses
   remain even with the best edit in the early pool. The other, on roof
   850050, was a ranking miss.
4. **Sample instability on purpose.** These traces stay far from the
   buckling limit. More of the same roofs would not help. That prediction
   needs different geometry or restraints.

The [paths](../reference/zoned/traces.json.gz) and
[pool labels](../reference/zoned/pool.json.gz) hold the anchors, actions
and responses for this comparison. Keep them out of training. Their
results have now informed these choices, so Milestone 9 also needs a new
sealed cohort for its primary test.

## Limits

These are synthetic screens and `eligible_for_design` is always false.
Reducing tubes by zone adds section changes along the chords and between
web members. Splices, joint detailing and their cost are not modelled and
could consume part of the saving. Global stability, connections, full load
combinations and code compliance also remain open. The study covers two
mirrored planes without hubs, at most two zones changed by one step, and
one generator.

## Reproduction

Install the [CPU requirements](../requirements.txt) and run from the
project root. Without `--run`, both study commands solve every design again
and compare it with the [saved evidence](../reference/zoned/summary.json).

```sh
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
python3 AI/shed/zoned.py AI/reference/zoned/example.json
python3 AI/shed/zoned_study.py
python3 AI/shed/zoned_pool.py
python3 AI/shed/test_zoned.py
```

Add the Rust replay by building `arena_pair` as in
[AlphaStructure v2](ALPHASTRUCTURE.md#reproduction) and passing its path
with `--rust`. Fresh evidence also needs `--run` with a new directory.

## Verification

An independent review found no blockers and reproduced every published
number with separate code. It led to the early web edit control, the
switch time table, corrected claims about timing and losses, and tests
that replay live searches. The protocol, search code, saved paths and
primary estimate are unchanged. After those changes a complete second run
solved every design again, repeated all 174 Rust comparisons and matched
the saved evidence. In the shed suite 97 tests passed and 12 older
integration tests skipped for missing generated fixtures.
