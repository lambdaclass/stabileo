# Deflection of members with rigid offsets

The analysis places a member with rigid offsets between its own ends, joined to its nodes by rigid arms. The deflection was drawn from node to node with the forces of that shorter or longer member.

Deflection of one member, E·I = 40 000 kN·m², q = 12 kN/m, over the same member modelled with nodes at its ends and explicit eccentric connections. The straight cases agree with their closed forms.

| Member | Shown before (mm) | Now and reference (mm) | Before / reference |
|---|---|---|---|
| Fixed ends, 6 m, 0.30 m in at each end | 1.005 | 0.664 | 1.51 |
| Fixed ends, 6 m, 0.60 m in at each end | 0.961 | 0.415 | 2.32 |
| Simply supported, 6 m, 0.30 m in | 4.942 | 4.207 | 1.17 |
| Simply supported, 6 m, 0.60 m in | 4.590 | 3.318 | 1.38 |
| Beam of a portal, 6 m, 0.25 m in | 2.073 | 1.691 | 1.23 |
| Cantilever, 3 m, 0.30 m in | 1.993 | 1.993 | 1.00 |
| Any support, hung 0.30 m below its nodes | same | same | 1.00 |
| Fixed ends, 5 m, 0.50 m out at each end, 60 kN at the middle | 0.893 | 1.688 | 0.53 |
| Fixed ends, 5 m, 1.00 m out at each end, 60 kN at the middle | 0.670 | 2.680 | 0.25 |
| Fixed ends, 5 m, 0.50 m out at each end, 60 kN at 2.5 m | 0.977 | 1.586 | 0.62 |
| Simply supported, 5 m, 0.50 m out, 60 kN at 2.5 m | 3.673 | 4.817 | 0.76 |
| Simply supported, 5 m, 0.50 m out, 50 kN·m at a node | 2.466 | 2.917 | 0.85 |
| Simply supported, 5 m, 0.50 m out, distributed load or self-weight | an error | 3.038 | |

Offsets that shorten the member, which are the usual ones, gave a deflection that was too large. Offsets that lengthen it gave one that was too small, and the longer the offsets the smaller.

The curve now runs between the member's own ends, each moved by its node's displacement and rotation. The length in L/δ is that one.

Forces, reactions, node displacements and members without offsets do not change.
