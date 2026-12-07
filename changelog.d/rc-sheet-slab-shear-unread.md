### Fixed

#### A slab whose shells gave no shear is withheld, not passed on zero shear (2026-11-29)

A slab meshed with triangles, whose shells report no transverse shear, or one whose every shell lies next to a column, read zero one-way shear and passed the shear check. A combination with no usable shell shear is now named missing, and the slab is withheld through the same missing-force check as the other sheets.
