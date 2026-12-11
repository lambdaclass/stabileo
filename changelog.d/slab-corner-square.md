### Fixed

#### A slab's corner bars are checked over the whole corner square (2026-11-30)

The bars already at an exterior corner were added up at the middle of its square only. A top package ending just past that middle excused the corner bars while the outer half of the square had none. The square is now cut wherever a package's bars start or end, and every piece is checked.
