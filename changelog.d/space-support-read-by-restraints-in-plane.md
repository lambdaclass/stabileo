### BREAKING (results)

#### A 3D support in a 2D project is read by what it holds in the plane (2026-12-27)

A Basic 2D project solved in the XZ or YZ plane read a 3D support by its name: one given by its own restraints as a pin, and every 3D roller as one that holds the vertical direction. A roof truss braced across its plane at each node, as Stabileo AI drew it in Basic 2D, was solved with every node pinned and no force in its bars: under 72.9 kN it showed a reaction under each loaded node instead of 36.45 kN on each bearing and up to 69.29 kN in the bars. A roller that only guides sideways carried vertical load. A 3D support is now a fixed end, a pin, a roller or nothing, by the restraints it has in the plane, and one that no 2D support can say refuses the solve. Taking a 3D model to 2D reads its supports the same way. Re-solve such projects and check results saved from them. [Results change](../docs/results-changes/2026-12-space-support-read-by-restraints-in-plane.md)
