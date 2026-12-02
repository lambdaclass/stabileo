### Fixed

#### EN 1992 crack control reads the hogging face of continuous beams (2026-12-02)

Under EN 1992-1-1 every continuous beam line was refused for crack control, because only the span's sagging service moment was stored and the top face over the supports had none. Each span now keeps the moment of every load group along it, and the top face reads σs from the quasi-permanent hogging moment over its supports (7.3.3), the same combination the bottom face reads. Where the roof live loads have no service combination to split them, both faces are now refused instead of the bottom face reading σs = 0 and passing.
