# Planar nodal loads outside the drawing plane

A planar nodal load is stored as a force along X, a vertical force (`fz`, or the older `fy`) and a moment (`my`, or the older `mz`). When Basic solves a 2D project in the XZ or YZ plane, it projects that load as a force along X and Y and a moment about Z. In XZ the vertical force and the moment have no place in the plane. In YZ the force along X and the moment have none.

The projection dropped those parts and the analysis ran without them. A 3 m cantilever along X with 5 kN at its tip and 2 kN/m, solved in XZ, returned a reaction of 6 kN and a fixed-end moment of 9 kN·m. The values with the tip load are 11 kN and 24 kN·m. The canvas drew the load and the load list held it, so nothing on screen showed it was missing. A spatial nodal load with an out-of-plane component was already refused by the load accounting. The planar one passed because the accounting measured it after the projection.

Basic now refuses the solve before projecting. The message names the load, its node, the parts left out and the plane. The stored load is not changed. Linear analysis, the worker solve, combinations and the prepared solver input all refuse in the same way.

When the model also lies in XY, with every node at Z = 0, the plane choice is offered again above the canvas. Choosing XY solves the model with the load in full. A model with height off XY keeps its plane, and its load has to be entered from the 3D workspace as a spatial nodal load.

The change concerns Basic 2D projects whose drawing plane is XZ or YZ, or is not stored and cannot be inferred, and that hold a planar nodal load with one of those parts. Projects in XY give the same numbers. The registry entry covers the refusal and the results that are no longer produced.

A new plane model written by Stabileo AI now stores XY as its drawing plane, the plane its coordinates are given in. Before, a model on a horizontal line with a nodal load had no stored plane, Basic asked for one, and choosing XZ led to the result above.
