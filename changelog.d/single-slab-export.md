### Fixed

#### Exporting one slab panel exports only its bars (2026-11-30)

Exporting the drawings of a single slab panel drew and scheduled every package on its level, so the schedule's quantities included the neighbouring panels' bars. The plan and schedule now carry only the packages that serve the chosen panel; the whole-level export is unchanged.
