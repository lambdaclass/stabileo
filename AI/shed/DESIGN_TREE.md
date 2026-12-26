# Can tree search improve on solver feedback?

## Protocol before evaluation

Use 128 new training roofs from the first 15 combinations in the
[transfer study](TRANSFER_STUDY.md). Pair 64 fresh familiar roofs (0000)
with the same 64 under all four changes (1111). Hold these families and
the joint shift out of training. The constituent changes occur in training.

Each roof has 135 complete candidates. Pick one of three tube sizes
independently for the top chord, bottom chord and webs, then choose one of
five mirrored web arrangements. The choices are 114.3 × 4, 139.7 × 5
and 168.3 × 6.3 mm. A terminal query reveals peak utilization across
gravity and uplift including self-weight. Checkpoints at 3, 6 and 12
queries are prefixes of the same run. Count every failed proposal.
Primary comparison is minimum hits for the learned tree versus adaptive
beam at 12 checks on 1111. Report any passing choice and all other policies
and budgets as secondary. Exclude infeasible catalogues from hit rates
and preserve them in the evidence. Repeat learned methods with seeds
11, 23 and 47. No selection on held-out scores.

- Mass orders by steel weight. Feedback uses the previous adaptive beam rule.
- Uniform runs the same search tree with flat priors and zero bootstrap.
- Policy follows the learned prior down available branches without lookahead.
- Tree uses single-player PUCT with learned policy and value, propagating
  each verified terminal reward up the path. Exhausted branches close.
- Portfolio alternates feedback and learned tree decisions, starting with
  feedback. Both see every query and share one budget.

The neural approach is inspired by AlphaZero. There is one designer and
a deterministic evaluator. Each path commits to four design decisions.
The network sees the brief, decision depth and summaries of possible
completions by action from geometry and beam estimates. Each training
round runs 32 noisy searches per roof, fits normalized visit counts and
mean observed reward on visited states for 12 epochs and repeats, for
three rounds. A passing leaf earns minimum catalogue mass before screening
divided by its own mass. Failure earns negative excess utilization clipped
at −1. The evaluator precomputes exhaustive results to measure regret.
Only queried outcomes enter the search. Counting queries measures simulated
verification cost and excludes table generation, training and ranking.
