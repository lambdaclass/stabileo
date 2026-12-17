### Fixed

#### Footing and pile cap punching keeps the shear of a column punched upward (2026-11-30)

The punching checks of footings, mats, drops and pile caps took the column load less the soil or piles inside the critical perimeter and dropped the result when it was negative, so a lightly loaded column in a mat, with more soil pressure inside its perimeter than load, read no punching shear at all. The net shear now counts in either sense; a column loaded beyond the soil inside is unchanged.
