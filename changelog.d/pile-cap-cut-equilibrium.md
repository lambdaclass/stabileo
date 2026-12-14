### Fixed

#### A pile cap's bending and shear sections now balance (2026-11-30)

The moment and shear at a section of a pile cap took the piles and the columns' axial loads beyond it, but not the moments of the columns there nor the cap's factored weight beyond it, which the pile reactions include. A combined cap with a moment on one column read different moments from the two sides of the same section, and the top moment at the outer pile lines grew with the full column moment. Both now come from one free body: the top moment at a column face grows by the share of the moment the piles beyond take, and the cap's own overhang weight is read as the small top moment it is.
