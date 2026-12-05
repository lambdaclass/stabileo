### Fixed

#### A stair's bars are laid at no more than their spacing (2026-11-30)

A stair's main, top and distribution bars were counted as the run divided by the spacing, rounded down, plus one, so they could sit further apart than the spacing printed with them. They are now counted so the pitch never exceeds that spacing, and each bar's length is its developed length on the mandrel, the length the schedule cuts.
