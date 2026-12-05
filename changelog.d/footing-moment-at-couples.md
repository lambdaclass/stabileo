### Fixed

#### Combined and group footings read the moment beside a column moment (2026-11-30)

The moment along a combined footing or a group strip was read at fixed points and at the column faces. At a column with a moment it read only the side before the moment's jump, a peak between two points was read short, and a combined footing ignored hogging outside its two columns. Now both sides of each jump and every section where the shear changes sign are read, over the whole footing.
