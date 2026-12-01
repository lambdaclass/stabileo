### Fixed

#### Seismic joint checks read the cover set on each beam and column (2026-12-01)

RC sheets: the joint shear and strong-column checks of a seismic frame took the project's beam and column covers even where a member had its own cover, while the member's sheet used its own. They now read each member's cover, as its sheet does.
