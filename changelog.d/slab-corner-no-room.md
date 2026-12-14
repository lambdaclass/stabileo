### Fixed

#### A slab corner with no room past its cover fails its corner check (2026-12-02)

When the cover reached the far side of a two-way panel's corner square, the corner check read steel outside the square and could pass. It now fails, so the sheet asks for the panel to be revised.
