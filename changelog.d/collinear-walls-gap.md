### Fixed

#### Walls with a gap between their ends are no longer read as one pier (2026-11-30)

Two walls in line with a small clear gap between their ends, 80 mm for 200 mm walls, were read as meeting: both were run on across the gap, adding concrete that is not there and possibly a pier and footing they do not share. A wall's end now meets another only beside it or at its end, within 10 mm along its axis.
