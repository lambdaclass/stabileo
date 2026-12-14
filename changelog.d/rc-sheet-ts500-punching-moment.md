### Fixed

#### TS 500 punching reads a transferred moment with no net punching shear (2026-11-29)

Where the column above and below carried the same axial force, TS 500's punching check set both eccentricities to zero and reported no demand, whatever moment the slab transferred. It now checks Vpd + 0.6·(|Mx| + |My|)/√(bx·by) against fctd·up·d, which is the same check as before wherever there is punching shear.
