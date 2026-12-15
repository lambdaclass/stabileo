### Fixed

#### A combined footing anchors its bars at each end's overhang (2026-11-29)

When one column of a combined footing stood flush with an end, the bottom bars along the line were taken as needing no anchorage at either end, so a short overhang past the other column passed unchecked. Each end is now read on its own: an end with no overhang asks nothing, and the shortest overhang past the cover is checked for the bars' development.
