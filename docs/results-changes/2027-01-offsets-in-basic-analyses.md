# P-Delta, modal and buckling of members with offsets in Basic 3D

In Basic 3D, P-Delta, modal analysis and buckling now carry the offsets of members and shells, as the linear analysis does. Before, they took every member centred on its nodes and did not say so. PRO refused these analyses for a model with offsets and now runs them.

## What changes

A member set off from its nodes hangs from them through rigid arms. Its axial force bends it and its node, its mass turns about the node, and its stiffness reaches the node over the arm. The three analyses are solved with those arms, the same ones the linear solve uses, and report the model's own nodes only.

A strut pinned at both ends whose axis runs 0.15 m from the line of its nodes is bent by its own load. P-Delta gives the secant formula's moment, P·e / cos(kL/2), where before it gave none.

## Who is told

Projects in Basic 3D with members or shells off their nodes that ran P-Delta, modal analysis or buckling. Models without offsets keep their results.
