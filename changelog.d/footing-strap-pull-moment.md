### Fixed

#### A strapped strip takes each strap's pull where the strap meets it (2026-11-30)

A strip footing strapped across at its columns added the straps' pulls to its load but not their moment, so unequal pulls left the pressure gradient wrong in the bearing check and in every combination, and a strip on springs left the pulls out. Now each pull acts at its column in the bearing check, in each combination's pressure and on the springs.
