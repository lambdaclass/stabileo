# Can tree search improve on solver feedback?

[AlphaStructure v2](ALPHASTRUCTURE.md) uses a second search tree to spend any checks left after proving a catalogue minimum.

**Physics feedback led the original comparison.** The learned tree found
passing designs reliably but spent too many checks on heavy alternatives.
A separate follow-up tested a bound based on the best verified mass.

## Frozen comparison

The table counts roofs where the search found a minimum-mass passing option.
All 64 roofs per group have a solution. Learned results combine three seeds
on the same 64 roofs, each with a separate budget. The final column counts
any passing design at 12 checks on shifted roofs.

| Search | Familiar, 12 | Shifted, 3 | Shifted, 6 | Shifted, 12 | Any pass, shifted |
|---|---:|---:|---:|---:|---:|
| Mass | 38/64 | 19/64 | 24/64 | 24/64 | 24/64 |
| Physics feedback | 51/64 | 54/64 | 57/64 | 57/64 | 64/64 |
| Uniform tree | 26/64 | 19/64 | 19/64 | 38/64 | 47/64 |
| Learned policy only | 32/192 | 10/192 | 48/192 | 63/192 | 192/192 |
| Learned tree | 5/192 | 1/192 | 8/192 | 22/192 | 192/192 |
| Portfolio | 142/192 | 158/192 | 160/192 | 168/192 | 192/192 |

At 12 checks on shifted roofs the learned tree trailed feedback by 77.60
percentage points (paired 95% interval −86.98 to −67.71). The portfolio
difference was −1.56 points (−4.69 to 0.00). Resample 64 whole roofs with
replacement 10,000 times after averaging each roof over seeds. The experiment
measures this policy, reward and training schedule within a finite catalogue.
It cannot rule out better tree search methods.

## Exploratory follow-up on the same cases

After inspecting the initial scores we found that 1,687 of 2,304 learned
tree checks on shifted roofs could no longer improve the best passing mass.
The [follow-up](design_prune.py) masks a branch when every remaining
completion is at least as heavy as an already verified passing candidate.
It stops when no lighter candidate is left. A failed check never supplies
a bound. The cap remains 12. This reuses every trained weight and every
held-out case. A [fresh confirmation](MILESTONE7.md) now tests the same bound on new roofs.

| Search with pruning | Familiar minimum | Shifted minimum | Shifted checks used | Shifted minima proved by search |
|---|---:|---:|---:|---:|
| Physics feedback | 58/64 | 63/64 | 530/768 | 24/64 |
| Learned tree | 97/192 | 135/192 | 1,998/2,304 | 55/192 |
| Portfolio | 160/192 | 185/192 | 1,597/2,304 | 72/192 |

A minimum hit uses the exhaustive table for scoring. A proof requires the
search itself to have checked and rejected every strictly lighter option.
These claims apply only to the catalogue and synthetic filters. Replay
all 1,536 original paths before comparing the [pruned results](../reference/design-tree/pruning.json)
with `python3 AI/shed/design_prune.py`. Add `--prune` to a live command below
to enable the bound.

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

## Try the live search

Use the CPU PyTorch and NumPy environment from [the previous experiment](TRANSFER_STUDY.md).
The [live runner](design_live.py) builds self-weight and beam estimates before
solving any candidates. It loads only the requested model weights. Each query
runs a single stiffness solve with both load vectors. To try fresh draws
outside the 64 evaluation pairs, use an index of 64 or higher.

```sh
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
python3 AI/shed/design_live.py --method portfolio --budget 12 --index 64
python3 AI/shed/design_live.py --method tree --budget 12 --index 64
python3 AI/shed/design_live.py --method feedback --budget 12 --index 64
python3 AI/shed/test_design_tree.py
```

The output reports the lightest passing option found, every query and
outstanding design checks. A null selection means the budget expired without
a pass. The design choices are alternatives, not construction steps.
These are linear synthetic studies. They do not verify global stability,
connections or code compliance.

## Repeat the experiment

```sh
python3 AI/shed/design_experiment.py --workers 4
python3 AI/shed/design_score.py --run AI/runs/shed/design-tree
python3 AI/shed/design_score.py
```

The first command regenerates 34,560 candidates including training, records
six search strategies and saves three local checkpoints. The second scores
the fresh run. The last command independently recounts [the saved
histories](../reference/design-tree/search.json.gz) and checks the
[summary](../reference/design-tree/summary.json). Each candidate index is
the mixed-radix encoding of the four decisions with radices 3, 3, 3 and 5.
The first 64 rows are familiar roofs. Add 64 for the paired shifted roof.
The saved model files are plain NumPy parameter arrays, loadable with pickle
disabled. The exact order of near-tied decisions may vary across runtimes.
