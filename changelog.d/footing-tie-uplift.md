### Fixed

#### A tied footing under uplift has no soil friction (2026-11-30)

A footing balanced by a tie took the soil friction that resists the tie from the size of its service axial load, even when that load lifts the footing. A footing under uplift now has no friction, and its tie's slide check fails. In a strip tied at each column, an uplifted column's tie pull is no longer reduced by the uplift.
