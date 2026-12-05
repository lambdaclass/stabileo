### Fixed

#### A column's shear on skew pier walls now adds up (2026-11-30)

A pier column's shear was projected onto each wall it runs along separately, so with walls at 0° and 60° a 100 kN shear along Y gave the walls 0 and 86,6 kN, whose Y components sum to 75 kN. The shear is now split into forces along the walls that sum to the column's shear (57,7 and 115,5 kN in that case). Walls at right angles, and parallel walls, get the same shares as before.
