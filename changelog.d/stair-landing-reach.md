### Fixed

#### A stair's landings are read from the slabs joined to its flight (2026-11-30)

A landing slab wider than the stair's flight was not read, so the stair was designed over a shorter span. A slab beyond a gap was read as part of the landing, so the span was too long. Landings now follow the slabs that touch the flight across its width and stop at the first gap.
