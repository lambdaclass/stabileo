# Independent confirmation and open topology search

## Frozen confirmation protocol

Use 128 matched pairs from the transfer generator with new held-out indices
710000–710127. Retain both 0000 and 1111, all 135 designs, three training seeds,
the original weights and exactly the same scoring rules as the [initial
study](DESIGN_TREE.md). Neither split contributes to fitting or selecting
any policy. A roof has at most 12 queries, each covering both loads.
Stop early only when a passing design has no lighter unchecked rival.
Count optimum hits, any passes, actual calls and proofs separately.
Compare pruning on and off within roof and seed. The primary endpoint is
the change in minimum hit rate for physics feedback on 1111. For each
policy average over seeds within a roof before drawing 10,000 paired
bootstrap replicates. Report differences in percentage points and
percentile 95% intervals. The other comparisons are secondary.

## Frozen portfolio protocol

Generate separate planar and spatial training cohorts of 128 each starting at
720000 and 730000, and evaluation cohorts of 96 each starting at 740000 and
750000. Cycle through all 16 factor cells, using both panel parities per
cell. Draw spatial widths uniformly from 4–6 m and lateral load fractions
from 0.04–0.10 in training. Test on 6.2–7.5 m and 0.11–0.18, respectively.
Use independent roof draws throughout. Retain the original panel range.

Fit one standardized Gaussian kernel ridge selector (ridge 0.25) on training
outcomes for physics feedback, the seed 11 policy/value tree, the seed 11
JEPA utilization head with feedback, and evolution. Choose one arm from
brief and cheap proposal features before any verification. Limit each arm
to 12 complete designs. Score each roof by the lightest passing mass found
among the four arms divided by returned mass, or zero for failure. Compare
with the best constant arm by mean training score per dimension. Report
paired percentile 95% intervals with 10,000 roof resamples. Keep failures
in denominators. Report call counts and passes separately.

Evolution gets three physics founders and nine offspring. Compare with a
frozen-founder control and physics. Count successful new web patterns,
inserted joints and strict improvements over a separate exhaustive 135-design
catalogue audit after search. Novelty is relative to the five web patterns
offered for that brief. All spatial decisions use four actual 3D load cases.
The learned proposal models still see planar projections.
