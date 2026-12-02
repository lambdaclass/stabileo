### Fixed

#### EN 1992 crack control reads the hogging face of continuous beams (2026-12-02)

Under EN 1992-1-1 every continuous beam line was refused for crack control, because only the span's sagging service moment was stored and the top face over the supports had none. Each span now keeps the moment of every load group along it, and the top face reads σs from the quasi-permanent hogging moment over its supports (7.3.3), the same combination the bottom face reads. Where the roof live loads have no service combination to split them, both faces are now refused instead of the bottom face reading σs = 0 and passing.

The bottom face of a continuous beam now reads σs at the largest quasi-permanent sagging moment along the span, instead of at the station where the total moment peaks, which could lie where the sustained moment is smaller.

Where the solve of a load group lacks the forces of some element of a beam span or slab, that member now gets no service state (its crack check is refused and its deflection reads the depth tables alone) instead of reading that group's moments as zero.
