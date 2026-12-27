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
