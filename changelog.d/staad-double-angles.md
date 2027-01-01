### BREAKING (results)

#### Double angles, shear areas and plane structures read from STAAD.Pro files (2026-12-28)

A pair of AISC angles (`TABLE LD`, `SD` or `D`) was read with each angle placed as if its centroid were at the middle of its legs. The inertia about the axis between them came out 1.87 times that of 2L4x4x1/2 in the AISC Manual and 2.27 times that of 2L6x4x1/2, with no notice. `SD`, the short legs together, was read with the long ones together. The shear areas `AY` and `AZ` were dropped, so shear deformation was left out, and a `STAAD PLANE`, `FLOOR` or `TRUSS` file was read as a space frame, both without saying so. All are now read as the file gives them. Files with quoted names, groups, enforced supports and inclined joint loads, which were refused or skipped with a notice, are read too. An imported project keeps what it read: import the file again. [Results change](../docs/results-changes/2026-12-staad-double-angles.md)
