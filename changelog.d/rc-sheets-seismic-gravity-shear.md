### Fixed

#### RC sheets read a seismic beam's gravity shear as 1,2D + L from the load cases (2026-12-01)

RC sheets: the capacity shear Ve of a seismic beam added the largest gravity combination's shear, which could keep the concrete's share Vc where the earthquake share should drop it. The gravity shear is now 1,2D + L from the solved load cases, as the seismic design reads it; a beam whose cases are not solved fails the Ve check.
