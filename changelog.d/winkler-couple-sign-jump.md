### Fixed

#### A strip on springs turns a column's moment the right way and keeps its jump (2026-11-30)

The spring model of a flexible strip applied each column's moment in the opposite direction, so the strip pressed harder on the wrong side and its moment diagram came out mirrored. It also averaged away the jump in moment at a column with a moment and dropped a moment applied at an end of the strip. Now the moment turns the strip as the rigid reading does, and both sides of a jump and an end moment reach the design moments.
