### Fixed

#### A foundation layout counts the rows it could not design as failing (2026-11-30)

The layouts table counted only rows whose status was fail. A footing with no service load, no column, or out of the sheets' scope carries a failing line and no fail status, so a layout with such footings could show zero failing. Every row with a failing line now counts.
