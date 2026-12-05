### Fixed

#### A beam span adopted apart from its line no longer reads as verified (2026-12-01)

A span of a continuous beam adopted on its own, with bars other than the ones its beam line draws, was verified by the span checks alone and read "ok" in the sheets, the report and the IFC export. The line's checks (integrity, continuity, cutoffs and anchorage) never ran on those bars. Such a span now fails with a check that says so and asks to adopt the line instead. A span whose adoption is the line's own bars is unchanged.
