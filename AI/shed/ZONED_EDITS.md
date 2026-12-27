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
