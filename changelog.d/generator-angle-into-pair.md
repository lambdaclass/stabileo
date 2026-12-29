### Fixed

#### A generator's angle changed for a pair is checked as a pair (2026-12-29)

When the steel verification changed a single angle placed by a generator for two angles back to back, the section took the pair's area and inertias but stayed marked as one profile. The sheet then left it as not checked, and its drawing and stresses had no outline to use. It is now stored as the pair it is, and a project saved with the wrong mark gets it back on opening when the numbers are exactly those of that pair. No member that read as verified changes.
