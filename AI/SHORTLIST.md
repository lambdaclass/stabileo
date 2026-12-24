# Which three brace layouts should Rust check?

## Protocol fixed before scoring

The [first mixed search](TRANSFER.md#can-a-motion-rule-complement-the-learned-ranking) gave one suggestion each to a four-stack ranker, a single/triple ranker with a JEPA objective and an initial-motion rule. That changes two things compared with a single ranker. It adds another trained model and gives a slot to the motion rule.

Use the existing frozen weights. Generate 384 new 3×3 plans with two or three stories (IDs 199440–199823), then 168 separate four-story plans (IDs 199824–199991). Every case offers six stacks out of twelve perimeter bays. Check three distinct candidates after one starting solve. Compute all 924 edited results separately to assess misses. A hit means one of the three has peak story drift no more than 1.01 times the best available. The objective fixes the amount of bracing within each case.

**Primary contrast.** Keep the first choice from the four-stack ranker and the third from the motion rule. Replace only the second proposer, comparing rank plus JEPA with rank plus direct response. Each second model trained on exactly the same singles and triples, with identical initialization, schedule, ranking labels and solved edits. Each pair costs 110,592 training analyses, counting repeated initial solves, and 12,288 optimizer steps. This matches solver and update budgets. The JEPA teacher uses extra computation and sees stack motions beyond the corner targets of the direct model. No six-stack labels enter training.

For each slot take the highest-ranked unseen layout from its proposer. Use seeds 73, 101 and 137, averaging separate shortlists. Report individual results and a paired 95% interval for the difference on the 384 buildings using 5,000 bootstrap resamples of entire buildings, keeping all seeds together. Report four stories separately. These intervals condition on the fitted models.

Secondary comparisons use ranking alone as the second model or a second four-stack model with the next seed in cyclic order. The latter reuses the same training dataset and has lower unique data cost. Include one four-stack model alone and the motion rule alone. To test whether motion helps, replace its last pick with the first model's next unused layout for both two-model policies. Also try three independent four-stack models in cyclic seed order as a higher inference cost reference. Record exact hits, mean and tail excess drift, and paired gains and losses. Treat all secondary comparisons as exploratory.
