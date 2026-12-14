### Fixed

#### A slab's integrity bars at a column follow the real column and beam outlines (2026-11-30)

A beam passing near a rectangular column, but clear of it, could excuse the column's continuous bottom integrity bars. A column too narrow to fit them was skipped. Contact is now read from the column's and the beam's outlines, and a column with no room for the bars fails the check.
