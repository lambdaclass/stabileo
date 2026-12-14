### Fixed

#### A wall joint that cannot be built is refused, not left out (2026-11-30)

When the detail of a wall or of the storey above could not be built (its tie diameter missing from the list), the lower wall dropped its joint check and kept its status. It now carries the joint check as not verified, naming the wall that cannot be built and the tie it needs, and fails.
