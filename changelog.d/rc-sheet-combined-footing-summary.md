### Fixed

#### A combined footing checks its top mesh spacing and reports the column that governs punching (2026-11-29)

A combined footing's sheet now checks the spacing of its top bars against the same maximum as the bottom meshes, and its punching summary gives the stress and capacity of the column that governs, not of the first column beside the worst utilization. Its utilization now includes the shear in the bands across each column. Footing, pile cap and stair utilizations, and the ratio the generous rule reads, keep an overload against no capacity instead of dropping it.
