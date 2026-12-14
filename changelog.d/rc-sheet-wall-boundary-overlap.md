### Fixed

#### Boundary bars of a wall's two ends cannot overlap (2026-11-29)

On a short wall the boundary bars of the two ends could run past each other or land on the same point, and both were counted in the in-plane strength. Such a layout is now refused with a message, and the wall design only proposes boundary bars that fit between the ends.
