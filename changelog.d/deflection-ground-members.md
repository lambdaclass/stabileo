### Fixed

#### A suspended slab or a beam on end springs keeps its deflection check (2026-12-01)

The RC sheets treated a slab with half or more of its nodes supported, and a beam with springs at both ends, as resting on the ground and skipped its deflection check. A slab held along its four edges, or a frame beam between two spring supports, lost the check. A member is now treated as on the ground only when every one of its nodes is supported and one of them lies inside its edges.
