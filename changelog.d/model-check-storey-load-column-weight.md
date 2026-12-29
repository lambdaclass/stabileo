### Fixed
#### The model check no longer warns about column loads for the columns' own weight (2026-12-26)

The check that compares each column's axial force with the load of its tributary area counted the
column's own weight in the storey above or below by rounding, and warned of a difference of up to that
weight in buildings that had none. The weight is now shared by half on each side of the storey's
mid-height, as the mean axial force it is compared with. No result of any model changes.
