### Fixed

#### A combined footing's second column gets the dowels it is checked with (2026-11-30)

When a combined footing or a two-column pile cap had no dowel set of its own for its second column, the bearing and dowel checks credited the first column's set there while the plan, the schedule and the 3D view placed no dowels under it. Both now read one set: the second column's own, or the first's, placed under the second column too. A second set's dowels also start their lap where their own column's lap starts, not where the first column's does, so their cut length follows their column.
