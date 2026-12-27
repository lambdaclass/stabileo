### BREAKING (results)

#### A nodal load of a 2D project acts in its drawing plane (2026-12-27)

A Basic 2D project solved in the XZ or YZ plane read a nodal load placed with the load tool in the global axes: in XZ its vertical force and its moment were left out of the solve, in YZ its horizontal force and its moment, and the project showed results without them. A 3 m cantilever with 5 kN at its tip and 2 kN/m gave 6 kN and 9 kN·m in XZ instead of 11 kN and 24 kN·m. The load now acts in the drawing plane, as the canvas draws it. Re-solve such projects and check results saved from them. [Results change](../docs/results-changes/2026-12-planar-nodal-load-off-drawing-plane.md)
