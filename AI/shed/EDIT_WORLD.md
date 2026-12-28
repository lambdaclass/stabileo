# Milestone 9: forecasting edit sequences, switch timing and buckling

## Protocol frozen before testing

[Zoned edits](ZONED_EDITS.md) showed that ranking one round of size
reductions needs no learning. This study tests three harder uses of a
structural world model: sequences of several edits, the time to leave the
catalogue, and roofs near elastic buckling.

**Roofs.** Briefs come from the transfer generator with widths of 4–7.5 m.
Half are stable, with wind fraction 0.04–0.18. Half are in a buckling
regime, with wind 0.001–0.005 and the stiffness of every transverse bar
multiplied by a grip drawn log-uniformly from 0.002–0.02. Grip represents
flexible connections. It changes neither mass nor strength.

**Edits.** Each web has 11 size groups: the eight truss zones, plus
struts, chord-plane braces and end frames. Truss tubes range over indices
2–5 and transverse tubes over 0–3. An edit moves one group by one step up
or down. Webs change only through the catalogue.

**Budget.** At most 12 full checks per roof, counting failures. Pruned
physics spends the first n on catalogue roofs. The rest go to edits of one
of those roofs. After every check a beam search (width 32, depth 8) runs
over edit sequences with a forecaster anchored at the latest solved state.
It proposes the lightest unchecked state forecast to pass, or the least
overloaded lighter one.

**Forecasters.** None makes a new full check.
* *Frozen* holds the anchor's member forces and four buckling modes. This
  extends the Milestone 8 heuristic.
* *Reduced* solves again in the space of the anchor response and its 11
  group sensitivities, and likewise for buckling. This is the strong
  physics control.
* *Refined* adds a learned correction to reduced. It averages three
  networks (seeds 11, 23, 47) trained on 960,000 edit sequences.
* *Hybrid* corrects frozen, *direct* uses no physics per candidate and
  *rollout* applies one edit at a time in a latent state. These are
  compared on forecast accuracy only.

**Switch policies.** Every choice was tuned on 2,400 separate roofs (1,200
for frozen). A fixed rule switches at one check count and edits either the
lightest pass or the roof with the lowest planner forecast. The learned
choice uses a value network to pick the roof at one tuned check count.
Learned timing may also switch earlier. Tuned values are in the
[policy](../reference/edits/policy.json).

**Sealed cohorts.** 512 test roofs from index 960000 and 256 shifted roofs
from 980000, with spans of 32–36 m and widths of 7.5–9 m. Regimes alternate.
All roofs are retained. No test roof was generated before this commit.

**Primary endpoints on the 512 test roofs**, each with a 97.5% interval
from 10,000 bootstrap draws of whole roofs:
1. *System.* Mean percent by which refined planning with learned choice is
   lighter than reduced planning with its fixed rule. Score zero if either
   finds no pass and report passes separately.
2. *Stability decisions.* Difference between refined and reduced in the
   rate of wrong pass or fail calls, on 96 labelled edit sequences for each
   of the 256 buckling-regime roofs.

The learned system is recommended only if endpoint 1 excludes zero in its
favour. Everything else is exploratory, including the shifted roofs, each
component alone, learned timing and errors by number of edits. Rust
independently checks every finalist of the learned system.

## Development record

Development used briefs from 700000 and 950000. It chose the regimes,
planner, architectures and policies. Two results shaped the design. The
reduced basis was about 15 times more accurate than frozen forces for
forces and travel, so it became the control to beat. A first stopping rule
switched too early, so the final one regresses the benefit of waiting and
needs a margin tuned by cross-fitting. For the refined planner that tuning
chose never to switch early, so learned timing and learned choice coincide.

## Results

**Near buckling, the world model makes far fewer wrong pass or fail calls
than strong physics. On the 512 test roofs that did not make measurably
lighter designs within 12 checks.** The learned system is therefore not
recommended. Use reduced-basis planning with its fixed
switch. That is the live default.

| Primary endpoint, 512 test roofs | Result | 97.5% interval | Supported |
|---|---:|---:|---|
| Learned system lighter than strong physics | 0.068% | −0.349 to 0.377 | No |
| Change in wrong pass or fail calls near buckling | −0.960 points | −1.339 to −0.627 | Yes |

On the first endpoint 46 roofs were lighter, 446 tied and 20 heavier. The
learned system found a pass on 443 roofs and strong physics on 442. On the
second, wrong calls fell from 1.388% to 0.427% of edit sequences. These
calls cover strength and travel as well as stability.

On the 256 shifted roofs, an exploratory cohort, the learned system was
0.255% lighter [97.5% interval 0.057, 0.480] and passed 163 roofs against
161. Refined planning with a fixed rule was 0.190% lighter [95% interval
0.044, 0.353]. The frozen rule uses the test roofs only, so this does not
change the recommendation. It is a reason to test again.

Rust replayed all 606 finalists of the learned system, 443 test and 163
shifted. Displacements, forces and buckling factors agreed, with a largest
absolute inverse factor error of 6.94 × 10⁻¹⁴. Every design kept the
`BU-ACCURACY` and `LIN-SECOND-ORDER-UNBOUNDED` warnings. Mass, member
strength and pass status are checked in Python only.

### Forecasting sequences and buckling

Counts are over 24,576 edit sequences on 256 buckling-regime test roofs, of
which 9,923 were unstable. The error columns give the mean percent error in
peak buckling demand after 1, 2, 4 and 8 or more net size steps. Random
edits can cancel, so 231 sequences end where they began.

| Forecaster | 1 | 2 | 4 | 8+ | False passes | Missed unstable |
|---|---:|---:|---:|---:|---:|---:|
| Frozen (Milestone 8 heuristic, extended) | 0.47 | 0.83 | 1.78 | 4.92 | 1,130 | 1,217 |
| Reduced basis | 0.14 | 0.34 | 0.77 | 2.90 | 257 | 334 |
| Direct network | 0.16 | 0.19 | 0.25 | 0.37 | 129 | 63 |
| Hybrid network | 0.09 | 0.12 | 0.20 | 0.47 | 71 | 55 |
| Latent rollout | 0.32 | 0.49 | 0.83 | 1.36 | 291 | 138 |
| **Refined network** | 0.10 | 0.14 | 0.22 | 0.63 | **55** | **54** |

* Learning helps most where physics degrades. Physics error grows quickly
  with the number of edits near buckling. Learned error grows slowly.
* For member forces and travel the reduced basis is already within 0.7%
  on average after eight edits, so little is left to learn.
* Refined made the fewest wrong calls, 0.427% against 0.541% for hybrid,
  but the two are not clearly separated. Hybrid had slightly lower mean
  buckling error, and direct did best after eight steps. The latent rollout, closest to a
  MuZero-style model, was the weakest network. It had 288,000 training
  sequences and 12,000 updates, while the others had 960,000 and 40,000.
  At the same smaller scale it also trailed the direct and hybrid networks
  in [development](../reference/edits/curve-dev.json).
* The gain held on the shifted roofs. Wrong calls fell from 0.887% to
  0.163%, and missed unstable sequences from 171 to 21 of 6,727.

### Planning and switch timing

Gap is the mean excess over the lightest design any planner found from that
roof's catalogue path, over roofs where the arm passed. Advantage is over
strong physics on all 512 roofs, with exploratory 95% intervals.

| Planner and switch | Passes | Gap | Advantage |
|---|---:|---:|---:|
| Frozen, fixed rule | 439 | 2.987% | −2.006 [−2.494, −1.562] |
| **Reduced, fixed rule** | 442 | 0.643% | 0 |
| Reduced, learned choice of roof | 442 | 0.340% | 0.239 [0.106, 0.376] |
| Reduced, learned choice and timing | 442 | 0.372% | 0.212 [0.086, 0.346] |
| Refined, fixed rule | 443 | 0.867% | −0.203 [−0.550, 0.060] |
| Refined, learned choice (the system) | 443 | 0.538% | 0.068 [−0.288, 0.343] |
| Reduced, best switch in hindsight | 443 | 0.003% | 0.516 [0.373, 0.672] |

* **Edit sequences matter.** Strong physics with edits was 28.5% lighter on
  average than 12 catalogue checks. About 80% of the steel removed came
  from transverse members, which Milestone 8 held fixed. That share rests
  on this screen having no minimum bracing rule or connection design.
* **Learning helped choose the roof, not the time.** A learned choice
  recovered nearly half of the hindsight headroom with strong physics.
  Letting it also move the switch time added nothing. Timing still has
  value in principle. With hindsight, the best roof at the fixed time gains
  0.430%, the best time with the fixed rule 0.377% and both 0.516%. On
  shifted roofs these are 0.334%, 0.442% and 0.486%, and the learned choice
  gave 0.116 [−0.000, 0.245]. It needs its own confirmation.

### Why better forecasts did not help

This analysis was added after seeing the results.

* **Checks repair forecasts.** Starting both planners from the same roof,
  refined was 0.244% lighter after two edits and equal after four or more.
  This compares only starts where both found a pass. Near buckling the
  two-edit gain was 0.319% [0.151, 0.505] on test and 0.482% [0.180, 0.849]
  on shifted roofs. On stable shifted roofs there was none.
* **Near misses are expensive.** Refined planning switched after check 8,
  leaving four edits. On roofs 148 and 281 all four missed the limit by
  0.03–0.75% and the design fell back to one about 50% heavier. Two roofs
  out of 512 therefore set the width of the primary interval. Dropping the
  three largest losses and the three largest gains leaves 0.208%.
* **Fewer wasted checks.** In the fixed-rule runs, 4.0% of edits forecast to
  pass failed their check with refined, 11.5% with reduced and 28.6% with
  frozen.

## What this means for Milestone 10

1. Keep reduced-basis physics as the default forecaster. Test the learned
   correction where buckling can govern and only one or two edits remain.
   That is where it helped from equal starts.
2. Plan for forecast error. Test a small safety margin and hold back a
   check for a conservative design. Confirm both on fresh roofs, because
   the need for them was found on these.
3. Confirm learned roof choice with strong physics as a primary endpoint,
   and repeat the full system on longer, wider roofs.
4. Use a design space where solving is truly costly. A full check here
   takes a few milliseconds, less than one planning step. Learned forecasts
   can only pay off with nonlinear stability, dynamics or larger models.

## Limits

These are synthetic linear screens and `eligible_for_design` is always
false. Grip is a stand-in for connection flexibility, not a measured
property. Webs change only through the catalogue. Checks are the budget, so
planning, training and labelling costs are excluded. Connections, imperfect
geometry, second-order response, load combinations and code rules remain
open. Bootstrap intervals condition on the trained networks and policies.

The first sealed run generated every roof and label, then crashed while
scoring because the switch code read an unused value. The one-line fix
cannot change a decision. Test briefs, but no test solutions, had been
created by a unit test before the freeze.

## Reproduction

Install the [CPU requirements](../requirements.txt). From the project root,
the live command uses physics by default. The learned planner is optional.

```sh
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
python3 AI/shed/edit_live.py AI/reference/edits/example.json
python3 AI/shed/edit_live.py AI/reference/edits/example.json --planner refined
python3 AI/shed/test_edits.py
```

To refit, run `edit_study.py labels` on 10,000 `train` and 200 `dev` roofs,
then `fit --updates 40000 --threads 4`. Run `paths` on 2,400 `value` roofs
and `edit_report.py tune`. Only the refined networks are stored here. The
hybrid, direct and rollout rows need a refit, with 3,000 training roofs and
12,000 updates for rollout.

To regenerate the sealed evidence, use a fresh output directory.

```sh
python3 AI/shed/edit_study.py labels --cohort test --count 512 --out AI/runs/edits/data
python3 AI/shed/edit_study.py paths --cohort test --count 512 --names frozen reduced refined --models AI/reference/edits --out AI/runs/edits
```

Repeat with `--cohort shift --count 256`, copy the policy, switch and
network files into the output, and run `edit_report.py score` with `--root`
and `--data`. Add `--rust` for the independent replay.

## Verification

An independent review recomputed both primary endpoints and every table row
with separate code and matched 3,678 stored states with its own solver. It
found one blocker, the Rust result missing from the first report, and
several claims that went too far. It also pointed out the omitted result on
shifted roofs. All were corrected, and tests now cover the scoring, labels
and audit. The protocol, networks, policies, sealed paths and primary
estimates did not change. A complete regeneration of all 768 roofs matched
the stored paths and summary.

The final suite ran 121 shed tests. 109 passed and 12 older integration
tests skipped for missing generated fixtures.
