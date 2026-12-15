### Fixed

#### A wall's special boundary extent prints the cap it applies (2026-11-30)

When max(c − 0.1·lw; c/2) came out longer than half the wall, each end's special boundary element took lw/2, but the calculation step printed the uncapped formula beside the capped value. The step now prints min(max(c − 0.1·lw; c/2); lw/2) with both the formula's value and the length used.
