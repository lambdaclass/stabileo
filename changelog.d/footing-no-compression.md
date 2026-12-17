### Fixed

#### Footings name the combinations they cannot verify without net compression (2026-11-29)

A combination whose net axial force does not press the footing onto the soil was left out of the bearing, bending, shear and punching checks, and the footing could still pass, even under a large overturning couple. Single, combined and strip or mat footings now fail with a line that names those combinations. Footings on piles are not affected.
