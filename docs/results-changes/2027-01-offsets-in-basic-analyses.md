# P-Delta, modal and buckling of members with offsets in Basic 3D

In Basic 3D, P-Delta, modal analysis and buckling now carry the offsets of members and shells, as the linear analysis does. Before, they took every member centred on its nodes and did not say so. PRO refused these analyses for a model with offsets and now runs them.

## What changes

A member set off from its nodes hangs from them through rigid arms. Its axial force bends it and its node, its mass turns about the node, and its stiffness reaches the node over the arm. The three analyses are solved with those arms, the same ones the linear solve uses, and report the model's own nodes only.

A strut pinned at both ends whose axis runs 0.15 m from the line of its nodes is bent by its own load. P-Delta gives the secant formula's moment, P·e / cos(kL/2), where before it gave none.

## How much it changes

The fourteen bridges of the program's library that have offsets, solved by both builds. The second column is the largest change of a bending moment in P-Delta over the largest moment of the bridge. The last one is the largest change among the first six frequencies.

| Bridge | P-Delta | First buckling factor | First frequency (Hz) | Six frequencies |
|---|---|---|---|---|
| Box girder, post-tensioned | <0.001 | 27.18 → 27.51 | 2.539 → 2.532 | 1.5 % |
| Curved box girder | <0.001 | 35.57 → 36.06 | 3.065 → 3.053 | 3.0 % |
| Balanced cantilever | 0.086 | 15.46 → 15.46 | 1.351 → 1.428 | 7.0 % |
| Integral | 0.003 | 3.910 → 3.914 | 1.135 → 1.135 | 0.1 % |
| Cable-stayed, semi-fan | 0.125 | 21.66 → 21.73 | 0.3673 → 0.3673 | 1.0 % |
| Cable-stayed, single pylon | 0.052 | 15.50 → 15.40 | 0.3274 → 0.3239 | 1.1 % |
| Cable-stayed, harp | 0.124 | 24.35 → 24.47 | 0.3693 → 0.3693 | 1.3 % |
| Cable-stayed, fan | 0.126 | 23.02 → 23.06 | 0.3667 → 0.3667 | 0.6 % |
| Cable-stayed, A pylon | 0.126 | 18.66 → 18.78 | 0.5516 → 0.5517 | 1.0 % |
| Cable-stayed, Y pylon | 0.125 | 16.73 → 16.76 | 0.5494 → 0.5491 | 1.0 % |
| Cable-stayed, inclined pylon | 0.136 | 6.787 → 6.802 | 0.1485 → 0.1485 | 2.4 % |
| Extradosed | 0.143 | 167.5 → 179.6 | 1.015 → 1.061 | 4.3 % |
| Three-span suspension | <0.001 | 80.43 → 80.43 | 0.008688 → 0.008688 | 0.0 % |
| Self-anchored suspension | 0.266 | 25.19 → 25.34 | 0.0143 → 0.0143 | 0.0 % |

The one that changes most is the self-anchored suspension bridge, 27 % of its largest moment: its deck runs off its nodes and is compressed by the pull of its own cables. In the box girders, whose axis runs near their nodes, the change is under 0.1 %.

The same bridges with each arm drawn as a member give the same buckling factors and frequencies, to 3·10⁻⁷. P-Delta agrees to the solver's tolerance in ten of them. In the four with tendons it differs by 3 to 8·10⁻⁴ of the largest moment. There the anchor force enters at the node with its couple, equal to first order to the force at the end of the arm, and the turn of that arm separates them in second order.

## Who is told

Projects in Basic 3D with members or shells off their nodes that ran P-Delta, modal analysis or buckling. Models without offsets keep their results.
