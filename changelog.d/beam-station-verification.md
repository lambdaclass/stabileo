### Fixed

#### Beam checks at concurrent stations (2026-11-29)

Experimental ACI and CIRSOC beam sheets retain the concurrent axial force, moment, shear and torque at each design station. Shear uses the actual tension-face centroid and the torsion check uses the maximum gap on the four sides. The sheet reports the selected reinforcement and the actual flange compression block.
Beam detailing also uses the actual diameters when placing a mixed row.
Beam sheets calculate required compression reinforcement at the selected cage centroids.
Beam sheets with missing concurrent loads remain unverified, and proposed stirrup spacing honors the final section depth.
