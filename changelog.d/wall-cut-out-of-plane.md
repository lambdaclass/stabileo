### Fixed

#### A wall's base cut carries loads normal to its plane (2026-11-29)

The forces a core or pier sums from its walls read only the walls' membrane stresses, so a wall loaded normal to its plane added no base shear and no overturning moment. Each wall's cut now adds the transverse shear and the plate bending moment of the elements at its base.
