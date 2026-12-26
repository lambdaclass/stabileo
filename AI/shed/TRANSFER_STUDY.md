# Three checks on unfamiliar trusses

## Frozen protocol

The primary comparison is the lightest passing design found by direct
supervision versus JEPA in cell 1111, using exactly three of 15 checks.
Secondary outcomes include any pass, matched changes from cell 0000,
all single shifts, the full factorial and adaptive search. Compare beam
and mass ordering as deterministic controls. Each check reveals both loads.
No training on evaluation outcomes or checkpoint selection.

Train on 192 independent synthetic briefs and test 96 new families, each
crossed with four binary factors in this order.

1. Increase 8 or 10 panels to 12 or 14 at fixed span.
2. Reverse every uncrossed web diagonal while retaining the five sets of
   crossed panels. Web patterns are mirrored about midspan.
3. Move the roller inward one panel, leaving a loaded overhang.
4. Redistribute 40% of imposed gravity to the ridge and mirror the uplift
   profile, preserving both imposed vertical resultants.

Use [the previous graph architectures](BENCHMARK.md), seeds 11, 23, 47,
40 epochs and the same three tube schedules. Provide the beam approximation
with actual bearing positions. Score the same models with and without
feedback. For feedback, after each check multiply remaining predicted risks
by the geometric mean of observed / predicted ratios so far. Reapply the
same excess-above-one, mass, candidate-key ordering. Never query a candidate
twice. Report any passing choice and a lightest passing choice among feasible
briefs. Count infeasible briefs and charge them the full budget. For paired
intervals resample whole held-out families 10,000 times, keeping all seeds
and cells together. No claim of code compliance or construction safety.
