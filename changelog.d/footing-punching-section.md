### Fixed

#### A footing column no longer passes punching on a critical section its footing does not have (2026-11-30)

Footing punching was read on the interior, edge or corner section its position chose, so a column set in from an edge, or a footing narrower than the section on both sides, was checked on sides the footing does not have. Such a column now carries a failing line saying its punching is not verified.
