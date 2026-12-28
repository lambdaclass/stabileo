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
