### Fixed

#### Column sway moment verification (2026-11-29)

Columns under ACI and CIRSOC now check the amplification at each matching end and axis as well as the existing member maximum. An end with a lower moment can have the greater amplification. Recheck both ends under all combinations.
