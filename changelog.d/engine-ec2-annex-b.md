### Fixed

#### The engine's Eurocode 2 creep and shrinkage follow Annex B

`solve_creep_shrinkage_2d` and `solve_creep_shrinkage_3d` read the cement class, the size of the member and the drying shrinkage by formulas that are not those of EN 1992-1-1. The creep coefficient was 0.87 to 1.24 times the code's and the shrinkage strain 0.62 to 1.76 times. The app does not use these functions: its own creep and shrinkage already followed the code.
