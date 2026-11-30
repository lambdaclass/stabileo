### Fixed

#### A slab's one-way shear reads each face with its own bars (2026-11-30)

With bars on both faces, a slab's shear capacity took the smaller face's steel at the top bars' depth. Thicker, sparser bottom bars were credited with the deeper top depth and the capacity was overstated. Each face is now checked with its own steel and depth, and the smaller capacity governs.
