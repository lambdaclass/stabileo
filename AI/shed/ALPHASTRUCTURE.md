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
