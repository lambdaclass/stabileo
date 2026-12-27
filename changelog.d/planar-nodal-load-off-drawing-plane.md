### BREAKING (results)

#### A planar nodal load outside the drawing plane refuses the 2D solve (2026-12-27)

A Basic 2D project solved in the XZ or YZ plane dropped the vertical force and the moment of a planar nodal load (in YZ, the force along X and the moment) and returned results without them: a 3 m cantilever with 5 kN at its tip and 2 kN/m gave 6 kN and 9 kN·m in XZ instead of 11 kN and 24 kN·m. The solve is now refused, naming the load, its node and the parts left out, and the plane choice is offered again when the model also lies in XY. Re-solve such projects in the intended plane and check results saved from them. [Results change](../docs/results-changes/2026-12-planar-nodal-load-off-drawing-plane.md)
