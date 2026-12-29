### Changed
#### Faster search for beam bars in the sheets (2026-12-28)

A beam too shallow for its loads made the search lay out about thirty sets of bars that could not
fit in two rows, and check every section after one had failed. Both stop earlier, with the same bars
as a result: such a beam takes 5 to 30 ms instead of 50 to 100 ms.
