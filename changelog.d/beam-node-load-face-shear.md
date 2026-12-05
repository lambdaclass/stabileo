### Fixed

#### A beam keeps its support-face shear when a node load sits inside d (2026-12-01)

RC sheets: a beam whose shear jumps at a node between the support face and d (a nodal load, a beam framing in or a post standing on it) now keeps its shear at the support face instead of reading it at d.
